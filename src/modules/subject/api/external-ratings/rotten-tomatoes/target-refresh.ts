import type { RtRating } from "@/modules/subject/domain";
import type { ResolutionContext } from "@/modules/subject/resolve/types";

import { loadRating } from "./rating";
import {
  getSnapshotObject,
  isConfirmedRatingStatus,
  ratingFailure,
} from "./rating-outcome";
import type { OnRtResolution, RtResolution } from "./rating-outcome";
import { invalidateRequests, isCurrent } from "./request-revision";
import { readSnapshot, removeSnapshot } from "./snapshot";
import { cacheRtTarget, invalidateRtTarget, resolveRtTarget } from "./target";
import type { ResolvedRtTarget, TargetFailure } from "./target";

const handleTargetFailure = (
  context: ResolutionContext,
  priorObject: RtRating["object"],
  failure: TargetFailure,
  onResult?: OnRtResolution
): void => {
  if (
    failure === "error" ||
    failure === "request-error" ||
    failure === "parse-error"
  ) {
    const reason = failure === "parse-error" ? "parse-error" : "request-error";
    const diagnostic = {
      acceptedEvidence: [],
      cacheAgeMs: null,
      candidateTargets: [],
      missingEvidence: [],
      rejectedEvidence: [],
      unverifiedEvidence: [],
      errorCode: failure === "error" ? "rt-target-refresh" : failure,
      reason,
      stage: failure === "parse-error" ? "parse" : "mapping",
      target: priorObject.rtId,
    } satisfies NonNullable<RtResolution["diagnostic"]>;
    const prior = readSnapshot(context, priorObject);
    onResult?.(
      prior
        ? { diagnostic, rating: prior, status: "stale" }
        : ratingFailure("error", null, diagnostic)
    );
    return;
  }
  if (failure === "identity-unavailable") {
    const prior = readSnapshot(context, priorObject);
    onResult?.(
      prior
        ? {
            diagnostic: {
              acceptedEvidence: [],
              cacheAgeMs: null,
              candidateTargets: [],
              missingEvidence: [],
              rejectedEvidence: [],
              unverifiedEvidence: [],
              errorCode: "identity-unavailable",
              reason: "request-error",
              stage: "identity",
              target: priorObject.rtId,
            },
            rating: prior,
            status: "stale",
          }
        : ratingFailure("identity-unavailable", null, {
            acceptedEvidence: [],
            cacheAgeMs: null,
            candidateTargets: [],
            missingEvidence: [],
            rejectedEvidence: [],
            unverifiedEvidence: [],
            errorCode: "identity-unavailable",
            reason: "request-error",
            stage: "identity",
            target: priorObject.rtId,
          })
    );
    return;
  }
  invalidateRequests(context);
  invalidateRtTarget(context);
  removeSnapshot(priorObject);
  onResult?.(ratingFailure(failure));
};

const refreshChangedTarget = async (
  context: ResolutionContext,
  target: ResolvedRtTarget,
  priorObject: RtRating["object"],
  signal: AbortSignal,
  onResult?: OnRtResolution
): Promise<void> => {
  const revision = invalidateRequests(context);
  invalidateRtTarget(context);
  removeSnapshot(priorObject);
  onResult?.(ratingFailure("identity-conflict"));

  const object = getSnapshotObject(context, target.rtId);
  const prior = readSnapshot(context, object);
  let result: RtResolution;
  try {
    result = await loadRating(
      context,
      target,
      object,
      prior,
      signal,
      revision,
      onResult
    );
  } catch {
    result = ratingFailure(signal.aborted ? "aborted" : "error");
  }
  if (isCurrent(context, revision) && isConfirmedRatingStatus(result.status)) {
    cacheRtTarget(context, target);
  }
  if (!signal.aborted && isCurrent(context, revision)) {
    onResult?.(result);
  }
};

const refreshCachedTarget = async (
  context: ResolutionContext,
  priorTarget: ResolvedRtTarget,
  signal: AbortSignal,
  revision: number,
  onResult?: OnRtResolution
): Promise<void> => {
  let freshTarget: Awaited<ReturnType<typeof resolveRtTarget>>;
  try {
    freshTarget = await resolveRtTarget(context, signal, true);
  } catch {
    return;
  }
  if (signal.aborted || !isCurrent(context, revision)) {
    return;
  }

  const priorObject = getSnapshotObject(context, priorTarget.rtId);
  if ("failure" in freshTarget) {
    handleTargetFailure(context, priorObject, freshTarget.failure, onResult);
    return;
  }

  if (
    freshTarget.rtId === priorTarget.rtId &&
    freshTarget.seriesRtId === priorTarget.seriesRtId &&
    JSON.stringify(freshTarget.identityPersonIds) ===
      JSON.stringify(priorTarget.identityPersonIds) &&
    JSON.stringify(freshTarget.identityImdbIds) ===
      JSON.stringify(priorTarget.identityImdbIds) &&
    JSON.stringify(freshTarget.seasonImdbIds ?? []) ===
      JSON.stringify(priorTarget.seasonImdbIds ?? [])
  ) {
    if (isCurrent(context, revision)) {
      cacheRtTarget(context, freshTarget);
    }
    return;
  }

  await refreshChangedTarget(
    context,
    freshTarget,
    priorObject,
    signal,
    onResult
  );
};

export { refreshCachedTarget };
