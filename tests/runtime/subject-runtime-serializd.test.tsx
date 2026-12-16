import { render } from "preact";
import { describe, expect, it, vi } from "vitest";

import {
  fetchSerializdRating,
  fetchSerializdSeasonEpisodes,
} from "@/modules/subject/api/external-ratings/serializd";
import { readSeasonRating } from "@/modules/subject/api/external-ratings/serializd/season-frame";
import { buildContext } from "@/modules/subject/resolve/context";
import { extractDoubanData } from "@/modules/subject/runtime/extract-data";
import { SubjectPageRuntime } from "@/modules/subject/runtime/page-runtime";

import { buildDoc } from "../helpers/doc";
import { renderIntoRoot } from "../helpers/render";
import {
  createRatingOutcomeCapture,
  waitForRatingOutcome,
} from "./subject-runtime-rating-outcomes-test-support";
import {
  makeClaim,
  mockNetwork,
  setupSubjectRuntimeHooks,
} from "./subject-runtime-test-utils";

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = vi.fn<
    NonNullable<typeof globalThis.GM_xmlhttpRequest>
  >() as never;
});

const showUrl = "https://www.serializd.com/show/Breaking-Bad-1396";
const numericUrl = "https://www.serializd.com/show/1396";
const seasonUrl = `${showUrl}/season/3572/1`;
const numericSeasonUrl = `${numericUrl}/season/3572/1`;
const seriesRatingApiUrl =
  "https://serializddesktop.onrender.com/mobile/page/show_v2_part_1/1396";
const seriesDetailsApiUrl =
  "https://serializddesktop.onrender.com/api/show/1396";
const seasonRatingApiUrl =
  "https://serializddesktop.onrender.com/mobile/page/show/1396/season_v2_part_2/1?season_id=3572";
const seasonStatsApiUrl =
  "https://serializddesktop.onrender.com/api/show/1396/3572/stats";
const imdbId = "tt0903747";
const imdbLink = `<a href="https://www.imdb.com/title/${imdbId}/">${imdbId}</a>`;
const tvInfo =
  '<span class="pl">首播:</span> 2008-01-20<br><span class="pl">季数:</span> 5<br>';

const getParent = () => Promise.resolve(null);

const makeSubject = (name: string, info: string, imdb = imdbLink) => ({
  ...extractDoubanData(
    buildDoc(`<!doctype html><html><body>
    <div id="content"><h1><span property="v:itemreviewed">${name}</span></h1></div>
    <div id="info">${info}<span class="pl">IMDb:</span> ${imdb}<br></div>
    </body></html>`)
  ),
  subjectId: "2373195",
});

const routeShow = (
  tmdbLink: string,
  seasonHref = seasonUrl,
  apiStatsReply?: { body: string; status?: number },
  api?: {
    series?: unknown;
    details?: unknown;
    detailsTransientFailure?: boolean;
    episodeRows?: unknown;
    episodeRatings?: unknown;
    episodeSeasonUrl?: string;
    episodePage?: string;
    pageStatus?: number;
    showAggregate?: {
      bestRating: string;
      ratingCount: string;
      ratingValue: string;
    } | null;
  }
) => {
  const requests: string[] = [];
  const episodeApiUrl = api?.episodeSeasonUrl ?? numericSeasonUrl;
  const episodeSeasonId = episodeApiUrl.split("/").at(-2);
  const apiBodies = new Map<string, unknown>([
    [seriesRatingApiUrl, api?.series],
    [seriesDetailsApiUrl, api?.details],
    [
      seasonRatingApiUrl
        .replace("3572", String(episodeSeasonId))
        .replace("part_2", "part_1"),
      api?.episodeRows,
    ],
    [
      seasonRatingApiUrl
        .replace("3572", String(episodeSeasonId))
        .replace("part_2", "part_3"),
      api?.episodeRatings,
    ],
  ]);
  let detailsTransientFailure = api?.detailsTransientFailure;
  mockNetwork((url) => {
    if (url === seriesDetailsApiUrl && detailsTransientFailure) {
      detailsTransientFailure = false;
      return { body: "", status: 408 };
    }
    const request = new URL(url);
    if (request.hostname === "www.serializd.com") {
      requests.push(url);
      if (api?.pageStatus) {
        return { body: "", status: api.pageStatus };
      }
      if (url === episodeApiUrl && api?.episodePage) {
        return { body: api.episodePage };
      }
      return {
        body: `<link rel="canonical" href="${showUrl}">
          <script type="application/ld+json">${JSON.stringify({
            "@type": "TVSeries",
            aggregateRating:
              api?.showAggregate === null
                ? undefined
                : (api?.showAggregate ?? {
                    bestRating: "5",
                    ratingCount: "161265",
                    ratingValue: "4.62",
                  }),
            sameAs: [tmdbLink],
            url: showUrl,
          })}</script><a href="${seasonHref}">Season 1</a>`,
      };
    }
    const apiBody = apiBodies.get(url);
    if (apiBody !== undefined) {
      return { body: JSON.stringify(apiBody) };
    }
    if (url === seasonRatingApiUrl) {
      return { body: JSON.stringify({ averageRating: 8.33 }) };
    }
    if (url === seasonStatsApiUrl) {
      return apiStatsReply ?? { body: "", status: 503 };
    }
    if (request.hostname === "www.wikidata.org") {
      return {
        body: JSON.stringify(
          request.searchParams.get("action") === "query"
            ? {
                query: {
                  search:
                    request.searchParams.get("srsearch") ===
                    `haswbstatement:P345=${imdbId}`
                      ? [{ title: "Q1079" }]
                      : [],
                },
              }
            : {
                entities: {
                  Q1079: {
                    claims: {
                      P31: [makeClaim({ id: "Q5398426" })],
                      P345: [makeClaim(imdbId)],
                      P4983: [makeClaim("1396")],
                    },
                    id: "Q1079",
                  },
                },
              }
        ),
      };
    }
    return { body: "", status: 404 };
  });
  return requests;
};

const mountSubject = (name: string, info: string, imdb?: string) => {
  const { onRatingUpdate, outcomes } = createRatingOutcomeCapture();
  const root = renderIntoRoot(
    <SubjectPageRuntime
      data={makeSubject(name, info, imdb)}
      doc={document}
      onRatingUpdate={onRatingUpdate}
    />
  );
  return { outcomes, root };
};

describe("SubjectPageRuntime Serializd", () => {
  setupSubjectRuntimeHooks();

  it.each([
    ["23.6K", null],
    ["23657", 23_657],
  ])(
    "reads a rendered season aggregate with count %s",
    (displayCount, count) => {
      const doc = buildDoc(`<div itemprop="aggregateRating">
      <span itemprop="ratingValue">4.17</span>
      <span itemprop="ratingCount">${displayCount}</span>
    </div>`);
      expect(
        readSeasonRating(doc, {
          season: 1,
          seasonId: "3572",
          seriesId: "1396",
          url: seasonUrl,
        })
      ).toStrictEqual({ count, displayCount, score: 4.17 });
    }
  );

  it("reads the displayed count from the matching season's Ratings link", () => {
    const doc = buildDoc(`<div itemprop="aggregateRating">
      <span itemprop="ratingValue">4.17</span>
      <a href="/show/Breaking-Bad-1396/reviews?seasonId=3572&amp;rating=5"><span></span></a>
      <a href="/show/Breaking-Bad-1396/reviews?seasonId=9999"><div><span>Ratings</span></div><span>42K</span></a>
      <a href="/show/Breaking-Bad-1396/reviews?seasonId=3572&amp;"><div><span>Ratings</span></div><span>23.6K</span></a>
    </div>`);
    expect(
      readSeasonRating(doc, {
        season: 1,
        seasonId: "3572",
        seriesId: "1396",
        url: seasonUrl,
      })
    ).toStrictEqual({ count: null, displayCount: "23.6K", score: 4.17 });
  });

  it("publishes a verified five-star series rating and reuses it on remount", async () => {
    const requests = routeShow("https://www.themoviedb.org/tv/1396");
    const first = mountSubject("绝命毒师 Breaking Bad", tvInfo);
    const update = await waitForRatingOutcome(
      first.outcomes,
      "serializd",
      "rating"
    );
    expect(update.result.rating).toMatchObject({
      count: 161_265,
      object: { kind: "series", season: null, seriesId: "1396" },
      score: 4.62,
      sourceUrl: showUrl,
      stale: false,
    });
    render(null, first.root);

    const next = mountSubject("绝命毒师 Breaking Bad", tvInfo);
    const cached = await waitForRatingOutcome(
      next.outcomes,
      "serializd",
      "rating"
    );
    expect(cached.result.diagnostic?.stage).toBe("cache");
    expect(requests).toStrictEqual([numericUrl]);
    render(null, next.root);
  });

  it("rejects a show page whose TMDB identity conflicts with the mapping", async () => {
    const requests = routeShow("https://www.themoviedb.org/tv/9999");
    const { outcomes, root } = mountSubject("绝命毒师 Breaking Bad", tvInfo);
    const update = await waitForRatingOutcome(
      outcomes,
      "serializd",
      "identity-conflict"
    );
    expect(update.result.rating).toBeNull();
    expect(requests).toStrictEqual([numericUrl]);
    render(null, root);
  });

  it("reads a whole-show score and histogram count without relying on the blocked page", async () => {
    const requests = routeShow(
      "https://www.themoviedb.org/tv/1396",
      seasonUrl,
      undefined,
      {
        pageStatus: 403,
        series: {
          averageRating: 9.23,
          ratings: [
            { rating: 9, ratingCount: 60_000 },
            { rating: 10, ratingCount: 101_265 },
          ],
          showDetails: { id: 1396 },
        },
      }
    );
    const { outcomes, root } = mountSubject("绝命毒师 Breaking Bad", tvInfo);
    const update = await waitForRatingOutcome(outcomes, "serializd", "rating");
    expect(update.result.rating).toMatchObject({
      count: 161_265,
      score: 4.62,
      sourceUrl: numericUrl,
    });
    expect(requests).toStrictEqual([]);
    render(null, root);
  });

  it("recovers a transient season API failure without opening a frame or reading the show page", async () => {
    const requests = routeShow(
      "https://www.themoviedb.org/tv/1396",
      seasonUrl,
      {
        body: JSON.stringify({ reviewCount: 23_682, watchedCount: 449_529 }),
      },
      {
        details: {
          id: 1396,
          seasons: [{ id: 3572, seasonId: 3572, seasonNumber: 1 }],
        },
        detailsTransientFailure: true,
        pageStatus: 403,
      }
    );
    const result = await fetchSerializdRating(
      buildContext(
        makeSubject("绝命毒师 第一季 Breaking Bad Season 1", tvInfo)
      ),
      new AbortController().signal,
      () => Promise.resolve(null)
    );
    expect(result.rating).toMatchObject({
      count: 23_682,
      displayCount: null,
      score: 4.17,
      sourceUrl: numericSeasonUrl,
    });
    expect(requests).toStrictEqual([]);
    expect(globalThis.GM_xmlhttpRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        anonymous: true,
        headers: expect.objectContaining({
          "X-Requested-With": "serializd_vercel",
        }),
        method: "GET",
        url: seasonRatingApiUrl,
      })
    );
    expect(
      document.querySelector('iframe[src$="#douban-plus-season-rating"]')
    ).toBeNull();
  });

  it.each([
    {
      label: "an ended series",
      status: "Ended",
      next: null,
      airing: "complete",
    },
    {
      label: "a running series between seasons",
      status: "Running",
      next: null,
      airing: undefined,
    },
    {
      label: "a running season with a scheduled episode",
      status: "Running",
      next: {
        id: 103,
        show_id: 1396,
        season_number: 1,
        episode_number: 3,
        air_date: "9999-01-01",
      },
      airing: "ongoing",
    },
    {
      label: "a running season with a foreign scheduled episode",
      status: "Running",
      next: {
        id: 103,
        show_id: 1234,
        season_number: 1,
        episode_number: 3,
        air_date: "9999-01-01",
      },
      airing: undefined,
    },
  ])(
    "loads verified single-season episodes for $label with no public pages",
    async ({ status, next, airing }) => {
      const requests = routeShow(
        "https://www.themoviedb.org/tv/1396",
        seasonUrl,
        undefined,
        {
          details: {
            id: 1396,
            numSeasons: 1,
            status,
            lastAirDate: "2008-01-27",
            nextEpisodeToAir: next,
            seasons: [
              {
                id: 3572,
                seasonId: 3572,
                seasonNumber: 1,
                airDate: "2008-01-20",
                episodeCount: 2,
              },
            ],
          },
          episodeRows: {
            seasonDetails: {
              id: 3572,
              seasonId: 3572,
              seasonNumber: 1,
              episodes: [
                {
                  episodeId: 101,
                  episodeNumber: 1,
                  seasonNumber: 1,
                  name: "Pilot",
                },
                {
                  episodeId: 102,
                  episodeNumber: 2,
                  seasonNumber: 1,
                  name: "Cat's in the Bag...",
                },
              ],
            },
          },
          episodeRatings: {
            averageRatingsForEpisodes: [
              { episodeNumber: 1, averageRating: 8.6 },
              { episodeNumber: 2, averageRating: 8.8 },
            ],
          },
          pageStatus: 403,
        }
      );
      const context = buildContext(
        makeSubject(
          "绝命毒师 Breaking Bad",
          '<span class="pl">首播:</span> 2008-01-20<br><span class="pl">集数:</span> 2<br>'
        )
      );
      const result = await fetchSerializdSeasonEpisodes(
        context,
        new AbortController().signal,
        () => Promise.resolve(null)
      );
      expect(result?.identity).toStrictEqual({
        seriesId: "1396",
        season: 1,
        seasonId: "3572",
      });
      expect(result?.airing).toBe(airing);
      expect(Object.hasOwn(result ?? {}, "airing")).toBe(airing !== undefined);
      expect(result?.episodes).toMatchObject([
        {
          episodeId: 101,
          episodeNumber: 1,
          rating: { score: 4.3 },
          sourceUrl: `${numericSeasonUrl}/episode/1`,
        },
        {
          episodeId: 102,
          episodeNumber: 2,
          rating: { score: 4.4 },
          sourceUrl: `${numericSeasonUrl}/episode/2`,
        },
      ]);
      expect(requests).toStrictEqual([]);
    }
  );

  it.each([
    ["2009-03-08", "complete"],
    ["9999-01-01", undefined],
    ["2009-02-30", undefined],
  ])(
    "refreshes a replaced season ID and checks later season air date %s",
    async (airDate, airing) => {
      const context = buildContext(
        makeSubject("绝命毒师 第一季 Breaking Bad Season 1", tvInfo)
      );
      routeShow(
        "https://www.themoviedb.org/tv/1396",
        seasonUrl,
        {
          body: JSON.stringify({ reviewCount: 42 }),
        },
        {
          details: {
            id: 1396,
            seasons: [{ id: 3572, seasonId: 3572, seasonNumber: 1 }],
          },
        }
      );
      const aggregate = await fetchSerializdRating(
        context,
        new AbortController().signal,
        getParent
      );
      expect(aggregate.rating?.sourceUrl).toBe(numericSeasonUrl);

      const newSeasonUrl = `${numericUrl}/season/5000/1`;
      const requests = routeShow(
        "https://www.themoviedb.org/tv/1396",
        seasonUrl,
        undefined,
        {
          details: {
            id: 1396,
            status: "Running",
            lastAirDate: "2009-05-31",
            nextEpisodeToAir: null,
            seasons: [
              {
                id: 5000,
                seasonId: 5000,
                seasonNumber: 1,
                airDate: "2008-01-20",
                episodeCount: 1,
              },
              {
                id: 3573,
                seasonId: 3573,
                seasonNumber: 2,
                airDate,
                episodeCount: 13,
              },
            ],
          },
          episodeSeasonUrl: newSeasonUrl,
          episodeRows: {
            seasonDetails: {
              id: 5000,
              seasonId: 5000,
              seasonNumber: 1,
              episodes: [{ episodeId: 201, episodeNumber: 1, seasonNumber: 1 }],
            },
          },
          episodeRatings: {
            averageRatingsForEpisodes: [
              { episodeNumber: 1, averageRating: 8.6 },
            ],
          },
        }
      );
      const result = await fetchSerializdSeasonEpisodes(
        context,
        new AbortController().signal,
        getParent
      );
      expect(result).toMatchObject({
        identity: { seriesId: "1396", season: 1, seasonId: "5000" },
        episodes: [{ episodeId: 201, sourceUrl: `${newSeasonUrl}/episode/1` }],
      });
      expect(result?.airing).toBe(airing);
      expect(Object.hasOwn(result ?? {}, "airing")).toBe(airing !== undefined);
      expect(requests).toStrictEqual([]);
    }
  );

  it.each([
    {
      label: "verified",
      pageSeasonId: 3572,
      episodes: [{ episodeId: 101, episodeNumber: 1, seasonNumber: 1 }],
      apiSeasonId: 3572,
      accepted: true,
    },
    {
      label: "linked",
      pageSeasonId: 3572,
      episodes: [{ episodeId: 101, episodeNumber: 1, seasonNumber: 1 }],
      apiSeasonId: 9999,
      accepted: true,
    },
    {
      label: "unverified",
      pageSeasonId: 9999,
      episodes: [{ episodeId: 101, episodeNumber: 1, seasonNumber: 1 }],
      apiSeasonId: 3572,
      accepted: false,
    },
    {
      label: "empty",
      pageSeasonId: 3572,
      episodes: [],
      apiSeasonId: 3572,
      accepted: false,
    },
  ])(
    "checks the $label public season when API episode rows are invalid",
    async ({ pageSeasonId, episodes, apiSeasonId, accepted }) => {
      const identity = {
        showId: 1396,
        seasonId: pageSeasonId,
        seasonNumber: 1,
      };
      const episodePage = `<link rel="canonical" href="${seasonUrl}">
      <script id="__NEXT_DATA__" type="application/json">${JSON.stringify({
        query: identity,
        props: {
          pageProps: {
            ...identity,
            showDetails: { id: 1396 },
            data: {
              seasonDetails: {
                id: pageSeasonId,
                seasonId: pageSeasonId,
                seasonNumber: 1,
                episodes,
              },
            },
          },
        },
      })}</script>`;
      const requests = routeShow(
        "https://www.themoviedb.org/tv/1396",
        seasonUrl,
        undefined,
        {
          details: {
            id: 1396,
            seasons: [
              { id: apiSeasonId, seasonId: apiSeasonId, seasonNumber: 1 },
            ],
          },
          episodeRows: {
            seasonDetails: {
              id: 9999,
              seasonId: 9999,
              seasonNumber: 1,
              episodes,
            },
          },
          episodeRatings: {
            averageRatingsForEpisodes: [
              { episodeNumber: 1, averageRating: 8.6 },
            ],
          },
          episodePage,
        }
      );
      const result = await fetchSerializdSeasonEpisodes(
        buildContext(
          makeSubject("绝命毒师 第一季 Breaking Bad Season 1", tvInfo)
        ),
        new AbortController().signal,
        () => Promise.resolve(null)
      );
      const expected = accepted
        ? {
            identity: { seriesId: "1396", season: 1, seasonId: "3572" },
            episodes: [
              {
                episodeId: 101,
                episodeNumber: 1,
                rating: { score: 4.3 },
                sourceUrl: `${seasonUrl}/episode/1`,
                stillUrl: null,
                title: null,
              },
            ],
          }
        : null;
      expect(result).toStrictEqual(expected);
      expect(requests).toContain(numericSeasonUrl);
    }
  );

  it("falls back to the linked season frame, rejects a foreign message, and isolates its snapshot", async () => {
    const requests = routeShow("https://www.themoviedb.org/tv/1396");
    const append = document.body.append.bind(document.body);
    const appendSpy = vi
      .spyOn(document.body, "append")
      .mockImplementation((...nodes) => {
        for (const node of nodes) {
          if (
            node instanceof HTMLIFrameElement &&
            node.src === `${seasonUrl}#douban-plus-season-rating`
          ) {
            node.srcdoc = "<!doctype html>";
          }
        }
        append(...nodes);
      });
    const season = mountSubject(
      "绝命毒师 第一季 Breaking Bad Season 1",
      `${tvInfo.replace("季数:</span> 5", "季数:</span> 1")}<span class="pl">集数:</span> 7<br>`,
      imdbId
    );
    const frame = await vi.waitFor(() => {
      const element = document.querySelector<HTMLIFrameElement>(
        'iframe[src$="#douban-plus-season-rating"]'
      );
      if (!element?.contentWindow) {
        throw new Error("Serializd season iframe is missing");
      }
      return element;
    });
    appendSpy.mockRestore();
    const message = (
      origin: string,
      score: number,
      displayCount: string | null
    ) => {
      window.dispatchEvent(
        new MessageEvent("message", {
          data: {
            kind: "douban-plus:serializd-season-rating",
            result: {
              count: null,
              displayCount,
              score,
              status: "rating",
            },
            url: seasonUrl,
          },
          origin,
          source: frame.contentWindow,
        })
      );
    };
    message("https://movie.douban.com", 1, "23.6K");
    message("https://www.serializd.com", 4.17, null);
    const frameConnectedAfterPartial = frame.isConnected;
    message("https://www.serializd.com", 4.17, "23.6K");
    const update = await waitForRatingOutcome(
      season.outcomes,
      "serializd",
      "rating"
    );
    expect(update.result.rating).toMatchObject({
      count: null,
      displayCount: "23.6K",
      object: { kind: "season", season: 1, seriesId: "1396" },
      score: 4.17,
      sourceUrl: seasonUrl,
    });
    await vi.waitFor(() => {
      const cell = season.root.querySelector(".atv-rating-panel-serializd");
      expect(
        cell?.querySelector(".atv-rating-score-reading")?.textContent
      ).toBe("4.2/5");
      expect(cell?.querySelector(".atv-rating-panel-count")?.textContent).toBe(
        "23.6K"
      );
      expect(cell?.querySelector("a:has(svg)")?.getAttribute("href")).toBe(
        seasonUrl
      );
    });
    expect({
      frameConnected: frame.isConnected,
      frameConnectedAfterPartial,
      letterboxd: season.root.querySelector(".atv-rating-panel-letterboxd"),
    }).toStrictEqual({
      frameConnected: false,
      frameConnectedAfterPartial: true,
      letterboxd: null,
    });
    render(null, season.root);

    const requestsBeforeRemount = requests.length;
    const remount = mountSubject(
      "绝命毒师 第一季 Breaking Bad Season 1",
      tvInfo
    );
    const cached = await waitForRatingOutcome(
      remount.outcomes,
      "serializd",
      "rating"
    );
    expect(cached.result).toMatchObject({
      diagnostic: { stage: "cache" },
      rating: { displayCount: "23.6K" },
    });
    await vi.waitFor(() => {
      expect(requests.slice(requestsBeforeRemount)).toContain(numericUrl);
    });
    render(null, remount.root);

    const series = mountSubject("绝命毒师 Breaking Bad", tvInfo);
    const wholeShow = await waitForRatingOutcome(
      series.outcomes,
      "serializd",
      "rating"
    );
    expect(wholeShow.result.rating).toMatchObject({ score: 4.62 });
    expect(requests.filter((url) => url === numericUrl)).toHaveLength(3);
    render(null, series.root);
  });

  it("retains a stale series snapshot for a missing aggregate and clears it for an explicit zero", async () => {
    const now = Date.now();
    const clock = vi.spyOn(Date, "now").mockReturnValue(now);
    const tmdbLink = "https://www.themoviedb.org/tv/1396";
    const context = buildContext(makeSubject("绝命毒师 Breaking Bad", tvInfo));
    const fetchRating = () =>
      fetchSerializdRating(context, new AbortController().signal, () =>
        Promise.resolve(null)
      );
    const key = "dp:serializd-rating-snapshots:v2";
    routeShow(tmdbLink);
    const initial = await fetchRating();
    const snapshot = localStorage.getItem(key);
    expect({ rating: initial.rating, stored: Boolean(snapshot) }).toMatchObject(
      {
        rating: { score: 4.62 },
        stored: true,
      }
    );
    clock.mockReturnValue(now + 8 * 24 * 60 * 60 * 1000);

    routeShow(tmdbLink, seasonUrl, undefined, { showAggregate: null });
    await expect(fetchRating()).resolves.toMatchObject({
      diagnostic: { reason: "parse-error", stage: "parse" },
      rating: { fetchedAt: now, score: 4.62, stale: true },
    });
    expect(localStorage.getItem(key)).toBe(snapshot);

    routeShow(tmdbLink, seasonUrl, undefined, {
      showAggregate: { bestRating: "5", ratingCount: "0", ratingValue: "0" },
    });
    await expect(fetchRating()).resolves.toMatchObject({
      diagnostic: { reason: "source-no-rating" },
      rating: null,
    });
    expect(JSON.parse(localStorage.getItem(key) ?? "{}")).toStrictEqual({});
  });

  it("retains a stale season snapshot when the show page omits its link", async () => {
    const context = buildContext(
      makeSubject("绝命毒师 第一季 Breaking Bad Season 1", tvInfo)
    );
    const key = "dp:serializd-rating-snapshots:v2";
    const object = {
      imdbId,
      kind: "season",
      season: 1,
      seriesId: "1396",
      subjectId: context.subjectId,
    };
    const fetchedAt = Date.now() - 8 * 24 * 60 * 60 * 1000;
    const snapshot = JSON.stringify({
      [JSON.stringify([object.subjectId, imdbId, "season", 1, "1396"])]: {
        count: 23_682,
        displayCount: null,
        fetchedAt,
        object,
        score: 4.17,
        sourceUrl: seasonUrl,
        stale: false,
      },
    });
    localStorage.setItem(key, snapshot);
    routeShow("https://www.themoviedb.org/tv/1396", "#");

    await expect(
      fetchSerializdRating(context, new AbortController().signal, () =>
        Promise.resolve(null)
      )
    ).resolves.toMatchObject({
      diagnostic: {
        errorCode: "serializd-season-link-missing",
        reason: "parse-error",
      },
      rating: { fetchedAt, score: 4.17, stale: true },
    });
    expect(localStorage.getItem(key)).toBe(snapshot);
  });

  it("requires an explicit link for the season selected in Douban", async () => {
    routeShow("https://www.themoviedb.org/tv/1396");
    const { outcomes, root } = mountSubject(
      "绝命毒师 Breaking Bad",
      '<span class="pl">首播:</span> 2008-01-20<br><span class="pl">季数:</span> <select id="season"><option value="1">1</option><option selected value="2">2</option></select><br>'
    );
    const update = await waitForRatingOutcome(
      outcomes,
      "serializd",
      "parse-error"
    );
    expect(update.result.rating).toBeNull();
    expect(update.result.diagnostic?.errorCode).toBe(
      "serializd-season-link-missing"
    );
    expect(document.querySelector('iframe[src*="serializd.com"]')).toBeNull();
    render(null, root);
  });

  it.each([
    ["电影", '<span class="pl">上映日期:</span> 2008-01-20<br>'],
    ["绝命毒师 Breaking Bad S02E03", tvInfo],
  ])(
    "skips non-series pages without requesting Serializd (%s)",
    async (name, info) => {
      const requests = routeShow("https://www.themoviedb.org/tv/1396");
      const { outcomes, root } = mountSubject(name, info);
      const update = await waitForRatingOutcome(
        outcomes,
        "serializd",
        "mapping-missing"
      );
      expect(update.result.diagnostic?.errorCode).toBe(
        "serializd-unsupported-subject"
      );
      expect(requests).toStrictEqual([]);
      render(null, root);
    }
  );
});
