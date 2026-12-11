import type {
  ExternalRatingDiagnostic,
  ExternalRatingReason,
} from "@/modules/subject/api/external-ratings/outcome";
import { createRatingDiagnostic } from "@/modules/subject/api/external-ratings/outcome";
import type { ImdbRating } from "@/modules/subject/domain";
import { readFreshImdbSeasonRating } from "@/modules/subject/episodes/snapshot";
import type { EpisodeScope } from "@/modules/subject/episodes/snapshot";
import { createCache } from "@/shared/utils/cache";

import type { ParsedResponse } from "./parsers";
import { fetchSeasonRating, fetchTitleInfo } from "./query";
import type { TitleInfoResult } from "./query";
import { episodeListUrl, fetchSeasonPageRating } from "./season-page";
import type { GetEpisodeParent } from "./season-page";
import { fetchTitlePageRating } from "./title-page";
import { fetchWikidataImdbFallback } from "./wikidata-fallback";
import type {
  ImdbFallbackContext,
  ImdbFallbackInfo,
  ImdbFallbackResult,
} from "./wikidata-fallback";

const imdbCache = createCache<{
  fallback: ImdbFallbackInfo | null;
  fetchedAt: number;
  rating: NonNullable<ImdbRating>;
  sourceUrl: string | null;
  title: string;
}>("dp:imdb-cache-v5", 30 * 24 * 60 * 60 * 1000);
const SERIES_TITLE_TYPES = new Set(["tvSeries", "tvMiniSeries"]);
const EPISODE_TITLE_TYPE = "tvEpisode";
const NON_MOVIE_TITLE_TYPES = new Set([
  "podcastEpisode",
  "podcastSeries",
  "tvEpisode",
  "tvMiniSeries",
  "tvSeries",
  "videoGame",
]);

type FetchImdbResult = {
  fallback?: ImdbFallbackInfo;
  rating: ImdbRating | null;
  sourceUrl: string | null;
  title: string | null;
};
type OnImdbOutcome = (diagnostic: ExternalRatingDiagnostic) => void;
type GetSeasonTitleInfo = () => Promise<TitleInfoResult>;
type ImdbRatingContext = ImdbFallbackContext & { episodeScope?: EpisodeScope };
type WikidataFallbackReason = Extract<
  ImdbFallbackResult,
  { status: "unavailable" }
>["reason"];

const makeDiagnostic = (
  reason: ExternalRatingReason,
  stage: ExternalRatingDiagnostic["stage"],
  target: string | null,
  cacheAgeMs: number | null = null,
  errorCode: string | null = null
): ExternalRatingDiagnostic =>
  createRatingDiagnostic(reason, stage, target, { cacheAgeMs, errorCode });

const cacheKeyFor = (context: ImdbRatingContext): string =>
  JSON.stringify([
    context.subjectId,
    context.imdbId,
    context.kind,
    context.season,
  ]);

const imdbTitleUrl = (titleId: string): string =>
  `https://www.imdb.com/title/${encodeURIComponent(titleId)}/`;

const imdbSeasonUrl = (seriesId: string, season: number): string =>
  `${imdbTitleUrl(seriesId)}episodes/?season=${season}`;

const cachedRating = (
  target: string,
  entry: ReturnType<typeof imdbCache.get>,
  onOutcome?: OnImdbOutcome
): FetchImdbResult | null => {
  if (!entry) {
    return null;
  }
  onOutcome?.(
    makeDiagnostic(
      "rating",
      "cache",
      entry.fallback?.entityId ?? target,
      Number.isFinite(entry.fetchedAt)
        ? Math.max(0, Date.now() - entry.fetchedAt)
        : null,
      entry.fallback ? "wikidata-imdb-fallback" : null
    )
  );
  return {
    ...(entry.fallback ? { fallback: entry.fallback } : {}),
    rating: entry.rating,
    sourceUrl: entry.sourceUrl,
    title: entry.title,
  };
};

const diagnosticStage = (
  reason: ExternalRatingReason
): ExternalRatingDiagnostic["stage"] =>
  reason === "request-error" || reason === "cancelled" ? "request" : "parse";

const publishTitleFailure = (
  target: string,
  failure: Extract<TitleInfoResult, { errorCode: string }>,
  onOutcome?: OnImdbOutcome
): void => {
  onOutcome?.(
    makeDiagnostic(
      failure.reason,
      diagnosticStage(failure.reason),
      target,
      null,
      failure.errorCode
    )
  );
};

const resolveSeasonSeries = (
  imdbId: string,
  titleInfo: ParsedResponse,
  onOutcome?: OnImdbOutcome
): { seriesId: string; title: string | null } | null => {
  const { seriesInfo, titleText, titleTypeId } = titleInfo;
  if (
    titleTypeId !== null &&
    !SERIES_TITLE_TYPES.has(titleTypeId) &&
    titleTypeId !== EPISODE_TITLE_TYPE
  ) {
    onOutcome?.(
      makeDiagnostic(
        "mapping-missing",
        "mapping",
        imdbId,
        null,
        "season-type-mismatch"
      )
    );
    return null;
  }
  const seriesId =
    titleTypeId && SERIES_TITLE_TYPES.has(titleTypeId)
      ? imdbId
      : seriesInfo?.id;
  if (
    !seriesId ||
    !/^tt\d+$/u.test(seriesId) ||
    (titleTypeId === EPISODE_TITLE_TYPE && seriesId === imdbId)
  ) {
    onOutcome?.(
      makeDiagnostic(
        "mapping-missing",
        "mapping",
        imdbId,
        null,
        "season-parent-missing"
      )
    );
    return null;
  }
  return {
    seriesId,
    title:
      seriesId === imdbId ? titleText : (seriesInfo?.titleText ?? titleText),
  };
};

const fetchSeasonTitleRating = async (
  context: ImdbRatingContext,
  cacheKey: string,
  signal: AbortSignal | undefined,
  onOutcome?: OnImdbOutcome,
  getSeasonTitleInfo?: GetSeasonTitleInfo
): Promise<FetchImdbResult> => {
  const { imdbId, season } = context;
  if (!imdbId || season === null) {
    return { rating: null, sourceUrl: null, title: null };
  }
  const titleInfoResult = await (getSeasonTitleInfo?.() ??
    fetchTitleInfo(imdbId, signal, true));
  if ("errorCode" in titleInfoResult) {
    publishTitleFailure(imdbId, titleInfoResult, onOutcome);
    return { rating: null, sourceUrl: null, title: null };
  }

  const target = resolveSeasonSeries(
    imdbId,
    titleInfoResult.response,
    onOutcome
  );
  if (!target) {
    return {
      rating: null,
      sourceUrl: null,
      title: titleInfoResult.response.titleText,
    };
  }

  const { seriesId, title } = target;
  const sourceUrl = imdbSeasonUrl(seriesId, season);
  const snapshot =
    context.episodeScope &&
    readFreshImdbSeasonRating(context.episodeScope, seriesId, season);
  if (snapshot && !signal?.aborted) {
    onOutcome?.(
      makeDiagnostic(
        "rating",
        "cache",
        `${seriesId}-s${season}`,
        Math.max(0, Date.now() - snapshot.checkedAt)
      )
    );
    return { rating: snapshot.rating, sourceUrl, title };
  }
  const seasonResult = await fetchSeasonRating(seriesId, season, signal);
  if (seasonResult.status === "source-no-rating") {
    onOutcome?.(
      makeDiagnostic("source-no-rating", "rating", `${seriesId}-s${season}`)
    );
    return { rating: null, sourceUrl, title };
  }
  if (seasonResult.status !== "rating") {
    onOutcome?.(
      makeDiagnostic(
        seasonResult.status,
        diagnosticStage(seasonResult.status),
        `${seriesId}-s${season}`,
        null,
        seasonResult.errorCode
      )
    );
    return { rating: null, sourceUrl, title };
  }

  const cacheTitle = title ?? "";
  const fetchedAt = Date.now();
  imdbCache.set(cacheKey, {
    fallback: null,
    fetchedAt,
    rating: seasonResult.rating,
    sourceUrl,
    title: cacheTitle,
  });
  onOutcome?.(makeDiagnostic("rating", "rating", `${seriesId}-s${season}`, 0));
  return {
    rating: seasonResult.rating,
    sourceUrl,
    title: cacheTitle,
  };
};

type DirectTitleResolution =
  | { info: ParsedResponse; status: "matched" }
  | { status: "unavailable"; title: string | null };

const resolveDirectTitleInfo = async (
  context: ImdbRatingContext,
  imdbId: string,
  initialInfo: ParsedResponse,
  signal: AbortSignal | undefined,
  onOutcome?: OnImdbOutcome
): Promise<DirectTitleResolution> => {
  let titleInfo = initialInfo;
  if (
    context.kind === "series" &&
    titleInfo.titleTypeId === EPISODE_TITLE_TYPE
  ) {
    const seriesId = titleInfo.seriesInfo?.id;
    if (!seriesId) {
      onOutcome?.(
        makeDiagnostic(
          "mapping-missing",
          "mapping",
          imdbId,
          null,
          "episode-series-missing"
        )
      );
      return { status: "unavailable", title: titleInfo.titleText };
    }
    const seriesInfo = await fetchTitleInfo(seriesId, signal);
    if ("errorCode" in seriesInfo) {
      publishTitleFailure(seriesId, seriesInfo, onOutcome);
      return { status: "unavailable", title: null };
    }
    titleInfo = seriesInfo.response;
  }

  const isMovieMismatch =
    context.kind === "movie" &&
    titleInfo.titleTypeId !== null &&
    NON_MOVIE_TITLE_TYPES.has(titleInfo.titleTypeId);
  const isSeriesMismatch =
    context.kind === "series" &&
    Boolean(titleInfo.titleTypeId) &&
    !SERIES_TITLE_TYPES.has(titleInfo.titleTypeId ?? "");
  if (isMovieMismatch || isSeriesMismatch) {
    onOutcome?.(
      makeDiagnostic(
        "mapping-missing",
        "mapping",
        imdbId,
        null,
        isMovieMismatch ? "movie-type-mismatch" : "series-type-mismatch"
      )
    );
    return { status: "unavailable", title: titleInfo.titleText };
  }
  return { info: titleInfo, status: "matched" };
};

const fetchDirectTitleRating = async (
  context: ImdbRatingContext,
  cacheKey: string,
  signal: AbortSignal | undefined,
  onOutcome?: OnImdbOutcome
): Promise<FetchImdbResult> => {
  const { imdbId } = context;
  if (!imdbId) {
    return { rating: null, sourceUrl: null, title: null };
  }
  const titleInfoResult = await fetchTitleInfo(imdbId, signal);
  if ("errorCode" in titleInfoResult) {
    publishTitleFailure(imdbId, titleInfoResult, onOutcome);
    return { rating: null, sourceUrl: null, title: null };
  }

  const resolution = await resolveDirectTitleInfo(
    context,
    imdbId,
    titleInfoResult.response,
    signal,
    onOutcome
  );
  if (resolution.status !== "matched") {
    return { rating: null, sourceUrl: null, title: resolution.title };
  }

  const titleInfo = resolution.info;
  const { aggregateRating, voteCount, titleText } = titleInfo;
  if (typeof aggregateRating !== "number" || typeof voteCount !== "number") {
    onOutcome?.(makeDiagnostic("source-no-rating", "rating", imdbId));
    return {
      rating: null,
      sourceUrl: imdbTitleUrl(titleInfo.titleId),
      title: titleText,
    };
  }
  const rating: NonNullable<ImdbRating> = {
    count: voteCount,
    score: aggregateRating,
  };
  const title = typeof titleText === "string" ? titleText : "";
  const sourceUrl = imdbTitleUrl(titleInfo.titleId);
  imdbCache.set(cacheKey, {
    fallback: null,
    fetchedAt: Date.now(),
    rating,
    sourceUrl,
    title,
  });
  onOutcome?.(makeDiagnostic("rating", "rating", imdbId, 0));
  return { rating, sourceUrl, title };
};

type PrimaryRatingResolution = {
  outcome: ExternalRatingDiagnostic | null;
  result: FetchImdbResult;
};
type PageRatingAttempt =
  | { result: FetchImdbResult; status: "stop" | "matched" }
  | { status: "continue" };

const fetchPrimaryRating = async (
  context: ImdbRatingContext,
  cacheKey: string,
  signal: AbortSignal | undefined,
  onOutcome?: OnImdbOutcome,
  getSeasonTitleInfo?: GetSeasonTitleInfo
): Promise<PrimaryRatingResolution> => {
  let outcome: ExternalRatingDiagnostic | null = null;
  const captureOutcome = (diagnostic: ExternalRatingDiagnostic): void => {
    outcome = diagnostic;
    onOutcome?.(diagnostic);
  };
  const emptyResult: FetchImdbResult = {
    rating: null,
    sourceUrl: null,
    title: null,
  };
  if (!context.imdbId) {
    return { outcome, result: emptyResult };
  }
  const result =
    context.season === null
      ? await fetchDirectTitleRating(context, cacheKey, signal, captureOutcome)
      : await fetchSeasonTitleRating(
          context,
          cacheKey,
          signal,
          captureOutcome,
          getSeasonTitleInfo
        );
  return { outcome, result };
};

const cachePageRating = (
  cacheKey: string,
  rating: NonNullable<ImdbRating>,
  sourceUrl: string,
  title: string
): FetchImdbResult => {
  imdbCache.set(cacheKey, {
    fallback: null,
    fetchedAt: Date.now(),
    rating,
    sourceUrl,
    title,
  });
  return { rating, sourceUrl, title };
};

type PageFailureReason =
  | "cancelled"
  | "identity-conflict"
  | "parse-error"
  | "request-error"
  | "source-no-rating";

const stopAfterPageFailure = (
  reason: PageFailureReason,
  target: string,
  source: "season-page" | "title-page",
  onOutcome?: OnImdbOutcome
): boolean => {
  if (
    reason !== "source-no-rating" &&
    reason !== "identity-conflict" &&
    reason !== "cancelled"
  ) {
    return false;
  }
  let stage: ExternalRatingDiagnostic["stage"] = "rating";
  if (reason === "cancelled") {
    stage = "request";
  } else if (reason === "identity-conflict") {
    stage = "identity";
  }
  onOutcome?.(
    makeDiagnostic(reason, stage, target, null, `imdb-${source}-${reason}`)
  );
  return true;
};

const resolveImdbPageRating = async (
  context: ImdbRatingContext,
  cacheKey: string,
  signal: AbortSignal,
  onOutcome?: OnImdbOutcome,
  getEpisodeParent?: GetEpisodeParent
): Promise<PageRatingAttempt> => {
  const { imdbId, season } = context;
  if (!imdbId) {
    return { status: "continue" };
  }
  const emptyResult: FetchImdbResult = {
    rating: null,
    sourceUrl: null,
    title: null,
  };

  if (context.kind === "season" && season !== null) {
    const page = await fetchSeasonPageRating(
      imdbId,
      season,
      signal,
      getEpisodeParent
    );
    if (page.status === "matched") {
      const sourceUrl = episodeListUrl(page.seriesId, season);
      const result = cachePageRating(
        cacheKey,
        page.result.rating,
        sourceUrl,
        page.result.title
      );
      onOutcome?.(
        makeDiagnostic(
          "rating",
          "rating",
          `${page.seriesId}-s${season}`,
          0,
          "imdb-season-page-rating"
        )
      );
      return { result, status: "matched" };
    }
    return stopAfterPageFailure(
      page.reason,
      `${imdbId}-s${season}`,
      "season-page",
      onOutcome
    )
      ? { result: emptyResult, status: "stop" }
      : { status: "continue" };
  }

  if (season !== null) {
    return { status: "continue" };
  }
  const page = await fetchTitlePageRating(imdbId, context.kind, signal);
  if (page.status === "matched") {
    const result = cachePageRating(
      cacheKey,
      page.rating,
      page.sourceUrl,
      page.title
    );
    onOutcome?.(
      makeDiagnostic(
        "rating",
        "rating",
        page.titleId,
        0,
        "imdb-title-page-rating"
      )
    );
    return { result, status: "matched" };
  }
  if (stopAfterPageFailure(page.reason, imdbId, "title-page", onOutcome)) {
    return { result: emptyResult, status: "stop" };
  }
  return { status: "continue" };
};

const wikidataFailureDiagnostic = (
  reason: WikidataFallbackReason,
  target: string
): ExternalRatingDiagnostic => {
  let diagnosticReason: ExternalRatingReason;
  let stage: ExternalRatingDiagnostic["stage"];
  switch (reason) {
    case "ambiguous": {
      diagnosticReason = "identity-conflict";
      stage = "identity";
      break;
    }
    case "missing": {
      diagnosticReason = "mapping-missing";
      stage = "mapping";
      break;
    }
    case "parse-error": {
      diagnosticReason = "parse-error";
      stage = "parse";
      break;
    }
    default: {
      diagnosticReason = "request-error";
      stage = "request";
    }
  }
  return makeDiagnostic(
    diagnosticReason,
    stage,
    target,
    null,
    `wikidata-${reason}`
  );
};

const reportWikidataFailure = (
  fallback: Extract<ImdbFallbackResult, { status: "unavailable" }>,
  primaryOutcome: ExternalRatingDiagnostic | null,
  target: string,
  onOutcome?: OnImdbOutcome
): void => {
  const fallbackDiagnostic = wikidataFailureDiagnostic(fallback.reason, target);
  if (!primaryOutcome) {
    onOutcome?.(fallbackDiagnostic);
    return;
  }
  const isAmbiguous = fallback.reason === "ambiguous";
  const fallbackCode = `wikidata-${fallback.reason}`;
  onOutcome?.({
    ...primaryOutcome,
    ...(isAmbiguous ? { reason: "identity-conflict", stage: "identity" } : {}),
    errorCode: primaryOutcome.errorCode
      ? `${primaryOutcome.errorCode};${fallbackCode}`
      : fallbackCode,
  });
};

const wikidataRequestFailureReason = (
  error: unknown,
  signal: AbortSignal
): ExternalRatingReason => {
  if (
    signal.aborted ||
    (error instanceof DOMException && error.name === "AbortError")
  ) {
    return "cancelled";
  }
  return error instanceof SyntaxError ? "parse-error" : "request-error";
};

const resolveWikidataFallback = async (
  context: ImdbRatingContext,
  cacheKey: string,
  primary: PrimaryRatingResolution,
  signal: AbortSignal,
  onOutcome?: OnImdbOutcome
): Promise<FetchImdbResult> => {
  const target = context.imdbId ?? context.subjectId;
  let fallback: ImdbFallbackResult;
  try {
    fallback = await fetchWikidataImdbFallback(
      { ...context, imdbId: context.imdbId },
      signal
    );
  } catch (error) {
    const reason = wikidataRequestFailureReason(error, signal);
    const code = reason === "cancelled" ? "aborted" : `wikidata-${reason}`;
    if (primary.outcome) {
      onOutcome?.({
        ...primary.outcome,
        errorCode: primary.outcome.errorCode
          ? `${primary.outcome.errorCode};${code}`
          : code,
      });
    } else {
      onOutcome?.(
        makeDiagnostic(reason, diagnosticStage(reason), target, null, code)
      );
    }
    return primary.result;
  }
  if (fallback.status === "matched") {
    const result: FetchImdbResult = {
      fallback: fallback.fallback,
      rating: fallback.rating,
      sourceUrl: fallback.sourceUrl,
      title: null,
    };
    imdbCache.set(cacheKey, {
      fallback: fallback.fallback,
      fetchedAt: Date.now(),
      rating: fallback.rating,
      sourceUrl: fallback.sourceUrl,
      title: "",
    });
    onOutcome?.(
      makeDiagnostic(
        "rating",
        "fallback",
        fallback.fallback.entityId,
        0,
        "wikidata-imdb-fallback"
      )
    );
    return result;
  }
  reportWikidataFailure(fallback, primary.outcome, target, onOutcome);
  return primary.result;
};

const fetchImdbRating = async (
  context: ImdbRatingContext,
  signal?: AbortSignal,
  onOutcome?: OnImdbOutcome,
  getSeasonTitleInfo?: GetSeasonTitleInfo,
  getEpisodeParent?: GetEpisodeParent
): Promise<FetchImdbResult> => {
  const target = context.imdbId ?? context.subjectId;
  const cacheKey = cacheKeyFor(context);
  const cached = cachedRating(target, imdbCache.get(cacheKey), onOutcome);
  if (cached) {
    return cached;
  }
  if (signal?.aborted) {
    onOutcome?.(
      makeDiagnostic("cancelled", "request", target, null, "aborted")
    );
    return { rating: null, sourceUrl: null, title: null };
  }

  const primary = await fetchPrimaryRating(
    context,
    cacheKey,
    signal,
    onOutcome,
    getSeasonTitleInfo
  );
  if (primary.result.rating || primary.outcome?.reason === "cancelled") {
    return primary.result;
  }
  if (signal?.aborted) {
    onOutcome?.(
      makeDiagnostic("cancelled", "request", target, null, "aborted")
    );
    return primary.result;
  }

  const pageRating = await resolveImdbPageRating(
    context,
    cacheKey,
    signal ?? new AbortController().signal,
    onOutcome,
    getEpisodeParent
  );
  if (pageRating.status !== "continue") {
    return pageRating.result;
  }
  if (primary.outcome?.reason === "source-no-rating") {
    return primary.result;
  }

  return resolveWikidataFallback(
    context,
    cacheKey,
    primary,
    signal ?? new AbortController().signal,
    onOutcome
  );
};

export { fetchImdbRating, resolveSeasonSeries };
export {
  fetchImdbSeasonEpisodes,
  fetchImdbSingleSeasonEpisodes,
} from "./query";
export type {
  FetchImdbResult,
  ImdbFallbackInfo,
  ImdbRatingContext,
  OnImdbOutcome,
};
