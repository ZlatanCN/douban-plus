import type { ImdbRating } from "@/modules/subject/domain";
import { gmGetResponse } from "@/shared/utils/request";

const IMDB_ORIGIN = "https://www.imdb.com";
const IMDB_REFERER = `${IMDB_ORIGIN}/`;
const REQUEST_TIMEOUT_MS = 12_000;
const SERIES_TYPES = new Set(["tvSeries", "tvMiniSeries"]);

type SeasonPageEpisode = {
  aggregateRating?: unknown;
  episode?: unknown;
  id?: unknown;
  season?: unknown;
  titleText?: unknown;
  type?: unknown;
  voteCount?: unknown;
};
type SeasonPageData = {
  props?: {
    pageProps?: {
      aboveTheFoldData?: {
        id?: unknown;
        series?: {
          series?: {
            id?: unknown;
            titleType?: { id?: unknown };
          };
        };
        titleType?: { id?: unknown };
      };
      contentData?: {
        entityMetadata?: {
          id?: unknown;
          titleType?: { id?: unknown };
          titleText?: { text?: unknown };
        };
        section?: {
          currentSeason?: unknown;
          episodes?: {
            hasNextPage?: unknown;
            items?: SeasonPageEpisode[];
            total?: unknown;
          };
          queryVariables?: {
            const?: unknown;
            filter?: { includeSeasons?: unknown };
          };
        };
      };
      tconst?: unknown;
    };
  };
};
type EpisodeTitleData = NonNullable<
  NonNullable<
    NonNullable<SeasonPageData["props"]>["pageProps"]
  >["aboveTheFoldData"]
>;
type ParsedSeasonRating = {
  rating: ImdbRating;
  title: string;
};
type SeasonPageParseResult =
  | { result: ParsedSeasonRating; status: "matched" }
  | {
      reason: "identity-conflict" | "parse-error" | "source-no-rating";
      status: "unavailable";
    };
type SeasonPageResult =
  | { result: ParsedSeasonRating; status: "matched" }
  | {
      reason:
        | "cancelled"
        | "identity-conflict"
        | "parse-error"
        | "request-error"
        | "source-no-rating";
      status: "unavailable";
    };
type ImdbHtmlResult =
  | { html: string; status: "loaded" }
  | {
      reason: "cancelled" | "request-error";
      status: "unavailable";
    };
type EpisodeParentResult =
  | { parentId: string; status: "matched" }
  | {
      reason: "identity-conflict" | "parse-error";
      status: "unavailable";
    };

const episodeListUrl = (seriesId: string, season: number): string =>
  `${IMDB_ORIGIN}/title/${encodeURIComponent(seriesId)}/episodes/?season=${season}`;

const nextDataFromHtml = (html: string): SeasonPageData | null => {
  const script = html.match(
    /<script\b(?=[^>]*\bid=["']__NEXT_DATA__["'])[^>]*>(?<json>[\s\S]*?)<\/script>/iu
  )?.groups?.json;
  if (!script) {
    return null;
  }
  try {
    return JSON.parse(script) as SeasonPageData;
  } catch {
    return null;
  }
};

type CompleteSeasonPage = {
  items: SeasonPageEpisode[];
  title: string;
};
type SeasonPageValidation =
  | { page: CompleteSeasonPage; status: "valid" }
  | {
      reason: "identity-conflict" | "parse-error";
      status: "invalid";
    };
type EpisodeRating =
  | { rating: null; status: "valid" }
  | { rating: { score: number; votes: number }; status: "valid" }
  | { status: "invalid" };

const isSeriesType = (value: unknown): value is string =>
  typeof value === "string" && SERIES_TYPES.has(value);

const matchesSeasonIdentity = (
  page: SeasonPageData,
  expectedSeriesId: string,
  expectedSeason: number
): boolean => {
  const content = page.props?.pageProps?.contentData;
  const entity = content?.entityMetadata;
  const section = content?.section;
  const includedSeasons = section?.queryVariables?.filter?.includeSeasons;
  const seasonText = String(expectedSeason);
  return (
    entity?.id === expectedSeriesId &&
    isSeriesType(entity.titleType?.id) &&
    section?.queryVariables?.const === expectedSeriesId &&
    section.currentSeason === seasonText &&
    Array.isArray(includedSeasons) &&
    includedSeasons.includes(seasonText)
  );
};

const parentSeriesIdForEpisode = (episode: EpisodeTitleData): string | null => {
  const series = episode.series?.series;
  if (
    typeof series?.id !== "string" ||
    !/^tt\d+$/u.test(series.id) ||
    !isSeriesType(series.titleType?.id)
  ) {
    return null;
  }
  return series.id;
};

const completeSeasonPage = (
  page: SeasonPageData
): CompleteSeasonPage | null => {
  const content = page.props?.pageProps?.contentData;
  const episodes = content?.section?.episodes;
  const items = episodes?.items;
  const title = content?.entityMetadata?.titleText?.text;
  if (
    episodes?.hasNextPage !== false ||
    !Array.isArray(items) ||
    !Number.isSafeInteger(episodes.total) ||
    episodes.total !== items.length ||
    items.length === 0 ||
    typeof title !== "string"
  ) {
    return null;
  }
  return { items, title };
};

const validateSeasonPage = (
  page: SeasonPageData,
  expectedSeriesId: string,
  expectedSeason: number
): SeasonPageValidation => {
  if (!matchesSeasonIdentity(page, expectedSeriesId, expectedSeason)) {
    return { reason: "identity-conflict", status: "invalid" };
  }
  const complete = completeSeasonPage(page);
  if (!complete) {
    return { reason: "parse-error", status: "invalid" };
  }
  return { page: complete, status: "valid" };
};

const hasValidEpisodeIdentity = (
  episode: SeasonPageEpisode,
  seasonText: string,
  maximumEpisodeNumber: number,
  episodeIds: Set<string>,
  episodeNumbers: Set<number>
): boolean => {
  const episodeNumber = Number(episode.episode);
  const isUnairedPilot =
    episodeNumber === 0 &&
    typeof episode.titleText === "string" &&
    /\bunaired(?:\s+original)?\s+pilot\b/iu.test(episode.titleText) &&
    (episode.aggregateRating === null ||
      episode.aggregateRating === undefined) &&
    (episode.voteCount === 0 ||
      episode.voteCount === null ||
      episode.voteCount === undefined);
  if (
    episode.type !== "tvEpisode" ||
    episode.season !== seasonText ||
    typeof episode.id !== "string" ||
    !/^tt\d+$/u.test(episode.id) ||
    episodeIds.has(episode.id) ||
    !Number.isSafeInteger(episodeNumber) ||
    episodeNumber < 0 ||
    (episodeNumber === 0 && !isUnairedPilot) ||
    episodeNumber > maximumEpisodeNumber ||
    episodeNumbers.has(episodeNumber)
  ) {
    return false;
  }
  episodeIds.add(episode.id);
  episodeNumbers.add(episodeNumber);
  return true;
};

const episodeRating = (episode: SeasonPageEpisode): EpisodeRating => {
  const score = episode.aggregateRating;
  const votes = episode.voteCount;
  if (score === null || score === undefined) {
    return votes === null || votes === undefined || votes === 0
      ? { rating: null, status: "valid" }
      : { status: "invalid" };
  }
  if (
    typeof score !== "number" ||
    !Number.isFinite(score) ||
    score < 0 ||
    score > 10 ||
    typeof votes !== "number" ||
    !Number.isSafeInteger(votes) ||
    votes < 0
  ) {
    return { status: "invalid" };
  }
  return votes === 0
    ? { rating: null, status: "valid" }
    : { rating: { score, votes }, status: "valid" };
};

const parseSeasonPageRating = (
  html: string,
  expectedSeriesId: string,
  expectedSeason: number
): SeasonPageParseResult => {
  const page = nextDataFromHtml(html);
  if (!page) {
    return { reason: "parse-error", status: "unavailable" };
  }
  const validation = validateSeasonPage(page, expectedSeriesId, expectedSeason);
  if (validation.status === "invalid") {
    return { reason: validation.reason, status: "unavailable" };
  }
  const { items, title } = validation.page;
  const seasonText = String(expectedSeason);
  const episodeIds = new Set<string>();
  const episodeNumbers = new Set<number>();
  let totalVotes = 0;
  let totalWeightedRating = 0;

  for (const episode of items) {
    if (
      !hasValidEpisodeIdentity(
        episode,
        seasonText,
        items.length,
        episodeIds,
        episodeNumbers
      )
    ) {
      return { reason: "parse-error", status: "unavailable" };
    }
    const currentRating = episodeRating(episode);
    if (currentRating.status === "invalid") {
      return { reason: "parse-error", status: "unavailable" };
    }
    if (currentRating.rating) {
      totalWeightedRating +=
        currentRating.rating.score * currentRating.rating.votes;
      totalVotes += currentRating.rating.votes;
    }
  }

  if (totalVotes === 0) {
    return { reason: "source-no-rating", status: "unavailable" };
  }

  return {
    result: {
      rating: {
        count: totalVotes,
        score: Math.round((totalWeightedRating / totalVotes) * 10) / 10,
      },
      title,
    },
    status: "matched",
  };
};

const fetchImdbHtml = async (
  url: string,
  signal: AbortSignal
): Promise<ImdbHtmlResult> => {
  try {
    const response = await gmGetResponse(url, IMDB_REFERER, {
      signal,
      timeoutMs: REQUEST_TIMEOUT_MS,
    });
    return { html: response.responseText, status: "loaded" };
  } catch (error) {
    const cancelled =
      signal.aborted ||
      (error instanceof DOMException && error.name === "AbortError");
    return {
      reason: cancelled ? "cancelled" : "request-error",
      status: "unavailable",
    };
  }
};

const seriesIdFromEpisodePage = (
  html: string,
  expectedEpisodeId: string
): EpisodeParentResult => {
  const pageData = nextDataFromHtml(html);
  if (!pageData) {
    return { reason: "parse-error", status: "unavailable" };
  }
  const page = pageData.props?.pageProps;
  const episode = page?.aboveTheFoldData;
  if (page?.tconst !== expectedEpisodeId || episode?.id !== expectedEpisodeId) {
    return { reason: "identity-conflict", status: "unavailable" };
  }
  if (episode.titleType?.id !== "tvEpisode") {
    if (isSeriesType(episode.titleType?.id)) {
      return { reason: "parse-error", status: "unavailable" };
    }
    return { reason: "identity-conflict", status: "unavailable" };
  }
  const parentId = parentSeriesIdForEpisode(episode);
  return parentId
    ? { parentId, status: "matched" }
    : { reason: "identity-conflict", status: "unavailable" };
};

const fetchSeasonPageRating = async (
  seriesId: string,
  season: number,
  signal: AbortSignal
): Promise<SeasonPageResult> => {
  const seasonPage = await fetchImdbHtml(
    episodeListUrl(seriesId, season),
    signal
  );
  if (seasonPage.status === "loaded") {
    const result = parseSeasonPageRating(seasonPage.html, seriesId, season);
    if (result.status === "matched") {
      return result;
    }
    if (result.reason === "source-no-rating") {
      return result;
    }
  } else if (seasonPage.reason === "cancelled") {
    return seasonPage;
  }

  // Douban sometimes links an IMDb episode tconst instead of the parent series.
  // IMDb returns 404 for an episode's own episodes list, so resolve its verified
  // parent from that episode page before requesting the selected season.
  const episodePage = await fetchImdbHtml(
    `${IMDB_ORIGIN}/title/${encodeURIComponent(seriesId)}/`,
    signal
  );
  if (episodePage.status !== "loaded") {
    if (episodePage.reason === "cancelled") {
      return episodePage;
    }
    if (seasonPage.status === "unavailable") {
      return seasonPage;
    }
    return { reason: "parse-error", status: "unavailable" };
  }
  const parentResult = seriesIdFromEpisodePage(episodePage.html, seriesId);
  if (parentResult.status !== "matched") {
    return parentResult;
  }
  const parentSeriesId = parentResult.parentId;

  const parentSeasonPage = await fetchImdbHtml(
    episodeListUrl(parentSeriesId, season),
    signal
  );
  if (parentSeasonPage.status !== "loaded") {
    return parentSeasonPage;
  }
  const parentRating = parseSeasonPageRating(
    parentSeasonPage.html,
    parentSeriesId,
    season
  );
  return parentRating;
};

export { episodeListUrl, fetchSeasonPageRating, parseSeasonPageRating };
export type { SeasonPageResult };
