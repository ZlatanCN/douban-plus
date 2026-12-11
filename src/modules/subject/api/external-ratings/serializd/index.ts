import {
  createExternalRatingDiagnostic,
  createRatingDiagnostic,
} from "@/modules/subject/api/external-ratings/outcome";
import type {
  ExternalRatingOutcome,
  ExternalRatingReason,
  ExternalRatingStage,
} from "@/modules/subject/api/external-ratings/outcome";
import { requestRatingResponse } from "@/modules/subject/api/external-ratings/shared/request-rating-response";
import type {
  SerializdObject,
  SerializdRating,
} from "@/modules/subject/domain";
import type { ResolutionContext } from "@/modules/subject/resolve/types";

import { createRatingSnapshotStore } from "../shared/snapshot-store";
import {
  requestApiSeasonUrl,
  requestSeasonApiRating,
  requestSeriesApiRating,
} from "./api";
import { resolveSeriesId } from "./mapping";
import { parseShow, readShowUrl } from "./page";
import { requestVerifiedSeasonEpisodes } from "./season-episodes";
import type { SerializdSeasonEpisode } from "./season-episodes";
import { isDisplayCount, requestRenderedSeasonRating } from "./season-frame";
import { readSeasonUrl, sameSeason, SERIALIZD_ORIGIN } from "./urls";

type SerializdOutcome = ExternalRatingOutcome<SerializdRating>;

const matchesSource = (
  object: SerializdObject,
  sourceUrl: unknown
): boolean => {
  if (object.kind === "season") {
    const url = readSeasonUrl(sourceUrl);
    return url?.seriesId === object.seriesId && url.season === object.season;
  }
  return (
    object.kind === "series" &&
    object.season === null &&
    readShowUrl(sourceUrl)?.id === object.seriesId
  );
};

const isRating = (value: unknown): value is SerializdRating => {
  if (!value || typeof value !== "object") {
    return false;
  }
  const { count, displayCount, fetchedAt, object, score, sourceUrl } =
    value as Partial<SerializdRating>;
  if (
    !object ||
    typeof object.subjectId !== "string" ||
    !object.subjectId ||
    (object.imdbId !== null && typeof object.imdbId !== "string") ||
    typeof object.seriesId !== "string" ||
    typeof fetchedAt !== "number" ||
    !Number.isFinite(fetchedAt) ||
    typeof score !== "number" ||
    !(score >= 0 && score <= 5) ||
    (displayCount !== null && !isDisplayCount(displayCount)) ||
    (count !== null &&
      (typeof count !== "number" || !Number.isSafeInteger(count) || count <= 0))
  ) {
    return false;
  }
  return matchesSource(object, sourceUrl);
};

const snapshots = createRatingSnapshotStore<
  SerializdObject,
  SerializdRating,
  ResolutionContext
>({
  identityKey: ({ imdbId, kind, season, seriesId, subjectId }) =>
    JSON.stringify([subjectId, imdbId, kind, season, seriesId]),
  isRating,
  matchesContext: ({ object }, { imdbId, kind, season, subjectId }) =>
    object.imdbId === imdbId &&
    object.kind === kind &&
    object.season === season &&
    object.subjectId === subjectId,
  storageKey: "dp:serializd-rating-snapshots:v2",
});

const verifiedRating = (
  rating: SerializdRating,
  fromCache = false,
  fromApi = false
): SerializdOutcome => ({
  diagnostic: createExternalRatingDiagnostic({
    acceptedEvidence: [
      "exact-id",
      ...(fromApi ? [] : (["canonical"] as const)),
      "type",
      "aggregate-rating",
      ...(rating.object.kind === "season" ? (["season-number"] as const) : []),
      ...(rating.object.kind === "season" && !fromApi
        ? (["season-link"] as const)
        : []),
    ],
    cacheAgeMs: Math.max(0, Date.now() - rating.fetchedAt),
    errorCode: null,
    reason: "rating",
    stage: fromCache ? "cache" : "rating",
    target: rating.sourceUrl,
  }),
  rating,
});

const failure = (
  reason: ExternalRatingReason,
  stage: ExternalRatingStage,
  target: string | null = null,
  errorCode: string | null = null
): SerializdOutcome => ({
  diagnostic: createRatingDiagnostic(reason, stage, target, { errorCode }),
  rating: null,
});

const loadVerifiedPage = async (
  object: SerializdObject,
  signal: AbortSignal,
  cached: SerializdRating | null
) => {
  const { seriesId, season } = object;
  const target = `${SERIALIZD_ORIGIN}/show/${seriesId}`;
  const response = await requestRatingResponse(target, undefined, {
    signal,
    timeoutMs: 8000,
  });
  if (signal.aborted) {
    return failure("cancelled", "request");
  }
  const page = parseShow(
    response.responseText,
    response.finalUrl || target,
    seriesId,
    season
  );
  if (page.status === "conflict") {
    return failure("identity-conflict", "identity", target);
  }
  if (page.status === "season-missing") {
    return failure(
      "parse-error",
      "parse",
      target,
      "serializd-season-link-missing"
    );
  }
  if (!("url" in page)) {
    return failure("parse-error", "parse", target);
  }
  if (
    cached &&
    cached.sourceUrl !== page.url &&
    !(page.status === "season" && sameSeason(cached.sourceUrl, page.url)) &&
    !(
      page.status === "series" &&
      (cached.sourceUrl === target || page.rating === "invalid")
    )
  ) {
    return failure("identity-conflict", "identity", page.url);
  }
  return { object, page };
};

const refreshApiRating = async (
  object: SerializdObject,
  signal: AbortSignal,
  cached: SerializdRating | null
) => {
  const { kind, season, seriesId } = object;
  const sourceUrl =
    season === null
      ? (cached?.sourceUrl ?? `${SERIALIZD_ORIGIN}/show/${seriesId}`)
      : await requestApiSeasonUrl(seriesId, season, signal);
  if (
    !sourceUrl ||
    signal.aborted ||
    (kind === "season" && cached && !sameSeason(cached.sourceUrl, sourceUrl))
  ) {
    return null;
  }
  const aggregate =
    kind === "series"
      ? await requestSeriesApiRating(seriesId, signal)
      : await requestSeasonApiRating(sourceUrl, signal);
  const rating =
    aggregate && !signal.aborted
      ? verifiedRating(
          {
            ...aggregate,
            fetchedAt: Date.now(),
            object,
            sourceUrl,
            stale: false,
          },
          false,
          true
        )
      : null;
  return { rating, sourceUrl };
};

const refreshRating = async (
  context: ResolutionContext,
  kind: SerializdObject["kind"],
  signal: AbortSignal,
  getParentContext: () => Promise<ResolutionContext | null>,
  cached: SerializdRating | null
): Promise<SerializdOutcome> => {
  const resolved = await getContextObject(
    context,
    kind,
    signal,
    getParentContext,
    cached
  );
  if ("diagnostic" in resolved) {
    return resolved;
  }
  const api = await refreshApiRating(resolved, signal, cached);
  if (api?.rating) {
    return api.rating;
  }
  if (signal.aborted) {
    return failure("cancelled", "request");
  }
  const result = await resolveVerifiedPage(
    context,
    kind,
    signal,
    getParentContext,
    cached
  );
  if ("diagnostic" in result) {
    return result;
  }
  const { object, page } = result;
  const sourceUrl = page.url;
  const aggregate =
    page.status === "series"
      ? page.rating
      : ((sameSeason(api?.sourceUrl, sourceUrl)
          ? null
          : await requestSeasonApiRating(sourceUrl, signal)) ??
        (await requestRenderedSeasonRating(sourceUrl, signal)));
  if (signal.aborted) {
    return failure("cancelled", "request");
  }
  if (aggregate === "invalid") {
    return failure(
      "parse-error",
      "parse",
      `${SERIALIZD_ORIGIN}/show/${object.seriesId}`
    );
  }
  if (!aggregate) {
    return failure("source-no-rating", "rating", sourceUrl);
  }
  if ("score" in aggregate) {
    return verifiedRating({
      count: aggregate.count,
      displayCount: aggregate.displayCount,
      fetchedAt: Date.now(),
      object,
      score: aggregate.score,
      sourceUrl,
      stale: false,
    });
  }
  return aggregate.status === "conflict"
    ? failure("identity-conflict", "identity", sourceUrl)
    : failure("request-error", "request", sourceUrl);
};

const resolveContextObject = async (
  context: ResolutionContext,
  kind: SerializdObject["kind"],
  signal: AbortSignal,
  getParentContext: () => Promise<ResolutionContext | null>,
  cached: SerializdRating | null
) => {
  let mapping = await resolveSeriesId(context, signal);
  if (!signal.aborted && kind === "season" && mapping.status === "missing") {
    const parent = await getParentContext();
    if (!signal.aborted && parent) {
      mapping = await resolveSeriesId(parent, signal);
    }
  }
  if (signal.aborted) {
    return failure("cancelled", "request");
  }
  if (mapping.status === "conflict") {
    return failure("identity-conflict", "mapping");
  }
  if (mapping.status !== "matched") {
    return failure("mapping-missing", "mapping");
  }
  if (cached && cached.object.seriesId !== mapping.id) {
    return failure("identity-conflict", "identity");
  }
  const { imdbId, season, subjectId } = context;
  return { imdbId, kind, season, seriesId: mapping.id, subjectId };
};

const contextObjects = new WeakMap<
  AbortSignal,
  WeakMap<ResolutionContext, ReturnType<typeof resolveContextObject>>
>();

const getContextObject = (
  context: ResolutionContext,
  kind: SerializdObject["kind"],
  signal: AbortSignal,
  getParentContext: () => Promise<ResolutionContext | null>,
  cached: SerializdRating | null
) => {
  let objects = contextObjects.get(signal);
  if (!objects) {
    objects = new WeakMap();
    contextObjects.set(signal, objects);
  }
  const existing = objects.get(context);
  if (existing) {
    return existing;
  }
  const pending = resolveContextObject(
    context,
    kind,
    signal,
    getParentContext,
    cached
  );
  objects.set(context, pending);
  return pending;
};

const loadContextPage = async (
  context: ResolutionContext,
  kind: SerializdObject["kind"],
  signal: AbortSignal,
  getParentContext: () => Promise<ResolutionContext | null>,
  cached: SerializdRating | null
) => {
  const object = await getContextObject(
    context,
    kind,
    signal,
    getParentContext,
    cached
  );
  return "diagnostic" in object
    ? object
    : loadVerifiedPage(object, signal, cached);
};

const contextPages = new WeakMap<
  AbortSignal,
  WeakMap<ResolutionContext, ReturnType<typeof loadContextPage>>
>();

const resolveVerifiedPage = (
  context: ResolutionContext,
  kind: SerializdObject["kind"],
  signal: AbortSignal,
  getParentContext: () => Promise<ResolutionContext | null>,
  cached: SerializdRating | null
) => {
  let pages = contextPages.get(signal);
  if (!pages) {
    pages = new WeakMap();
    contextPages.set(signal, pages);
  }
  const existing = pages.get(context);
  if (existing) {
    return existing;
  }
  const request = loadContextPage(
    context,
    kind,
    signal,
    getParentContext,
    cached
  );
  pages.set(context, request);
  return request;
};

const isFreshRating = (rating: SerializdRating): boolean =>
  !rating.stale &&
  (rating.object.kind === "series" ||
    rating.count !== null ||
    rating.displayCount !== null);

const fetchSerializdRating = async (
  context: ResolutionContext,
  signal: AbortSignal,
  getParentContext: () => Promise<ResolutionContext | null>,
  onCached?: (outcome: SerializdOutcome) => void
): Promise<SerializdOutcome> => {
  const { kind, season, subjectId } = context;
  if (signal.aborted) {
    return failure("cancelled", "request");
  }
  if (context.seasonConflict) {
    return failure(
      "identity-conflict",
      "identity",
      null,
      "serializd-season-conflict"
    );
  }
  if (
    (kind !== "series" && kind !== "season") ||
    context.unsupportedEpisode ||
    !subjectId ||
    (kind === "season" && season === null)
  ) {
    return failure(
      "mapping-missing",
      "mapping",
      null,
      "serializd-unsupported-subject"
    );
  }
  const cached = snapshots.readUniqueSnapshot(context);
  if (cached && isFreshRating(cached)) {
    return verifiedRating(cached, true);
  }
  if (cached) {
    onCached?.(verifiedRating(cached, true));
  }
  const result = await refreshRating(
    context,
    kind,
    signal,
    getParentContext,
    cached
  ).catch(() => failure("request-error", "request"));
  if (signal.aborted) {
    return failure("cancelled", "request");
  }
  const { diagnostic, rating } = result;
  if (rating) {
    snapshots.writeSnapshot(rating);
  } else if (
    diagnostic.reason === "identity-conflict" ||
    diagnostic.reason === "source-no-rating"
  ) {
    snapshots.removeSnapshotsForContext(context);
  } else if (
    cached &&
    (diagnostic.reason === "parse-error" ||
      diagnostic.reason === "request-error")
  ) {
    return {
      diagnostic: {
        ...diagnostic,
        cacheAgeMs: Math.max(0, Date.now() - cached.fetchedAt),
      },
      rating: cached,
    };
  }
  return result;
};

const fetchSerializdSeasonEpisodes = (
  context: ResolutionContext,
  signal: AbortSignal,
  getParentContext: () => Promise<ResolutionContext | null>
): Promise<SerializdSeasonEpisode[]> => {
  const { kind, season } = context;
  if (
    signal.aborted ||
    context.seasonConflict ||
    context.unsupportedEpisode ||
    !context.subjectId ||
    (kind !== "season" && kind !== "series") ||
    (kind === "series"
      ? season !== null
      : season === null || !Number.isSafeInteger(season) || season < 1)
  ) {
    return Promise.resolve([]);
  }
  return loadSerializdSeasonEpisodes(
    context,
    kind,
    signal,
    getParentContext
  ).catch(() => []);
};

const loadSerializdSeasonEpisodes = async (
  context: ResolutionContext,
  kind: SerializdObject["kind"],
  signal: AbortSignal,
  getParentContext: () => Promise<ResolutionContext | null>
): Promise<SerializdSeasonEpisode[]> => {
  const cached = snapshots.readUniqueSnapshot(context);
  if (kind === "season" && cached && !cached.stale) {
    return requestVerifiedSeasonEpisodes(cached.sourceUrl, signal);
  }
  const object = await getContextObject(
    context,
    kind,
    signal,
    getParentContext,
    cached
  );
  if ("diagnostic" in object || signal.aborted) {
    return [];
  }
  const apiUrl = await requestApiSeasonUrl(
    object.seriesId,
    object.season,
    signal
  );
  if (
    apiUrl &&
    (kind === "series" || !cached || sameSeason(cached.sourceUrl, apiUrl))
  ) {
    const episodes = await requestVerifiedSeasonEpisodes(apiUrl, signal).catch(
      () => []
    );
    if (episodes.length > 0 || signal.aborted) {
      return episodes;
    }
  }
  const verified = await resolveVerifiedPage(
    context,
    kind,
    signal,
    getParentContext,
    cached
  );
  if (!("page" in verified) || signal.aborted) {
    return [];
  }
  const { page } = verified;
  const seasonUrl = page.status === "season" ? page.url : page.seasonUrl;
  return seasonUrl && !sameSeason(apiUrl, seasonUrl)
    ? requestVerifiedSeasonEpisodes(seasonUrl, signal)
    : [];
};

export { fetchSerializdRating, fetchSerializdSeasonEpisodes };
