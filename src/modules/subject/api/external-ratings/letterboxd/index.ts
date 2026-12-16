import { createExternalRatingDiagnostic } from "@/modules/subject/api/external-ratings/outcome";
import type {
  ExternalRatingDiagnostic,
  ExternalRatingReason,
  ExternalRatingStage,
} from "@/modules/subject/api/external-ratings/outcome";
import type {
  LetterboxdObject,
  LetterboxdRating,
} from "@/modules/subject/domain";
import type { ResolutionContext } from "@/modules/subject/resolve/types";

import { TARGET_REVALIDATION_INTERVAL } from "../shared/verified-target-cache";
import { validateLetterboxdIdentity } from "./identity";
import {
  parseLetterboxdPage,
  requestLetterboxdByImdb,
  requestLetterboxdFilmPage,
} from "./page";
import type { LetterboxdPageResponse } from "./page";
import {
  cacheLetterboxdTarget,
  currentRevision,
  getCachedLetterboxdTarget,
  invalidateLetterboxdTarget,
  invalidateRequests,
  isCurrent,
  readSnapshot,
  readUniqueSnapshot,
  removeSnapshot,
  removeSnapshotsForContext,
  writeSnapshot,
} from "./snapshot";
import type { ResolvedLetterboxdTarget } from "./snapshot";
import { resolveLetterboxdWikidata } from "./wikidata";
import type {
  LetterboxdMappingEvidence,
  LetterboxdWikidataMapping,
} from "./wikidata";

type LetterboxdStatus =
  | "aborted"
  | "cached"
  | "error"
  | "identity-conflict"
  | "identity-unavailable"
  | "missing-mapping"
  | "no-rating"
  | "refreshed"
  | "stale";

type LetterboxdResolution = {
  diagnostic?: ExternalRatingDiagnostic;
  rating: LetterboxdRating | null;
  status: LetterboxdStatus;
};

type OnLetterboxdResolution = (result: LetterboxdResolution) => void;

const makeDiagnostic = (
  reason: ExternalRatingReason,
  stage: ExternalRatingStage,
  target: string | null,
  errorCode: string | null = null,
  options?: Partial<LetterboxdMappingEvidence> & { fetchedAt?: number | null }
): ExternalRatingDiagnostic =>
  createExternalRatingDiagnostic({
    ...(options?.acceptedEvidence
      ? { acceptedEvidence: options.acceptedEvidence }
      : {}),
    cacheAgeMs:
      options?.fetchedAt === undefined || options.fetchedAt === null
        ? null
        : Math.max(0, Date.now() - options.fetchedAt),
    ...(options?.candidateTargets
      ? { candidateTargets: options.candidateTargets }
      : {}),
    errorCode,
    ...(options?.missingEvidence
      ? { missingEvidence: options.missingEvidence }
      : {}),
    reason,
    ...(options?.rejectedEvidence
      ? { rejectedEvidence: options.rejectedEvidence }
      : {}),
    stage,
    target,
    ...(options?.unverifiedEvidence
      ? { unverifiedEvidence: options.unverifiedEvidence }
      : {}),
  });

const makeObject = (
  context: ResolutionContext,
  letterboxdId: string
): LetterboxdObject => ({
  kind: "movie",
  letterboxdId,
  subjectId: context.subjectId,
});

const failureResult = (
  status: LetterboxdStatus,
  diagnostic: ExternalRatingDiagnostic,
  rating: LetterboxdRating | null = null
): LetterboxdResolution => ({
  diagnostic,
  rating,
  status,
});

const isConfirmedTargetStatus = (status: LetterboxdStatus): boolean =>
  status === "cached" || status === "no-rating" || status === "refreshed";

const isSupportedContext = (context: ResolutionContext): boolean =>
  Boolean(context.subjectId) &&
  context.kind === "movie" &&
  !context.seasonConflict &&
  !context.unsupportedEpisode;

const canFallbackToImdbLookup = (
  context: ResolutionContext,
  mapping: Extract<LetterboxdWikidataMapping, { status: "unavailable" }>
): boolean =>
  Boolean(context.imdbId) &&
  context.kind === "movie" &&
  (mapping.reason === "missing" ||
    mapping.reason === "error" ||
    mapping.reason === "multiple-film-ids");

const confirmConflict = (
  context: ResolutionContext,
  targetId: string | null,
  object: LetterboxdObject | null,
  onResult?: OnLetterboxdResolution,
  evidence?: Partial<LetterboxdMappingEvidence>,
  errorCode = "letterboxd-conflict"
): LetterboxdResolution => {
  invalidateRequests(context);
  invalidateLetterboxdTarget(context);
  if (object) {
    removeSnapshot(object);
  } else {
    removeSnapshotsForContext(context.subjectId);
  }
  const result = failureResult(
    "identity-conflict",
    makeDiagnostic(
      "identity-conflict",
      "identity",
      targetId,
      errorCode,
      evidence
    )
  );
  onResult?.(result);
  return result;
};

const evaluatePageResponse = async (
  context: ResolutionContext,
  target: ResolvedLetterboxdTarget,
  pageResponse: LetterboxdPageResponse,
  prior: LetterboxdRating | null,
  signal: AbortSignal,
  revision: number,
  onResult?: OnLetterboxdResolution,
  evidence?: Partial<LetterboxdMappingEvidence>
): Promise<LetterboxdResolution> => {
  if (signal.aborted) {
    return failureResult(
      "aborted",
      makeDiagnostic("cancelled", "request", target.letterboxdId, "aborted")
    );
  }
  if (!isCurrent(context, revision)) {
    return failureResult(
      "identity-conflict",
      makeDiagnostic(
        "identity-conflict",
        "identity",
        target.letterboxdId,
        "stale-request"
      )
    );
  }

  const parsed = parseLetterboxdPage(pageResponse.html, pageResponse.url);
  if (parsed.status === "invalid-page") {
    const diagnostic = makeDiagnostic(
      "parse-error",
      "parse",
      target.letterboxdId,
      parsed.reason,
      evidence
    );
    return prior
      ? { diagnostic, rating: prior, status: "stale" }
      : failureResult("error", diagnostic);
  }

  const identity = await validateLetterboxdIdentity(
    context,
    target,
    parsed.page,
    signal
  );
  if (signal.aborted || identity.status === "aborted") {
    return failureResult(
      "aborted",
      makeDiagnostic("cancelled", "request", target.letterboxdId, "aborted")
    );
  }
  if (!isCurrent(context, revision)) {
    return failureResult(
      "identity-conflict",
      makeDiagnostic(
        "identity-conflict",
        "identity",
        target.letterboxdId,
        "stale-request"
      )
    );
  }

  const object = makeObject(context, target.letterboxdId);
  if (identity.status === "identity-conflict") {
    return confirmConflict(
      context,
      target.letterboxdId,
      prior?.object ?? object,
      onResult,
      evidence,
      "letterboxd-identity-conflict"
    );
  }
  if (identity.status === "identity-unavailable") {
    const diagnostic = makeDiagnostic(
      "request-error",
      "identity",
      target.letterboxdId,
      "identity-unavailable",
      evidence
    );
    const result: LetterboxdResolution = prior
      ? { diagnostic, rating: prior, status: "stale" }
      : failureResult("identity-unavailable", diagnostic);
    onResult?.(result);
    return result;
  }

  if (parsed.page.rating.status === "invalid") {
    const diagnostic = makeDiagnostic(
      "parse-error",
      "parse",
      parsed.page.canonicalSlug,
      parsed.page.rating.reason,
      evidence
    );
    return prior
      ? { diagnostic, rating: prior, status: "stale" }
      : failureResult("error", diagnostic);
  }
  if (parsed.page.rating.status === "no-rating") {
    removeSnapshot(object);
    return failureResult(
      "no-rating",
      makeDiagnostic(
        "source-no-rating",
        "parse",
        parsed.page.canonicalSlug,
        null,
        evidence
      )
    );
  }
  if (!isCurrent(context, revision)) {
    return failureResult(
      "identity-conflict",
      makeDiagnostic(
        "identity-conflict",
        "identity",
        parsed.page.canonicalSlug,
        "stale-request"
      )
    );
  }

  const fetchedAt = Date.now();
  const rating: LetterboxdRating = {
    count: parsed.page.rating.count,
    fetchedAt,
    object: makeObject(context, target.letterboxdId),
    score: parsed.page.rating.score,
    sourceUrl: parsed.page.sourceUrl,
    stale: false,
  };
  writeSnapshot(context, rating);
  return {
    diagnostic: makeDiagnostic(
      "rating",
      "rating",
      parsed.page.canonicalSlug,
      null,
      { ...evidence, fetchedAt }
    ),
    rating,
    status: "refreshed",
  };
};

const loadTargetRating = async (
  context: ResolutionContext,
  target: ResolvedLetterboxdTarget,
  prior: LetterboxdRating | null,
  signal: AbortSignal,
  revision: number,
  onResult?: OnLetterboxdResolution,
  evidence?: Partial<LetterboxdMappingEvidence>
): Promise<LetterboxdResolution> => {
  if (signal.aborted) {
    return failureResult(
      "aborted",
      makeDiagnostic("cancelled", "request", target.letterboxdId, "aborted")
    );
  }
  if (!isCurrent(context, revision)) {
    return failureResult(
      "identity-conflict",
      makeDiagnostic(
        "identity-conflict",
        "identity",
        target.letterboxdId,
        "stale-request"
      )
    );
  }
  if (prior && !prior.stale) {
    const result: LetterboxdResolution = {
      diagnostic: makeDiagnostic("rating", "cache", target.letterboxdId, null, {
        ...evidence,
        fetchedAt: prior.fetchedAt,
      }),
      rating: prior,
      status: "cached",
    };
    onResult?.(result);
    return result;
  }
  if (prior) {
    onResult?.({
      diagnostic: makeDiagnostic("rating", "cache", target.letterboxdId, null, {
        ...evidence,
        fetchedAt: prior.fetchedAt,
      }),
      rating: prior,
      status: "stale",
    });
  }
  const pageResponse = await requestLetterboxdFilmPage(
    target.letterboxdId,
    signal
  );
  return evaluatePageResponse(
    context,
    target,
    pageResponse,
    prior,
    signal,
    revision,
    onResult,
    evidence
  );
};

const isSameTarget = (
  left: ResolvedLetterboxdTarget,
  right: ResolvedLetterboxdTarget
): boolean =>
  left.letterboxdId === right.letterboxdId &&
  JSON.stringify(left.identityImdbIds) ===
    JSON.stringify(right.identityImdbIds) &&
  JSON.stringify(left.identityPersonIds) ===
    JSON.stringify(right.identityPersonIds);

const handleUnavailableRevalidation = (
  context: ResolutionContext,
  priorTarget: ResolvedLetterboxdTarget,
  priorObject: LetterboxdObject,
  freshMapping: Extract<LetterboxdWikidataMapping, { status: "unavailable" }>,
  onResult?: OnLetterboxdResolution
): void => {
  const conflictReasons = new Set([
    "ambiguous",
    "conflict",
    "deprecated",
    "type-conflict",
  ]);
  if (conflictReasons.has(freshMapping.reason)) {
    confirmConflict(
      context,
      priorTarget.letterboxdId,
      priorObject,
      onResult,
      freshMapping
    );
    return;
  }
  if (
    freshMapping.reason === "missing" &&
    priorTarget.source === "wikidata" &&
    !canFallbackToImdbLookup(context, freshMapping)
  ) {
    invalidateRequests(context);
    invalidateLetterboxdTarget(context);
    removeSnapshot(priorObject);
    onResult?.(
      failureResult(
        "missing-mapping",
        makeDiagnostic(
          "mapping-missing",
          "mapping",
          priorTarget.letterboxdId,
          "mapping-removed",
          freshMapping
        )
      )
    );
  }
};

const refreshChangedTarget = async (
  context: ResolutionContext,
  priorTarget: ResolvedLetterboxdTarget,
  priorObject: LetterboxdObject,
  nextTarget: ResolvedLetterboxdTarget,
  freshMapping: Partial<LetterboxdMappingEvidence>,
  signal: AbortSignal,
  onResult?: OnLetterboxdResolution
): Promise<void> => {
  const nextRevision = invalidateRequests(context);
  invalidateLetterboxdTarget(context);
  removeSnapshot(priorObject);
  onResult?.(
    failureResult(
      "identity-conflict",
      makeDiagnostic(
        "identity-conflict",
        "identity",
        priorTarget.letterboxdId,
        "target-changed",
        freshMapping
      )
    )
  );
  const nextPrior = readSnapshot(
    context,
    makeObject(context, nextTarget.letterboxdId)
  );
  try {
    const refreshed = await loadTargetRating(
      context,
      nextTarget,
      nextPrior,
      signal,
      nextRevision,
      onResult,
      freshMapping
    );
    if (
      isCurrent(context, nextRevision) &&
      isConfirmedTargetStatus(refreshed.status)
    ) {
      cacheLetterboxdTarget(context, nextTarget);
    }
    if (!signal.aborted && isCurrent(context, nextRevision)) {
      onResult?.(refreshed);
    }
  } catch {
    if (!signal.aborted && isCurrent(context, nextRevision)) {
      onResult?.(
        failureResult(
          "error",
          makeDiagnostic(
            "request-error",
            "request",
            nextTarget.letterboxdId,
            "letterboxd-refresh"
          )
        )
      );
    }
  }
};

const revalidateCachedTarget = async (
  context: ResolutionContext,
  priorTarget: ResolvedLetterboxdTarget,
  signal: AbortSignal,
  revision: number,
  onResult?: OnLetterboxdResolution
): Promise<void> => {
  let freshMapping: LetterboxdWikidataMapping;
  try {
    freshMapping = await resolveLetterboxdWikidata(context, signal);
  } catch {
    return;
  }
  if (signal.aborted || !isCurrent(context, revision)) {
    return;
  }
  const priorObject = makeObject(context, priorTarget.letterboxdId);
  if (freshMapping.status === "unavailable") {
    if (
      freshMapping.reason === "multiple-film-ids" &&
      priorTarget.source === "wikidata"
    ) {
      const next = invalidateRequests(context);
      invalidateLetterboxdTarget(context);
      removeSnapshot(priorObject);
      const result = await resolveViaImdbFallback(
        context,
        signal,
        next,
        freshMapping
      ).catch(() =>
        failureResult(
          "error",
          makeDiagnostic("request-error", "request", null, "letterboxd-fetch")
        )
      );
      if (!signal.aborted && isCurrent(context, next)) {
        onResult?.(result);
      }
      return;
    }
    handleUnavailableRevalidation(
      context,
      priorTarget,
      priorObject,
      freshMapping,
      onResult
    );
    return;
  }
  const nextTarget: ResolvedLetterboxdTarget = {
    identityImdbIds: freshMapping.identityImdbIds,
    identityPersonIds: freshMapping.identityPersonIds,
    letterboxdId: freshMapping.letterboxdId,
    source: "wikidata",
  };
  if (isSameTarget(nextTarget, priorTarget)) {
    if (isCurrent(context, revision)) {
      cacheLetterboxdTarget(context, nextTarget);
    }
    return;
  }
  await refreshChangedTarget(
    context,
    priorTarget,
    priorObject,
    nextTarget,
    freshMapping,
    signal,
    onResult
  );
};

const fallbackFromError = (
  context: ResolutionContext,
  targetId: string | null,
  prior: LetterboxdRating | null,
  error: unknown,
  signal: AbortSignal,
  revision: number,
  onResult?: OnLetterboxdResolution
): LetterboxdResolution => {
  if (signal.aborted) {
    return failureResult(
      "aborted",
      makeDiagnostic("cancelled", "request", targetId, "aborted")
    );
  }
  if (!isCurrent(context, revision)) {
    return failureResult(
      "identity-conflict",
      makeDiagnostic("identity-conflict", "identity", targetId, "stale-request")
    );
  }
  let reason: ExternalRatingReason;
  if (error instanceof DOMException && error.name === "AbortError") {
    reason = "cancelled";
  } else if (error instanceof SyntaxError) {
    reason = "parse-error";
  } else {
    reason = "request-error";
  }
  const diagnostic = makeDiagnostic(
    reason,
    reason === "parse-error" ? "parse" : "request",
    targetId,
    reason === "cancelled" ? "aborted" : "letterboxd-fetch"
  );
  const snapshot = prior ?? readUniqueSnapshot(context);
  if (snapshot) {
    const result: LetterboxdResolution = {
      diagnostic,
      rating: snapshot,
      status: "stale",
    };
    onResult?.(result);
    return result;
  }
  return failureResult(
    reason === "cancelled" ? "aborted" : "error",
    diagnostic
  );
};

const resolveViaImdbFallback = async (
  context: ResolutionContext,
  signal: AbortSignal,
  revision: number,
  wikidataEvidence: Partial<LetterboxdMappingEvidence>,
  onResult?: OnLetterboxdResolution
): Promise<LetterboxdResolution> => {
  const { imdbId } = context;
  if (!imdbId) {
    return failureResult(
      "missing-mapping",
      makeDiagnostic(
        "mapping-missing",
        "mapping",
        null,
        "missing",
        wikidataEvidence
      )
    );
  }
  const lookup = await requestLetterboxdByImdb(imdbId, signal);
  if (signal.aborted) {
    return failureResult(
      "aborted",
      makeDiagnostic("cancelled", "request", null, "aborted")
    );
  }
  if (!isCurrent(context, revision)) {
    return failureResult(
      "identity-conflict",
      makeDiagnostic("identity-conflict", "identity", null, "stale-request")
    );
  }
  if (lookup.status === "not-found") {
    return failureResult(
      "missing-mapping",
      makeDiagnostic(
        "mapping-missing",
        "mapping",
        null,
        "letterboxd-imdb-not-found",
        wikidataEvidence
      )
    );
  }
  const target: ResolvedLetterboxdTarget = {
    identityImdbIds: [imdbId.toLowerCase()],
    identityPersonIds: [],
    letterboxdId: lookup.slug,
    source: "imdb-redirect",
  };
  const prior = readSnapshot(context, makeObject(context, target.letterboxdId));
  const result = await evaluatePageResponse(
    context,
    target,
    lookup,
    prior,
    signal,
    revision,
    onResult,
    wikidataEvidence
  );
  if (isCurrent(context, revision) && isConfirmedTargetStatus(result.status)) {
    cacheLetterboxdTarget(context, target);
  }
  return result;
};

const handleUnavailableWikidata = (
  context: ResolutionContext,
  mapping: Extract<LetterboxdWikidataMapping, { status: "unavailable" }>,
  signal: AbortSignal,
  revision: number,
  onResult?: OnLetterboxdResolution
): Promise<LetterboxdResolution> => {
  if (mapping.reason === "conflict" || mapping.reason === "type-conflict") {
    return Promise.resolve(
      confirmConflict(
        context,
        null,
        null,
        onResult,
        mapping,
        mapping.reason === "type-conflict"
          ? "letterboxd-type-conflict"
          : "letterboxd-mapping-conflict"
      )
    );
  }
  if (mapping.reason === "ambiguous" || mapping.reason === "deprecated") {
    invalidateLetterboxdTarget(context);
    removeSnapshotsForContext(context.subjectId);
    return Promise.resolve(
      failureResult(
        "missing-mapping",
        makeDiagnostic(
          "mapping-missing",
          "mapping",
          null,
          mapping.reason,
          mapping
        )
      )
    );
  }
  if (canFallbackToImdbLookup(context, mapping)) {
    return resolveViaImdbFallback(context, signal, revision, mapping, onResult);
  }
  if (mapping.reason === "error") {
    const prior = readUniqueSnapshot(context);
    const diagnostic = makeDiagnostic(
      mapping.failure ?? "request-error",
      mapping.failure === "parse-error" ? "parse" : "mapping",
      null,
      mapping.failure ?? "wikidata-error",
      mapping
    );
    if (prior) {
      const result: LetterboxdResolution = {
        diagnostic,
        rating: prior,
        status: "stale",
      };
      onResult?.(result);
      return Promise.resolve(result);
    }
    return Promise.resolve(failureResult("error", diagnostic));
  }
  return Promise.resolve(
    failureResult(
      "missing-mapping",
      makeDiagnostic(
        "mapping-missing",
        "mapping",
        null,
        mapping.reason,
        mapping
      )
    )
  );
};

const fetchLetterboxdRating = async (
  context: ResolutionContext,
  signal: AbortSignal,
  onResult?: OnLetterboxdResolution
): Promise<LetterboxdResolution> => {
  if (!isSupportedContext(context)) {
    const reason = context.seasonConflict
      ? "identity-conflict"
      : "mapping-missing";
    const status = context.seasonConflict
      ? "identity-conflict"
      : "missing-mapping";
    let errorCode = "unsupported-context";
    if (context.seasonConflict) {
      errorCode = "season-conflict";
    } else if (context.kind !== "movie") {
      errorCode = "non-movie";
    }
    return failureResult(
      status,
      makeDiagnostic(
        reason,
        context.seasonConflict ? "identity" : "mapping",
        null,
        errorCode
      )
    );
  }

  const revision = currentRevision(context);
  let targetId: string | null = null;
  let prior: LetterboxdRating | null = null;

  try {
    const cachedTarget = getCachedLetterboxdTarget(context);
    if (cachedTarget?.status === "resolved") {
      targetId = cachedTarget.target.letterboxdId;
      prior = readSnapshot(context, makeObject(context, targetId));
      if (
        Date.now() - cachedTarget.verifiedAt >=
        TARGET_REVALIDATION_INTERVAL
      ) {
        void revalidateCachedTarget(
          context,
          cachedTarget.target,
          signal,
          revision,
          onResult
        );
      }
      const result = await loadTargetRating(
        context,
        cachedTarget.target,
        prior,
        signal,
        revision,
        onResult
      );
      return isCurrent(context, revision)
        ? result
        : failureResult(
            "identity-conflict",
            makeDiagnostic(
              "identity-conflict",
              "identity",
              targetId,
              "stale-request"
            )
          );
    }

    const mapping = await resolveLetterboxdWikidata(context, signal);
    if (signal.aborted) {
      return failureResult(
        "aborted",
        makeDiagnostic("cancelled", "mapping", null, "aborted")
      );
    }
    if (!isCurrent(context, revision)) {
      return failureResult(
        "identity-conflict",
        makeDiagnostic("identity-conflict", "identity", null, "stale-request")
      );
    }
    if (mapping.status === "unavailable") {
      return await handleUnavailableWikidata(
        context,
        mapping,
        signal,
        revision,
        onResult
      );
    }

    const target: ResolvedLetterboxdTarget = {
      identityImdbIds: mapping.identityImdbIds,
      identityPersonIds: mapping.identityPersonIds,
      letterboxdId: mapping.letterboxdId,
      source: "wikidata",
    };
    targetId = target.letterboxdId;
    prior = readSnapshot(context, makeObject(context, targetId));
    const result = await loadTargetRating(
      context,
      target,
      prior,
      signal,
      revision,
      onResult,
      mapping
    );
    if (
      isCurrent(context, revision) &&
      isConfirmedTargetStatus(result.status)
    ) {
      cacheLetterboxdTarget(context, target);
    }
    return isCurrent(context, revision)
      ? result
      : failureResult(
          "identity-conflict",
          makeDiagnostic(
            "identity-conflict",
            "identity",
            targetId,
            "stale-request"
          )
        );
  } catch (error) {
    return fallbackFromError(
      context,
      targetId,
      prior,
      error,
      signal,
      revision,
      onResult
    );
  }
};

export {
  fetchLetterboxdRating,
  type LetterboxdResolution,
  type LetterboxdStatus,
  type OnLetterboxdResolution,
};
