import type { ImdbRating, RtObjectKind } from "@/modules/subject/domain";
import { gmGetResponse } from "@/shared/utils/request";

const IMDB_ORIGIN = "https://www.imdb.com";
const IMDB_REFERER = `${IMDB_ORIGIN}/`;
const REQUEST_TIMEOUT_MS = 12_000;
const SERIES_TYPES = new Set(["tvSeries", "tvMiniSeries"]);
const MOVIE_TYPES = new Set([
  "movie",
  "short",
  "tvMovie",
  "tvShort",
  "tvSpecial",
  "video",
]);

type RatingSummary = {
  aggregateRating?: unknown;
  voteCount?: unknown;
};
type TitlePageData = {
  props?: {
    pageProps?: {
      aboveTheFoldData?: {
        id?: unknown;
        ratingsSummary?: RatingSummary | null;
        series?: {
          series?: {
            id?: unknown;
            titleType?: { id?: unknown };
          };
        };
        titleText?: { text?: unknown };
        titleType?: { id?: unknown };
      };
      tconst?: unknown;
    };
  };
};
type TitlePageResult =
  | {
      rating: ImdbRating;
      sourceUrl: string;
      status: "matched";
      title: string;
      titleId: string;
    }
  | {
      reason:
        | "cancelled"
        | "identity-conflict"
        | "parse-error"
        | "request-error"
        | "source-no-rating";
      status: "unavailable";
    };
type PageReadResult =
  | { data: TitlePageData; status: "loaded" }
  | {
      reason: "cancelled" | "parse-error" | "request-error";
      status: "failed";
    };
type TitleTarget = {
  id: string;
  rating: RatingSummary | null | undefined;
  title: string | null;
  type: string | null;
};

const titleUrl = (titleId: string): string =>
  `${IMDB_ORIGIN}/title/${encodeURIComponent(titleId)}/`;

const pageDataFromHtml = (html: string): TitlePageData | null => {
  const script = html.match(
    /<script\b(?=[^>]*\bid=["']__NEXT_DATA__["'])[^>]*>(?<json>[\s\S]*?)<\/script>/iu
  )?.groups?.json;
  if (!script) {
    return null;
  }
  try {
    return JSON.parse(script) as TitlePageData;
  } catch {
    return null;
  }
};

const readPage = async (
  titleId: string,
  signal: AbortSignal
): Promise<PageReadResult> => {
  try {
    const response = await gmGetResponse(titleUrl(titleId), IMDB_REFERER, {
      signal,
      timeoutMs: REQUEST_TIMEOUT_MS,
    });
    const data = pageDataFromHtml(response.responseText);
    return data
      ? { data, status: "loaded" }
      : { reason: "parse-error", status: "failed" };
  } catch (error) {
    const cancelled =
      signal.aborted ||
      (error instanceof DOMException && error.name === "AbortError");
    return {
      reason: cancelled ? "cancelled" : "request-error",
      status: "failed",
    };
  }
};

const readTitleTarget = (
  page: TitlePageData,
  expectedId: string
): TitleTarget | null => {
  const pageProps = page.props?.pageProps;
  const title = pageProps?.aboveTheFoldData;
  if (pageProps?.tconst !== expectedId || title?.id !== expectedId) {
    return null;
  }
  return {
    id: expectedId,
    rating: title.ratingsSummary,
    title:
      typeof title.titleText?.text === "string" ? title.titleText.text : null,
    type: typeof title.titleType?.id === "string" ? title.titleType.id : null,
  };
};

const parentSeriesId = (
  page: TitlePageData,
  episodeId: string
): string | null => {
  const pageProps = page.props?.pageProps;
  const episode = pageProps?.aboveTheFoldData;
  const series = episode?.series?.series;
  return pageProps?.tconst === episodeId &&
    episode?.id === episodeId &&
    episode.titleType?.id === "tvEpisode" &&
    typeof series?.id === "string" &&
    /^tt\d+$/u.test(series.id) &&
    typeof series.titleType?.id === "string" &&
    SERIES_TYPES.has(series.titleType.id)
    ? series.id
    : null;
};

const ratingFromTarget = (
  target: TitleTarget,
  kind: RtObjectKind
): TitlePageResult => {
  const allowedTypes = kind === "series" ? SERIES_TYPES : MOVIE_TYPES;
  if (!target.type || !allowedTypes.has(target.type)) {
    return { reason: "identity-conflict", status: "unavailable" };
  }
  const aggregateRating = target.rating?.aggregateRating;
  const voteCount = target.rating?.voteCount;
  if (aggregateRating === null || aggregateRating === undefined) {
    return { reason: "source-no-rating", status: "unavailable" };
  }
  if (
    typeof aggregateRating !== "number" ||
    !Number.isFinite(aggregateRating) ||
    aggregateRating < 0 ||
    aggregateRating > 10 ||
    typeof voteCount !== "number" ||
    !Number.isSafeInteger(voteCount) ||
    voteCount <= 0 ||
    target.title === null
  ) {
    return { reason: "parse-error", status: "unavailable" };
  }
  return {
    rating: { count: voteCount, score: aggregateRating },
    sourceUrl: titleUrl(target.id),
    status: "matched",
    title: target.title,
    titleId: target.id,
  };
};

const fetchTitlePageRating = async (
  imdbId: string,
  kind: RtObjectKind,
  signal: AbortSignal
): Promise<TitlePageResult> => {
  if (kind === "season") {
    return { reason: "identity-conflict", status: "unavailable" };
  }
  const page = await readPage(imdbId, signal);
  if (page.status !== "loaded") {
    return { reason: page.reason, status: "unavailable" };
  }
  const target = readTitleTarget(page.data, imdbId);
  if (!target) {
    return { reason: "identity-conflict", status: "unavailable" };
  }
  if (kind !== "series" || target.type !== "tvEpisode") {
    return ratingFromTarget(target, kind);
  }

  const seriesId = parentSeriesId(page.data, imdbId);
  if (!seriesId) {
    return { reason: "identity-conflict", status: "unavailable" };
  }
  const seriesPage = await readPage(seriesId, signal);
  if (seriesPage.status !== "loaded") {
    return { reason: seriesPage.reason, status: "unavailable" };
  }
  const seriesTarget = readTitleTarget(seriesPage.data, seriesId);
  if (!seriesTarget) {
    return { reason: "identity-conflict", status: "unavailable" };
  }
  return ratingFromTarget(seriesTarget, "series");
};

export { fetchTitlePageRating, titleUrl };
export type { TitlePageResult };
