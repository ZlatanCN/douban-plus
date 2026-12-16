import { render } from "preact";
import { describe, expect, it, vi } from "vitest";

import type { RatingUpdate } from "@/modules/subject/resolve/orchestrate";
import { SubjectPageRuntime } from "@/modules/subject/runtime/page-runtime";

import chernobyl from "../fixtures/metacritic/chernobyl-season-1-user-score.html?raw";
import chernobylSeries from "../fixtures/metacritic/chernobyl-series.html?raw";
import { renderIntoRoot } from "../helpers/render";
import {
  makeClaim,
  makeData,
  mockNetwork,
  setupSubjectRuntimeHooks,
} from "./subject-runtime-test-utils";

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = vi.fn<
    NonNullable<typeof globalThis.GM_xmlhttpRequest>
  >() as never;
});

const seriesUrl = "https://www.metacritic.com/tv/chernobyl/";
const seasonUrl = "https://www.metacritic.com/tv/chernobyl/season-1/";
const rtSeriesUrl = "https://www.rottentomatoes.com/tv/chernobyl";
const rtSeasonUrl = `${rtSeriesUrl}/s01`;
const seriesImdbId = "tt7366338";
const chernobylData = (imdbId = seriesImdbId) =>
  makeData({
    info: {
      ...makeData().info,
      firstAired: "2019-05-06",
      imdb: imdbId,
      selectedSeason: "Season 1",
    },
    isTV: true,
    subjectId: "35286229",
    title: {
      full: "切尔诺贝利 Chernobyl Season 1",
      original: "Chernobyl Season 1",
      primary: "切尔诺贝利",
      seasonLabel: "Season 1",
    },
    year: "2019",
  });

const episodeTitleResponse = (episodeId: string) => ({
  body: JSON.stringify({
    data: {
      title: {
        id: episodeId,
        series: {
          series: { id: seriesImdbId, titleText: { text: "Chernobyl" } },
        },
        titleText: { text: "1:23:45" },
        titleType: { id: "tvEpisode" },
      },
    },
  }),
});

const imdbNextData = (pageProps: object) => ({
  body: `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify({ props: { pageProps } })}</script>`,
});

const imdbHtmlReply = (url: string, episodeId: string) => {
  if (url === "https://graphql.imdb.com/") {
    return { body: "unavailable", status: 503 };
  }
  const parent = { id: seriesImdbId, titleType: { id: "tvMiniSeries" } };
  if (url === `https://www.imdb.com/title/${episodeId}/`) {
    return imdbNextData({
      aboveTheFoldData: {
        id: episodeId,
        series: { series: parent },
        titleType: { id: "tvEpisode" },
      },
      tconst: episodeId,
    });
  }
  if (url === `https://www.imdb.com/title/${seriesImdbId}/episodes/?season=1`) {
    return imdbNextData({
      contentData: {
        entityMetadata: { ...parent, titleText: { text: "Chernobyl" } },
        section: {
          currentSeason: "1",
          episodes: {
            hasNextPage: false,
            items: [
              {
                aggregateRating: 8,
                episode: "1",
                id: episodeId,
                season: "1",
                type: "tvEpisode",
                voteCount: 100,
              },
              {
                aggregateRating: 10,
                episode: "3",
                id: "tt8056601",
                season: "1",
                type: "tvEpisode",
                voteCount: 100,
              },
            ],
            total: 2,
          },
          queryVariables: {
            const: seriesImdbId,
            filter: { includeSeasons: ["1"] },
          },
        },
      },
    });
  }
  return null;
};

type SeasonApiMode = "valid" | "wrong-season" | "unavailable";

const seasonApiReply = (url: string, mode: SeasonApiMode | undefined) => {
  const prefix = "https://backend.metacritic.com/reviews/metacritic/";
  if (!mode || !url.startsWith(prefix)) {
    return { body: "", status: 404 };
  }
  const [side] = url.slice(prefix.length).split("/");
  const critic = side === "critic";
  if (!critic && mode === "unavailable") {
    return { body: "", status: 403 };
  }
  const season = !critic && mode === "wrong-season" ? 2 : 1;
  return {
    body: JSON.stringify({
      data: {
        item: {
          max: critic ? 100 : 10,
          reviewCount: critic ? 30 : 500,
          score: critic ? 90 : 8.9,
          url: `/tv/chernobyl/${side}-reviews/?season=season-${season}`,
        },
      },
    }),
  };
};

const mockChernobylNetwork = (
  page: string,
  requests: string[],
  episodeId?: string,
  htmlOnly = false,
  seasonApi?: SeasonApiMode
): void => {
  let titleRead = false;
  mockNetwork((url) => {
    requests.push(url);
    const htmlReply =
      episodeId && htmlOnly ? imdbHtmlReply(url, episodeId) : null;
    if (htmlReply) {
      return htmlReply;
    }
    if (episodeId && url === "https://graphql.imdb.com/") {
      if (!titleRead) {
        titleRead = true;
        return episodeTitleResponse(episodeId);
      }
      return {
        body: JSON.stringify({
          data: {
            title: {
              id: seriesImdbId,
              titleType: { id: "tvMiniSeries" },
              episodes: {
                episodes: {
                  edges: [
                    {
                      node: {
                        id: episodeId,
                        ratingsSummary: { aggregateRating: 8, voteCount: 100 },
                      },
                    },
                  ],
                  pageInfo: { endCursor: null, hasNextPage: false },
                  total: 1,
                },
              },
            },
          },
        }),
      };
    }
    if (url === rtSeriesUrl) {
      return {
        body: `<link rel="canonical" href="${rtSeriesUrl}"><script type="application/ld+json">{"@type":"TVSeries","name":"Chernobyl"}</script><tile-season href="${rtSeasonUrl}">Season 1</tile-season>`,
      };
    }
    if (url === rtSeasonUrl) {
      return {
        body: `<link rel="canonical" href="${rtSeasonUrl}"><script type="application/ld+json">{"@type":"TVSeason","seasonNumber":1,"partOfSeries":{"@type":"TVSeries","url":"${rtSeriesUrl}"}}</script><script type="application/json" data-json="mediaScorecard">{"criticsScore":{"scorePercent":"95%","ratingCount":25}}</script>`,
      };
    }
    if (url.includes("wikidata.org/w/api.php")) {
      const requestUrl = new URL(url);
      if (requestUrl.searchParams.get("action") === "query") {
        const identifier = requestUrl.searchParams.get("srsearch") ?? "";
        const search =
          !episodeId || identifier.includes(`P345=${seriesImdbId}`)
            ? [{ title: "Q48741246" }]
            : [];
        return { body: JSON.stringify({ query: { search } }) };
      }
      const ids = (requestUrl.searchParams.get("ids") ?? "").split("|");
      const entities: Record<string, unknown> = {};
      if (ids.includes("Q48741246")) {
        entities.Q48741246 = {
          claims: {
            P31: [makeClaim({ id: "Q1259759" })],
            P345: [makeClaim(seriesImdbId)],
            ...(episodeId ? { P1258: [makeClaim("tv/chernobyl")] } : {}),
            P1712: [makeClaim("tv/chernobyl")],
            P527: [
              {
                ...makeClaim({ id: "Q64160390" }),
                qualifiers: { P1545: [makeClaim("1")] },
              },
            ],
          },
          id: "Q48741246",
        };
      }
      if (ids.includes("Q64160390")) {
        entities.Q64160390 = {
          claims: {
            P31: [makeClaim({ id: "Q21191270" })],
            P179: [makeClaim({ id: "Q48741246" })],
          },
          id: "Q64160390",
        };
      }
      return { body: JSON.stringify({ entities }) };
    }
    if (url === seriesUrl) {
      return { body: chernobylSeries };
    }
    if (url === seasonUrl) {
      return { body: page };
    }
    return seasonApiReply(url, seasonApi);
  });
};

const latestMetaUpdate = (updates: RatingUpdate[]) =>
  updates.findLast((update) => update.source === "mc");

describe("SubjectPageRuntime Metacritic season User score", () => {
  setupSubjectRuntimeHooks();

  it.each(["valid", "wrong-season", "unavailable"] as const)(
    "uses season-specific API scores or falls back to the exact season page (%s)",
    async (mode) => {
      const requests: string[] = [];
      const updates: RatingUpdate[] = [];
      mockChernobylNetwork(chernobyl, requests, undefined, false, mode);
      renderIntoRoot(
        <SubjectPageRuntime
          data={chernobylData()}
          doc={document}
          onRatingUpdate={(update) => updates.push(update)}
        />
      );

      const fromApi = mode === "valid";
      await vi.waitFor(() =>
        expect(latestMetaUpdate(updates)?.result).toMatchObject({
          rating: {
            audience: {
              reviewCount: fromApi ? 500 : 409,
              score: fromApi ? 8.9 : 9.2,
            },
            critics: {
              reviewCount: fromApi ? 30 : 27,
              score: fromApi ? 90 : 82,
            },
            object: { kind: "season", season: 1 },
            sourceUrl: seasonUrl,
          },
        })
      );
      const apiRequests = requests
        .filter((url) => url.startsWith("https://backend.metacritic.com/"))
        .map((url) => new URL(url).pathname);
      expect(apiRequests).toStrictEqual([
        "/reviews/metacritic/critic/seasons/chernobyl/season/season-1/stats/web",
        "/reviews/metacritic/user/seasons/chernobyl/season/season-1/stats/web",
      ]);
      const seasonPageRequests = requests.filter((url) => url === seasonUrl);
      expect(seasonPageRequests).toHaveLength(fromApi ? 1 : 2);
    }
  );

  it("binds both scores and counts to the current season response", async () => {
    const requests: string[] = [];
    const updates: RatingUpdate[] = [];
    mockChernobylNetwork(chernobyl, requests);
    const root = renderIntoRoot(
      <SubjectPageRuntime
        data={chernobylData()}
        doc={document}
        onRatingUpdate={(update) => updates.push(update)}
      />
    );

    await vi.waitFor(() =>
      expect(
        root.querySelector(".atv-mc-audience .atv-mc-score-value")?.textContent
      ).toBe("9.2")
    );
    expect({
      criticsScore: root.querySelector(".atv-mc-critics .atv-mc-score-value")
        ?.textContent,
      criticsCount: root.querySelector(".atv-mc-critics .atv-mc-rating-count")
        ?.textContent,
      audienceCount: root.querySelector(".atv-mc-audience .atv-mc-rating-count")
        ?.textContent,
      requested: requests.includes(seasonUrl),
      source: root.querySelector<HTMLAnchorElement>(".atv-metacritic-source")
        ?.href,
      rating: latestMetaUpdate(updates)?.result,
    }).toMatchObject({
      criticsScore: "82",
      criticsCount: "27",
      audienceCount: "409",
      requested: true,
      source: seasonUrl,
      rating: {
        diagnostic: { reason: "rating" },
        rating: {
          audience: { displayScore: "9.2", reviewCount: 409, score: 9.2 },
          critics: { displayScore: "82", reviewCount: 27, score: 82 },
          object: { kind: "season", season: 1, subjectId: "35286229" },
        },
      },
    });
    render(null, root);
  });

  it("finds both season ratings through the verified IMDb parent when the episode is unmapped", async () => {
    const requests: string[] = [];
    const episodeId = "tt8056600";
    mockChernobylNetwork(chernobyl, requests, episodeId);
    const root = renderIntoRoot(
      <SubjectPageRuntime data={chernobylData(episodeId)} doc={document} />
    );

    await vi.waitFor(() =>
      expect({
        imdb: root.querySelector<HTMLAnchorElement>(".atv-imdb-source")?.href,
        mc: root.querySelector<HTMLAnchorElement>(".atv-metacritic-source")
          ?.href,
        rt: root.querySelector<HTMLAnchorElement>(".atv-rt-source")?.href,
      }).toStrictEqual({
        imdb: `https://www.imdb.com/title/${seriesImdbId}/episodes/?season=1`,
        mc: seasonUrl,
        rt: rtSeasonUrl,
      })
    );
    expect(
      requests.filter((url) => url === "https://graphql.imdb.com/")
    ).toHaveLength(2);
    render(null, root);
  });

  it("shares verified IMDb HTML parent when GraphQL is unavailable", async () => {
    const requests: string[] = [];
    const episodeId = "tt8056600";
    mockChernobylNetwork(chernobyl, requests, episodeId, true);
    const root = renderIntoRoot(
      <SubjectPageRuntime data={chernobylData(episodeId)} doc={document} />
    );
    await vi.waitFor(() =>
      expect(
        root.querySelector<HTMLAnchorElement>(".atv-imdb-source")?.href
      ).toBe(`https://www.imdb.com/title/${seriesImdbId}/episodes/?season=1`)
    );
    await vi.waitFor(() =>
      expect({
        mc: root.querySelector<HTMLAnchorElement>(".atv-metacritic-source")
          ?.href,
        rt: root.querySelector<HTMLAnchorElement>(".atv-rt-source")?.href,
      }).toStrictEqual({ mc: seasonUrl, rt: rtSeasonUrl })
    );
    expect(
      requests.filter(
        (url) => url === `https://www.imdb.com/title/${episodeId}/`
      )
    ).toHaveLength(1);
    render(null, root);
  });

  it("keeps the verified Metascore but rejects a User score linked to another season", async () => {
    const requests: string[] = [];
    const updates: RatingUpdate[] = [];
    const wrongSeason = chernobyl.replaceAll(
      "season=season-1",
      "season=season-2"
    );
    mockChernobylNetwork(wrongSeason, requests);
    const root = renderIntoRoot(
      <SubjectPageRuntime
        data={chernobylData()}
        doc={document}
        onRatingUpdate={(update) => updates.push(update)}
      />
    );

    await vi.waitFor(() =>
      expect(
        root.querySelector(".atv-mc-critics .atv-mc-score-value")?.textContent
      ).toBe("82")
    );
    expect({
      audience: root.querySelector(".atv-mc-audience"),
      snapshot: localStorage.getItem("dp:metacritic-snapshots:v2"),
      diagnostic: latestMetaUpdate(updates)?.result.diagnostic,
      rating: latestMetaUpdate(updates)?.result.rating,
      requested: requests.includes(seasonUrl),
    }).toMatchObject({
      audience: null,
      snapshot: null,
      diagnostic: {
        errorCode: "user-score-identity",
        reason: "parse-error",
      },
      rating: { audience: null, critics: { reviewCount: 27, score: 82 } },
      requested: true,
    });
    render(null, root);
  });
});
