/* ── fetchImdbRating — Unit Tests ───────────────────────── */
/* Tests for src/modules/subject/api/external-ratings/imdb/index.ts. Mocks gmPost so no real HTTP. */

import { describe, it, expect, vi, beforeEach } from "vitest";

import { createSeasonIdentity } from "@/modules/subject/api/external-ratings/imdb/season-identity";
import type { gmGetResponse } from "@/shared/utils/request";
import { GmResponseUnavailableError } from "@/shared/utils/request";

import type {
  ImdbFallbackContext,
  ImdbFallbackResult,
} from "../../src/modules/subject/api/external-ratings/imdb/wikidata-fallback";

const mockPage = vi.hoisted(() => vi.fn<typeof gmGetResponse>());
const mockGmPost = vi.hoisted(() =>
  vi.fn<
    (
      url: string,
      body: string,
      referer?: string,
      headers?: Record<string, string>
    ) => Promise<string>
  >()
);
const mockWikidataFallback = vi.hoisted(() =>
  vi.fn<
    (
      context: ImdbFallbackContext,
      signal: AbortSignal
    ) => Promise<ImdbFallbackResult>
  >()
);

vi.mock(import("../../src/shared/utils/request"), async (importOriginal) => ({
  ...(await importOriginal()),
  gmGetResponse: mockPage,
  gmPost: mockGmPost,
}));
vi.mock(
  import("../../src/modules/subject/api/external-ratings/imdb/wikidata-fallback"),
  () => ({ fetchWikidataImdbFallback: mockWikidataFallback })
);

// Import after mocking
const { fetchImdbRating } =
  await import("../../src/modules/subject/api/external-ratings/imdb");

/* ── Helpers ──────────────────────────────────────────── */

const makeGraphQLSuccess = (
  score: number,
  count: number,
  title = "The Shawshank Redemption",
  series?: { id: string; titleText: string },
  titleType: string | null = series ? "tvEpisode" : "movie",
  titleId = "tt0111161"
): string =>
  JSON.stringify({
    data: {
      title: {
        id: titleId,
        ratingsSummary: { aggregateRating: score, voteCount: count },
        ...(series
          ? {
              series: {
                series: {
                  id: series.id,
                  titleText: { text: series.titleText },
                },
              },
            }
          : {}),
        titleText: { text: title },
        titleType: titleType ? { id: titleType } : undefined,
      },
    },
  });

const makeSeasonEpisodes = (
  episodes: { score: number; count: number }[]
): string =>
  JSON.stringify({
    data: {
      title: {
        id: "tt31510819",
        titleType: { id: "tvSeries" },
        episodes: {
          episodes: {
            edges: episodes.map(({ score, count }, index) => ({
              node: {
                id: `tt${String(index + 1).padStart(7, "0")}`,
                ratingsSummary: { aggregateRating: score, voteCount: count },
              },
            })),
            pageInfo: { endCursor: null, hasNextPage: false },
            total: episodes.length,
          },
        },
      },
    },
  });

const imdbContext = (
  imdbId: string,
  season: number | null = null,
  kind: "movie" | "series" | "season" = season === null ? "movie" : "season"
) => ({
  imdbId: imdbId || null,
  kind,
  season,
  subjectId: "1292052",
});

/* ── Suite ────────────────────────────────────────────── */

describe("fetchImdbRating", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    mockWikidataFallback.mockResolvedValue({
      reason: "missing",
      status: "unavailable",
    });
  });

  /* ── Happy path ────────────────────────────────── */

  it("returns rating object and title when GraphQL POST succeeds (t1)", async () => {
    mockGmPost.mockResolvedValue(
      makeGraphQLSuccess(9.3, 1_200_000, "The Shawshank Redemption")
    );

    const result = await fetchImdbRating(imdbContext("tt0111161"));

    expect(result.rating).toStrictEqual({ count: 1_200_000, score: 9.3 });
    expect(result.title).toBe("The Shawshank Redemption");
    expect(result.sourceUrl).toBe("https://www.imdb.com/title/tt0111161/");
  });

  it("retries a read-only GraphQL query once after a lost response", async () => {
    mockGmPost
      .mockRejectedValueOnce(new GmResponseUnavailableError("Timed out"))
      .mockResolvedValueOnce(makeGraphQLSuccess(9.3, 1_200_000));

    const result = await fetchImdbRating(imdbContext("tt0111161"));

    expect(result.rating).toStrictEqual({ count: 1_200_000, score: 9.3 });
    expect(mockGmPost).toHaveBeenCalledTimes(2);
  });

  it("sends the web client header with the GraphQL request (t2a)", async () => {
    mockGmPost.mockResolvedValue(
      makeGraphQLSuccess(
        8.5,
        500_000,
        undefined,
        undefined,
        "movie",
        "tt0120737"
      )
    );

    await fetchImdbRating(imdbContext("tt0120737"));

    expect(mockGmPost).toHaveBeenCalledOnce();
    const [[url, _body, referer, headers]] = mockGmPost.mock.calls;
    expect(url).toBe("https://graphql.imdb.com/");
    expect(referer).toBe("https://www.imdb.com/");
    expect(headers).toStrictEqual({
      "Content-Type": "application/json",
      "x-imdb-client-name": "imdb-web-next",
    });
  });

  it("sends correct GraphQL query content and variables (t2b)", async () => {
    mockGmPost.mockResolvedValue(
      makeGraphQLSuccess(
        8.5,
        500_000,
        undefined,
        undefined,
        "movie",
        "tt0120737"
      )
    );

    await fetchImdbRating(imdbContext("tt0120737"));

    const [[_url, body]] = mockGmPost.mock.calls;
    const parsed = JSON.parse(body);
    expect(parsed.query).toContain("GetRating");
    expect(parsed.query).toContain("titleText");
    expect(parsed.query).toContain("aggregateRating");
    expect(parsed.query).toContain("voteCount");
    expect(parsed.variables).toStrictEqual({ id: "tt0120737" });
  });

  /* ── Error handling ────────────────────────────── */

  it("returns null rating and null title when gmPost rejects (t3)", async () => {
    mockGmPost.mockRejectedValue(new Error("Network failure"));

    const result = await fetchImdbRating(imdbContext("tt0111161"));

    expect(result.rating).toBeNull();
    expect(result.title).toBeNull();
  });

  it("returns null rating and null title when GraphQL response has errors path (t4)", async () => {
    mockGmPost.mockResolvedValue(
      JSON.stringify({ errors: [{ message: "Not found" }] })
    );

    const result = await fetchImdbRating(imdbContext("tt0111161"));

    expect(result.rating).toBeNull();
    expect(result.title).toBeNull();
  });

  it("returns nulls when JSON parsing fails (t5)", async () => {
    mockGmPost.mockResolvedValue("not-json-at-all");

    const result = await fetchImdbRating(imdbContext("tt0111161"));

    expect(result.rating).toBeNull();
    expect(result.title).toBeNull();
  });

  it("uses the Wikidata rating snapshot after an IMDb API failure", async () => {
    mockGmPost.mockRejectedValue(new Error("Network failure"));
    mockWikidataFallback.mockResolvedValue({
      fallback: {
        asOf: "2026-10-06",
        entityId: "Q85879378",
        imdbId: "tt01565038",
        wikidataUrl: "https://www.wikidata.org/wiki/Q85879378",
      },
      rating: { count: 988, score: 6 },
      sourceUrl: "https://www.imdb.com/title/tt01565038/",
      status: "matched",
    });
    const outcomes: { errorCode: string | null; stage: string }[] = [];
    const context = imdbContext("tt01565038");

    const result = await fetchImdbRating(
      context,
      new AbortController().signal,
      (diagnostic) => outcomes.push(diagnostic)
    );

    expect(result).toMatchObject({
      fallback: { asOf: "2026-10-06", entityId: "Q85879378" },
      rating: { count: 988, score: 6 },
    });
    expect(mockWikidataFallback).toHaveBeenCalledWith(
      context,
      expect.any(AbortSignal)
    );
    expect(outcomes.at(-1)).toMatchObject({
      errorCode: "wikidata-imdb-fallback",
      stage: "fallback",
    });
  });

  it("rejects an IMDb response for a different tconst and tries the fallback", async () => {
    mockGmPost.mockResolvedValue(
      makeGraphQLSuccess(
        9.1,
        2000,
        "Different title",
        undefined,
        "movie",
        "tt7654321"
      )
    );
    mockWikidataFallback.mockResolvedValue({
      fallback: {
        asOf: "2026-10-06",
        entityId: "Q1",
        imdbId: "tt0111161",
        wikidataUrl: "https://www.wikidata.org/wiki/Q1",
      },
      rating: { count: 1234, score: 7.5 },
      sourceUrl: "https://www.imdb.com/title/tt0111161/",
      status: "matched",
    });

    const result = await fetchImdbRating(
      imdbContext("tt0111161"),
      new AbortController().signal
    );

    expect(result.rating).toStrictEqual({ count: 1234, score: 7.5 });
    expect(mockWikidataFallback).toHaveBeenCalledOnce();
  });

  it("does not replace IMDb's explicit no-rating response with an old Wikidata score", async () => {
    mockGmPost.mockResolvedValue(
      JSON.stringify({
        data: {
          title: {
            id: "tt12345678",
            ratingsSummary: null,
            titleText: { text: "Not yet released" },
            titleType: { id: "movie" },
          },
        },
      })
    );

    const result = await fetchImdbRating(
      imdbContext("tt12345678"),
      new AbortController().signal
    );

    expect(result.rating).toBeNull();
    expect(result.sourceUrl).toBe("https://www.imdb.com/title/tt12345678/");
    expect(mockWikidataFallback).not.toHaveBeenCalled();
  });

  it("follows an IMDb episode link to the parent series for a series page", async () => {
    mockGmPost
      .mockResolvedValueOnce(
        makeGraphQLSuccess(
          8.2,
          200,
          "Episode 1",
          { id: "tt31510819", titleText: "Example Series" },
          "tvEpisode",
          "tt37427409"
        )
      )
      .mockResolvedValueOnce(
        makeGraphQLSuccess(
          8.7,
          12_000,
          "Example Series",
          undefined,
          "tvSeries",
          "tt31510819"
        )
      );

    const result = await fetchImdbRating(
      imdbContext("tt37427409", null, "series")
    );

    expect(result.rating).toStrictEqual({ count: 12_000, score: 8.7 });
    expect(result.sourceUrl).toBe("https://www.imdb.com/title/tt31510819/");
    expect(result.title).toBe("Example Series");
    expect(mockGmPost).toHaveBeenCalledTimes(2);
  });

  it("can resolve a Wikidata IMDb fallback by Douban ID when the page has no IMDb ID", async () => {
    mockWikidataFallback.mockResolvedValue({
      fallback: {
        asOf: "2026-10-06",
        entityId: "Q85879378",
        imdbId: "tt01565038",
        wikidataUrl: "https://www.wikidata.org/wiki/Q85879378",
      },
      rating: { count: 988, score: 6 },
      sourceUrl: "https://www.imdb.com/title/tt01565038/",
      status: "matched",
    });
    const context = imdbContext("");

    const result = await fetchImdbRating(context, new AbortController().signal);

    expect(mockGmPost).not.toHaveBeenCalled();
    expect(mockWikidataFallback).toHaveBeenCalledWith(
      context,
      expect.any(AbortSignal)
    );
    expect(result.rating).toStrictEqual({ count: 988, score: 6 });
  });

  /* ── Caching ──────────────────────────────────── */

  it("returns cached value without HTTP request (t6)", async () => {
    // First call — populates cache
    mockGmPost.mockResolvedValue(makeGraphQLSuccess(9.3, 1_200_000));
    await fetchImdbRating(imdbContext("tt0111161"));
    expect(mockGmPost).toHaveBeenCalledOnce();

    // Second call — should use cache
    mockGmPost.mockClear();
    const result = await fetchImdbRating(imdbContext("tt0111161"));
    expect(result).toStrictEqual({
      rating: { count: 1_200_000, score: 9.3 },
      sourceUrl: "https://www.imdb.com/title/tt0111161/",
      title: "The Shawshank Redemption",
    });
    expect(mockGmPost).not.toHaveBeenCalled();
  });

  it("caches movie and series scores independently for the same IMDb ID", async () => {
    const imdbId = "tt0111161";
    const movie = imdbContext(imdbId);
    const series = imdbContext(imdbId, null, "series");
    mockGmPost
      .mockResolvedValueOnce(makeGraphQLSuccess(9.3, 1_200_000))
      .mockResolvedValueOnce(
        makeGraphQLSuccess(8.7, 12_000, "Example Series", undefined, "tvSeries")
      );

    await expect(fetchImdbRating(movie)).resolves.toMatchObject({
      rating: { score: 9.3 },
    });
    await expect(fetchImdbRating(series)).resolves.toMatchObject({
      rating: { score: 8.7 },
    });
    await expect(fetchImdbRating(movie)).resolves.toMatchObject({
      rating: { score: 9.3 },
    });
    await expect(fetchImdbRating(series)).resolves.toMatchObject({
      rating: { score: 8.7 },
    });
    expect(mockGmPost).toHaveBeenCalledTimes(2);
  });

  it("shares one episode lookup across season rating, episode list and provider retries", async () => {
    const { signal } = new AbortController();
    const identity = createSeasonIdentity("tt37427409", signal);
    mockGmPost
      .mockResolvedValueOnce(
        makeGraphQLSuccess(
          9,
          10,
          "Pilot",
          { id: "tt31510819", titleText: "Series" },
          "tvEpisode",
          "tt37427409"
        )
      )
      .mockResolvedValueOnce(makeSeasonEpisodes([{ count: 20, score: 8 }]));

    const [rating, seriesId, parent] = await Promise.all([
      fetchImdbRating(
        imdbContext("tt37427409", 2),
        signal,
        undefined,
        identity
      ),
      identity.getSeriesId(),
      identity.getEpisodeParent(),
    ]);
    expect(rating).toMatchObject({
      rating: { count: 20, score: 8 },
      title: "Series",
    });
    expect(seriesId).toBe("tt31510819");
    expect(parent).toStrictEqual({ parentId: "tt31510819", status: "matched" });
    expect(mockGmPost).toHaveBeenCalledTimes(2);
  });

  it("blocks a conflicting title ID across consumers without probing the episode page", async () => {
    const identity = createSeasonIdentity(
      "tt37427409",
      new AbortController().signal
    );
    mockGmPost.mockResolvedValueOnce(
      makeGraphQLSuccess(9, 10, "Wrong episode", {
        id: "tt31510819",
        titleText: "Other series",
      })
    );
    const [parent, seriesId] = await Promise.all([
      identity.getEpisodeParent(),
      identity.getSeriesId(),
    ]);
    expect(parent).toStrictEqual({
      status: "unavailable",
      reason: "identity-conflict",
    });
    expect(seriesId).toBeNull();
    expect(mockPage).not.toHaveBeenCalled();
    expect(mockGmPost).toHaveBeenCalledOnce();
  });

  it("does not probe an episode parent on a standalone season ID conflict", async () => {
    mockGmPost.mockResolvedValueOnce(
      makeGraphQLSuccess(
        9,
        10,
        "Wrong episode",
        undefined,
        "tvEpisode",
        "tt99999999"
      )
    );
    mockPage.mockRejectedValue(new Error("HTTP 404"));
    await fetchImdbRating(imdbContext("tt37427409", 2));
    expect(mockPage.mock.calls.map(([url]) => url)).toStrictEqual([
      "https://www.imdb.com/title/tt37427409/episodes/?season=2",
    ]);
  });

  it("rejects a different page parent when GraphQL omits the title type", async () => {
    const id = "tt37427409";
    const identity = createSeasonIdentity(id, new AbortController().signal);
    mockGmPost.mockResolvedValueOnce(
      makeGraphQLSuccess(
        9,
        10,
        "Pilot",
        { id: "tt31510819", titleText: "Series" },
        null,
        id
      )
    );
    const episode = {
      id,
      titleType: { id: "tvEpisode" },
      series: { series: { id: "tt99999999", titleType: { id: "tvSeries" } } },
    };
    const data = {
      props: { pageProps: { tconst: id, aboveTheFoldData: episode } },
    };
    mockPage.mockResolvedValueOnce({
      status: 200,
      finalUrl: `https://www.imdb.com/title/${id}/`,
      responseText: `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`,
    });
    await expect(identity.getSeriesId()).resolves.toBe("tt31510819");
    await expect(identity.getEpisodeParent()).resolves.toStrictEqual({
      status: "unavailable",
      reason: "identity-conflict",
    });
  });

  it("shares the episode page fallback when GraphQL omits the parent", async () => {
    const identity = createSeasonIdentity(
      "tt37427409",
      new AbortController().signal
    );
    mockGmPost.mockResolvedValueOnce(
      makeGraphQLSuccess(9, 10, "Pilot", undefined, "tvEpisode", "tt37427409")
    );
    mockPage.mockRejectedValue(new Error("HTTP 404"));
    const [seriesId, parent, retry] = await Promise.all([
      identity.getSeriesId(),
      identity.getEpisodeParent(),
      identity.getEpisodeParent(),
    ]);
    expect(seriesId).toBeNull();
    expect(parent).toStrictEqual({
      reason: "request-error",
      status: "unavailable",
    });
    expect(retry).toStrictEqual(parent);
    expect(mockGmPost).toHaveBeenCalledOnce();
    expect(mockPage).toHaveBeenCalledExactlyOnceWith(
      "https://www.imdb.com/title/tt37427409/",
      "https://www.imdb.com/",
      expect.any(Object)
    );
  });

  it("ignores a valid episode response arriving after shared cancellation", async () => {
    const controller = new AbortController();
    const identity = createSeasonIdentity("tt37427409", controller.signal);
    const pending = Promise.withResolvers<string>();
    mockGmPost.mockReturnValueOnce(pending.promise);
    const parent = identity.getEpisodeParent();
    const seriesId = identity.getSeriesId();
    controller.abort();
    pending.resolve(
      makeGraphQLSuccess(
        9,
        10,
        "Pilot",
        { id: "tt31510819", titleText: "Series" },
        "tvEpisode",
        "tt37427409"
      )
    );
    await expect(parent).resolves.toStrictEqual({
      status: "unavailable",
      reason: "cancelled",
    });
    await expect(seriesId).resolves.toBeNull();
    expect(mockPage).not.toHaveBeenCalled();
    expect(mockGmPost).toHaveBeenCalledOnce();
  });

  it("uses the parent series and only that season's episode ratings", async () => {
    mockGmPost
      .mockResolvedValueOnce(
        makeGraphQLSuccess(
          9.8,
          400,
          "Episode 1",
          {
            id: "tt31510819",
            titleText: "Example Series",
          },
          undefined,
          "tt37427409"
        )
      )
      .mockResolvedValueOnce(
        makeSeasonEpisodes([
          { count: 100, score: 9 },
          { count: 200, score: 8 },
        ])
      );

    const result = await fetchImdbRating(imdbContext("tt37427409", 2));

    expect(result).toStrictEqual({
      rating: { count: 300, score: 8.3 },
      sourceUrl: "https://www.imdb.com/title/tt31510819/episodes/?season=2",
      title: "Example Series",
    });
    expect(mockGmPost).toHaveBeenCalledTimes(2);
    const seasonRequest = mockGmPost.mock.calls[1]?.[1];
    const parsedSeasonRequest = JSON.parse(seasonRequest ?? "{}");
    expect(parsedSeasonRequest.query).toContain("GetSeasonEpisodes");
    expect(parsedSeasonRequest.query).toContain("$after: ID");
    expect(parsedSeasonRequest.variables).toStrictEqual({
      after: null,
      id: "tt31510819",
      season: "2",
    });
  });

  it("does not reuse a direct title rating for a season request", async () => {
    mockGmPost
      .mockResolvedValueOnce(
        makeGraphQLSuccess(
          9.8,
          400,
          "Episode 1",
          undefined,
          "movie",
          "tt37427409"
        )
      )
      .mockResolvedValueOnce(
        makeGraphQLSuccess(
          9.8,
          400,
          "Episode 1",
          {
            id: "tt31510819",
            titleText: "Example Series",
          },
          undefined,
          "tt37427409"
        )
      )
      .mockResolvedValueOnce(makeSeasonEpisodes([{ count: 500, score: 8.1 }]));

    await fetchImdbRating(imdbContext("tt37427409"));
    const seasonResult = await fetchImdbRating(imdbContext("tt37427409", 2));

    expect(seasonResult).toStrictEqual({
      rating: { count: 500, score: 8.1 },
      sourceUrl: "https://www.imdb.com/title/tt31510819/episodes/?season=2",
      title: "Example Series",
    });
    expect(mockGmPost).toHaveBeenCalledTimes(3);
  });

  it("returns no season rating when season episodes are unavailable", async () => {
    mockGmPost
      .mockResolvedValueOnce(
        makeGraphQLSuccess(
          9.8,
          400,
          "Episode 1",
          {
            id: "tt31510819",
            titleText: "Example Series",
          },
          undefined,
          "tt37427409"
        )
      )
      .mockResolvedValueOnce(makeSeasonEpisodes([]));

    const result = await fetchImdbRating(imdbContext("tt37427409", 2));

    expect(result).toStrictEqual({
      rating: null,
      sourceUrl: "https://www.imdb.com/title/tt31510819/episodes/?season=2",
      title: "Example Series",
    });
    expect(mockGmPost).toHaveBeenCalledTimes(2);
  });

  it("does not fall back to the title rating when the season query fails", async () => {
    mockGmPost
      .mockResolvedValueOnce(
        makeGraphQLSuccess(
          9.8,
          400,
          "Episode 1",
          {
            id: "tt31510819",
            titleText: "Example Series",
          },
          undefined,
          "tt37427409"
        )
      )
      .mockRejectedValueOnce(new Error("Network failure"));

    const result = await fetchImdbRating(imdbContext("tt37427409", 2));

    expect(result).toStrictEqual({
      rating: null,
      sourceUrl: "https://www.imdb.com/title/tt31510819/episodes/?season=2",
      title: "Example Series",
    });
    expect(mockGmPost).toHaveBeenCalledTimes(2);
  });

  it("does not treat an episode ID as its own parent series when IMDb omits the series", async () => {
    mockGmPost.mockResolvedValueOnce(
      makeGraphQLSuccess(
        8.2,
        200,
        "Episode 1",
        undefined,
        "tvEpisode",
        "tt37427409"
      )
    );

    const result = await fetchImdbRating(imdbContext("tt37427409", 2));

    expect(result).toStrictEqual({
      rating: null,
      sourceUrl: null,
      title: "Episode 1",
    });
    expect(mockGmPost).toHaveBeenCalledOnce();
  });

  it("does not reuse a legacy season cache created without a parent-series check", async () => {
    localStorage.setItem(
      "dp:imdb-cache-v2",
      JSON.stringify([
        [
          "tt37427409-s02",
          {
            expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
            value: {
              rating: { count: 500, score: 8.1 },
              sourceUrl:
                "https://www.imdb.com/title/tt37427409/episodes/?season=2",
              title: "Episode 1",
            },
          },
        ],
      ])
    );
    mockGmPost.mockResolvedValueOnce(
      makeGraphQLSuccess(
        8.1,
        500,
        "Episode 1",
        undefined,
        "tvEpisode",
        "tt37427409"
      )
    );

    const result = await fetchImdbRating(imdbContext("tt37427409", 2));

    expect(result).toStrictEqual({
      rating: null,
      sourceUrl: null,
      title: "Episode 1",
    });
    expect(mockGmPost).toHaveBeenCalledOnce();
  });

  it("does not reuse a season rating for a direct title request", async () => {
    mockGmPost
      .mockResolvedValueOnce(
        makeGraphQLSuccess(
          8.2,
          200,
          "Episode 1",
          {
            id: "tt31510819",
            titleText: "Example Series",
          },
          undefined,
          "tt37427409"
        )
      )
      .mockResolvedValueOnce(makeSeasonEpisodes([{ count: 500, score: 8.1 }]))
      .mockResolvedValueOnce(
        makeGraphQLSuccess(
          8.2,
          200,
          "Episode 1",
          undefined,
          "movie",
          "tt37427409"
        )
      );

    await fetchImdbRating(imdbContext("tt37427409", 2));
    const directResult = await fetchImdbRating(imdbContext("tt37427409"));

    expect(directResult).toStrictEqual({
      rating: { count: 200, score: 8.2 },
      sourceUrl: "https://www.imdb.com/title/tt37427409/",
      title: "Episode 1",
    });
    expect(mockGmPost).toHaveBeenCalledTimes(3);
  });

  it("skips expired cache entries (t7)", async () => {
    // Seed expired cache entry directly
    const expiredEntry = JSON.stringify([
      [
        "tt0111161",
        {
          expiresAt: Date.now() - 1000,
          rating: { count: 100, score: 5 },
        },
      ],
    ]);
    localStorage.setItem("dp:imdb-cache-v2", expiredEntry);

    mockGmPost.mockResolvedValue(makeGraphQLSuccess(9.3, 1_200_000));
    const result = await fetchImdbRating(imdbContext("tt0111161"));

    expect(result).toStrictEqual({
      rating: { count: 1_200_000, score: 9.3 },
      sourceUrl: "https://www.imdb.com/title/tt0111161/",
      title: "The Shawshank Redemption",
    });
    // Fresh fetch: the previous cache did not validate the IMDb parent series.
    expect(mockGmPost).toHaveBeenCalledOnce();
  });

  /* ── Edge cases ───────────────────────────────── */

  it("returns null for empty imdbId (t8)", async () => {
    const result = await fetchImdbRating(imdbContext(""));

    expect(result).toStrictEqual({
      rating: null,
      sourceUrl: null,
      title: null,
    });
    expect(mockGmPost).not.toHaveBeenCalled();
  });
});
