import { render } from "preact";
import { describe, expect, it, vi } from "vitest";

import { SubjectPageRuntime } from "@/modules/subject/runtime/page-runtime";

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

describe("subject runtime episode season link", () => {
  setupSubjectRuntimeHooks();

  it("retries a transient IMDb timeout for a season linked by its first episode", async () => {
    const episodeId = "tt5419058";
    const seriesId = ["tt", "1856010"].join("");
    const episodeUrl = `https://www.imdb.com/title/${episodeId}/`;
    const seasonUrl = `https://www.imdb.com/title/${seriesId}/episodes/?season=5`;
    const episodePage = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(
      {
        props: {
          pageProps: {
            aboveTheFoldData: {
              id: episodeId,
              series: {
                series: {
                  id: seriesId,
                  titleType: { id: "tvSeries" },
                },
              },
              titleType: { id: "tvEpisode" },
            },
            tconst: episodeId,
          },
        },
      }
    )}</script>`;
    const seasonPage = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(
      {
        props: {
          pageProps: {
            contentData: {
              entityMetadata: {
                id: seriesId,
                titleText: { text: "House of Cards" },
                titleType: { id: "tvSeries" },
              },
              section: {
                currentSeason: "5",
                episodes: {
                  hasNextPage: false,
                  items: Array.from({ length: 13 }, (_, index) => ({
                    aggregateRating: 8,
                    episode: String(index + 1),
                    id: `tt${String(6_000_000 + index).padStart(7, "0")}`,
                    season: "5",
                    type: "tvEpisode",
                    voteCount: 100,
                  })),
                  total: 13,
                },
                queryVariables: {
                  const: seriesId,
                  filter: { includeSeasons: ["5"] },
                },
              },
            },
          },
        },
      }
    )}</script>`;
    const requests: string[] = [];
    let episodePageAttempts = 0;
    mockNetwork((url) => {
      requests.push(url);
      if (
        url === `https://www.imdb.com/title/${episodeId}/episodes/?season=5`
      ) {
        return { body: "not found", status: 404 };
      }
      if (url === episodeUrl) {
        episodePageAttempts += 1;
        return episodePageAttempts === 1 ? "timeout" : { body: episodePage };
      }
      if (url === seasonUrl) {
        return { body: seasonPage };
      }
      if (url === "https://graphql.imdb.com/") {
        return { body: JSON.stringify({ errors: [{ message: "offline" }] }) };
      }
      if (url.includes("wikidata.org/w/api.php")) {
        return { body: JSON.stringify({ query: { search: [] } }) };
      }
      return { body: "", status: 404 };
    });
    const data = makeData({
      info: {
        ...makeData().info,
        episodes: "13",
        imdb: episodeId,
        seasons: "第5季",
        selectedSeason: "5",
      },
      isTV: true,
      subjectId: "26718795",
      title: {
        full: "纸牌屋 第五季 House of Cards Season 5",
        original: "House of Cards Season 5",
        primary: "纸牌屋 第五季",
        seasonLabel: "第五季",
      },
      year: "2017",
    });
    const root = renderIntoRoot(
      <SubjectPageRuntime data={data} doc={document} />
    );

    await vi.waitFor(() =>
      expect(
        root.querySelector(".atv-rating-panel-imdb .atv-rating-panel-score")
          ?.textContent
      ).toBe("8.0")
    );
    expect(episodePageAttempts).toBe(2);
    expect(requests).toContain(seasonUrl);
    expect(
      root.querySelector<HTMLAnchorElement>(".atv-imdb-source")?.href
    ).toBe(seasonUrl);
    render(null, root);
  });

  it("follows a season's first-episode IMDb ID through its parent series to the selected RT season", async () => {
    const requests: string[] = [];
    const seriesUrl =
      "https://www.rottentomatoes.com/tv/your_friends_and_neighbors";
    const seasonUrl = `${seriesUrl}/s02`;
    mockNetwork((url) => {
      requests.push(url);
      if (url.includes("wikidata.org/w/api.php")) {
        const requestUrl = new URL(url);
        if (requestUrl.searchParams.get("action") === "query") {
          const identifier = requestUrl.searchParams.get("srsearch") ?? "";
          const search = identifier.includes("P345=tt34728946")
            ? [{ title: "Q139973685" }]
            : [];
          return { body: JSON.stringify({ query: { search } }) };
        }
        const id = requestUrl.searchParams.get("ids") ?? "";
        if (id === "Q139973685") {
          return {
            body: JSON.stringify({
              entities: {
                Q139973685: {
                  claims: {
                    P179: [makeClaim({ id: "Q125388657" })],
                    P31: [makeClaim({ id: "Q21191270" })],
                    P345: [makeClaim("tt34728946")],
                  },
                },
              },
            }),
          };
        }
        return {
          body: JSON.stringify({
            entities: {
              Q125388657: {
                claims: {
                  P1258: [makeClaim("tv/your_friends_and_neighbors")],
                  P31: [makeClaim({ id: "Q5398426" })],
                },
              },
            },
          }),
        };
      }
      if (url === seriesUrl) {
        return {
          body: `<link rel="canonical" href="${
            seriesUrl
          }"><script type="application/ld+json">{"@type":"TVSeries","name":"Your Friends &amp; Neighbors"}</script><tile-season href="${
            seasonUrl
          }">Season 2</tile-season>`,
        };
      }
      if (url === seasonUrl) {
        return {
          body: `<link rel="canonical" href="${
            seasonUrl
          }"><script type="application/ld+json">{"@type":"TVSeason","seasonNumber":2,"partOfSeries":{"@type":"TVSeries","url":"${
            seriesUrl
          }"}}</script><script type="application/json" data-json="mediaScorecard">{"criticsScore":{"scorePercent":"90%","ratingCount":30},"audienceScore":{"scorePercent":"69%","bandedRatingCount":"250+ Ratings"},"overlay":{"hasAudienceAll":true,"hasAudienceVerified":false,"audienceAll":{"scorePercent":"69%","bandedRatingCount":"250+ Ratings"}}}</script>`,
        };
      }
      return { body: "", status: 404 };
    });
    const data = makeData({
      info: {
        ...makeData().info,
        episodes: "10",
        imdb: "tt34728946",
        seasons: "第2季",
        selectedSeason: "2",
      },
      isTV: true,
      subjectId: "37200350",
      title: {
        full: "掩耳盗邻 第二季 Your Friends and Neighbors Season 2",
        original: "Your Friends and Neighbors Season 2",
        primary: "掩耳盗邻 第二季",
        seasonLabel: "第二季",
      },
      year: "2026",
    });
    const root = renderIntoRoot(
      <SubjectPageRuntime data={data} doc={document} />
    );

    await vi.waitFor(() =>
      expect(
        [...root.querySelectorAll(".atv-rt-score-value")].map((node) =>
          node.textContent?.trim()
        )
      ).toStrictEqual(["90%", "69%"])
    );
    expect(requests).toContain(seriesUrl);
    expect(requests).toContain(seasonUrl);
    expect(root.querySelector<HTMLAnchorElement>(".atv-rt-source")?.href).toBe(
      seasonUrl
    );
  });

  it.each([
    {
      doubanId: "6558062",
      episodeId: "Q7754352",
      episodeRtId: "tv/game_of_thrones/s02/e01",
      imdbId: "tt1971833",
      season: 2,
    },
    {
      doubanId: "10590706",
      episodeId: "Q10923486",
      episodeRtId: "tv/game_of_thrones/s03/e01",
      imdbId: "tt2178782",
      season: 3,
    },
    {
      doubanId: "23232876",
      episodeId: "Q16180779",
      episodeRtId: "tv/game_of_thrones/s04/e01",
      imdbId: "tt2816136",
      season: 4,
    },
  ])(
    "resolves Game of Thrones season $season from its IMDb episode mapping",
    async ({ doubanId, episodeId, episodeRtId, imdbId, season }) => {
      const requests: string[] = [];
      const seriesUrl = "https://www.rottentomatoes.com/tv/game_of_thrones";
      const seasonUrl = `${seriesUrl}/s${String(season).padStart(2, "0")}`;
      mockNetwork((url) => {
        requests.push(url);
        if (url.includes("wikidata.org/w/api.php")) {
          const requestUrl = new URL(url);
          if (requestUrl.searchParams.get("action") === "query") {
            const identifier = requestUrl.searchParams.get("srsearch") ?? "";
            const search = identifier.includes(`P345=${imdbId}`)
              ? [{ title: episodeId }]
              : [];
            return { body: JSON.stringify({ query: { search } }) };
          }
          const id = requestUrl.searchParams.get("ids") ?? "";
          if (id === episodeId) {
            return {
              body: JSON.stringify({
                entities: {
                  [episodeId]: {
                    claims: {
                      P1258: [makeClaim(episodeRtId)],
                      P179: [makeClaim({ id: "Q23572" })],
                      P31: [makeClaim({ id: "Q21191270" })],
                      P345: [makeClaim(imdbId)],
                    },
                  },
                },
              }),
            };
          }
          return {
            body: JSON.stringify({
              entities: {
                Q23572: {
                  claims: {
                    P1258: [makeClaim("tv/game_of_thrones")],
                    P31: [makeClaim({ id: "Q5398426" })],
                  },
                },
              },
            }),
          };
        }
        if (url === seriesUrl) {
          return {
            body:
              `<link rel="canonical" href="${seriesUrl}">` +
              '<script type="application/ld+json">{"@type":"TVSeries","name":"Game of Thrones"}</script>' +
              `<tile-season href="${seasonUrl}">Season ${season}</tile-season>`,
          };
        }
        if (url === seasonUrl) {
          return {
            body:
              `<link rel="canonical" href="${seasonUrl}">` +
              `<script type="application/ld+json">{"@type":"TVSeason","seasonNumber":${season},"partOfSeries":{"@type":"TVSeries","url":"${seriesUrl}"}}</script>` +
              '<script type="application/json" data-json="mediaScorecard">{"criticsScore":{"scorePercent":"97%","ratingCount":100}}</script>',
          };
        }
        return { body: "", status: 404 };
      });
      const data = makeData({
        info: {
          ...makeData().info,
          episodes: "10",
          imdb: imdbId,
          seasons: `第${season}季`,
          selectedSeason: String(season),
        },
        isTV: true,
        subjectId: doubanId,
        title: {
          full: `权力的游戏 第${season}季 Game of Thrones Season ${season}`,
          original: `Game of Thrones Season ${season}`,
          primary: `权力的游戏 第${season}季`,
          seasonLabel: `第${season}季`,
        },
      });
      const root = renderIntoRoot(
        <SubjectPageRuntime data={data} doc={document} />
      );

      await vi.waitFor(() =>
        expect(
          [...root.querySelectorAll(".atv-rt-score-value")].map((node) =>
            node.textContent?.trim()
          )
        ).toStrictEqual(["97%"])
      );
      expect(requests).toContain(seriesUrl);
      expect(requests).toContain(seasonUrl);
    }
  );
});
