import {
  createExternalRatingDiagnostic,
  createRatingDiagnostic,
} from "@/modules/subject/api/external-ratings/outcome";
import type {
  ExternalRatingOutcome,
  ExternalRatingReason,
  ExternalRatingStage,
} from "@/modules/subject/api/external-ratings/outcome";
import type {
  SerializdObject,
  SerializdRating,
} from "@/modules/subject/domain";
import type { ResolutionContext } from "@/modules/subject/resolve/types";
import { gmGetResponse } from "@/shared/utils/request";

import { createRatingSnapshotStore } from "../shared/snapshot-store";
import { resolveSeriesId } from "./mapping";
import { parseShow, readShowUrl } from "./page";
import { requestSeasonApiRating } from "./season-api";
import { isDisplayCount, requestRenderedSeasonRating } from "./season-frame";
import { readSeasonUrl, SERIALIZD_ORIGIN } from "./urls";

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
  fromCache = false
): SerializdOutcome => ({
  diagnostic: createExternalRatingDiagnostic({
    acceptedEvidence: [
      "exact-id",
      "canonical",
      "type",
      "aggregate-rating",
      ...(rating.object.kind === "season"
        ? (["season-link", "season-number"] as const)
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

const loadRating = async (
  object: SerializdObject,
  signal: AbortSignal,
  cached: SerializdRating | null
): Promise<SerializdOutcome> => {
  const { seriesId, season } = object;
  const target = `${SERIALIZD_ORIGIN}/show/${seriesId}`;
  const response = await gmGetResponse(target, undefined, {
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
      "mapping-missing",
      "mapping",
      target,
      "serializd-season-link-missing"
    );
  }
  if (!("url" in page)) {
    return failure("parse-error", "parse", target);
  }
  const sourceUrl = page.url;
  if (cached && cached.sourceUrl !== sourceUrl) {
    return failure("identity-conflict", "identity", sourceUrl);
  }
  const aggregate =
    page.status === "series"
      ? page.rating
      : ((await requestSeasonApiRating(sourceUrl, signal)) ??
        (await requestRenderedSeasonRating(sourceUrl, signal)));
  if (signal.aborted) {
    return failure("cancelled", "request");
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

const refreshRating = async (
  context: ResolutionContext,
  kind: SerializdObject["kind"],
  signal: AbortSignal,
  getParentContext: () => Promise<ResolutionContext | null>,
  cached: SerializdRating | null
): Promise<SerializdOutcome> => {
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
  return loadRating(
    { imdbId, kind, season, seriesId: mapping.id, subjectId },
    signal,
    cached
  );
};

const isFreshRating = (rating: SerializdRating): boolean =>
  !rating.stale &&
  (rating.object.kind === "series" ||
    rating.count !== null ||
    rating.displayCount !== null);

const fetchSerializdRating = async (
  context: ResolutionContext,
  signal: AbortSignal,
  getParentContext: () => Promise<ResolutionContext | null>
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
    diagnostic.reason === "source-no-rating" ||
    diagnostic.errorCode === "serializd-season-link-missing"
  ) {
    snapshots.removeSnapshotsForContext(context);
  } else if (
    cached &&
    (diagnostic.reason === "parse-error" ||
      diagnostic.reason === "request-error")
  ) {
    return verifiedRating(cached, true);
  }
  return result;
};

export { fetchSerializdRating };
