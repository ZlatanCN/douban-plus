import type { McRating, McScore } from "@/modules/subject/domain";
import type { ResolutionContext } from "@/modules/subject/resolve/types";

import { makeDiagnostic } from "./diagnostics";
import type { OnMcOutcome } from "./diagnostics";
import type { readMcPage } from "./page";
import { handlePageMismatch, loadPageForTarget } from "./page-validation";
import { requestMcApiRating } from "./rating-api";
import {
  generationOf,
  removeRatingSnapshot,
  targetObject,
} from "./rating-state";
import { readSnapshot, writeSnapshot } from "./snapshot";
import type { MetacriticTarget } from "./wikidata/claims";
import { cacheMetacriticTarget } from "./wikidata/resolve";

const saveRating = (
  context: ResolutionContext,
  target: MetacriticTarget,
  object: McRating["object"],
  score: McScore,
  generation: number,
  onOutcome?: OnMcOutcome
): McRating | null => {
  if (generationOf(context) !== generation) {
    return readSnapshot(object);
  }
  const rating: McRating = {
    ...score,
    fetchedAt: Date.now(),
    object,
    stale: false,
  };
  writeSnapshot(rating);
  onOutcome?.(
    makeDiagnostic("rating", "rating", target.metacriticId, rating.fetchedAt)
  );
  return rating;
};

const finishParsedPage = (
  context: ResolutionContext,
  target: MetacriticTarget,
  object: McRating["object"],
  prior: McRating | null,
  page: Extract<ReturnType<typeof readMcPage>, { matchesTarget: true }>,
  generation: number,
  onOutcome?: OnMcOutcome
): McRating | null => {
  if (page.ratingStatus === "partial-error") {
    if (generationOf(context) !== generation) {
      return readSnapshot(object);
    }
    const rating: McRating = {
      ...page.rating,
      fetchedAt: Date.now(),
      object,
      stale: false,
    };
    onOutcome?.(
      makeDiagnostic(
        "parse-error",
        "parse",
        target.metacriticId,
        null,
        page.ratingError ?? "partial-rating-parse"
      )
    );
    return rating;
  }
  if (page.ratingStatus === "invalid-page") {
    onOutcome?.(
      makeDiagnostic(
        "parse-error",
        "parse",
        target.metacriticId,
        null,
        page.ratingError ?? "invalid-rating"
      )
    );
    return prior;
  }
  if (page.ratingStatus === "no-rating") {
    removeRatingSnapshot(context, object);
    onOutcome?.(
      makeDiagnostic("source-no-rating", "parse", target.metacriticId)
    );
    return null;
  }
  return saveRating(
    context,
    target,
    object,
    page.rating,
    generation,
    onOutcome
  );
};

const fetchRatingForTarget = async (
  context: ResolutionContext,
  target: MetacriticTarget,
  signal: AbortSignal,
  onOutcome?: OnMcOutcome,
  requireIndependentIdentity = false
): Promise<McRating | null> => {
  const object = targetObject(context, target);
  const prior = requireIndependentIdentity ? null : readSnapshot(object);
  if (prior && !prior.stale) {
    cacheMetacriticTarget(context, target);
    onOutcome?.(
      makeDiagnostic("rating", "cache", target.metacriticId, prior.fetchedAt)
    );
    return prior;
  }
  const generation = generationOf(context);
  if (target.kind !== "series" && !requireIndependentIdentity) {
    const score = await requestMcApiRating(target, signal);
    if (signal.aborted || generationOf(context) !== generation) {
      return readSnapshot(object);
    }
    if (score) {
      cacheMetacriticTarget(context, target);
      return saveRating(context, target, object, score, generation, onOutcome);
    }
  }
  const loadedPage = await loadPageForTarget(
    context,
    target,
    signal,
    generation,
    onOutcome,
    requireIndependentIdentity
  );
  if (generationOf(context) !== generation) {
    return readSnapshot(object);
  }
  if (!loadedPage || signal.aborted) {
    return signal.aborted && !requireIndependentIdentity
      ? readSnapshot(object)
      : prior;
  }
  const { identityNames, page } = loadedPage;
  if (page.matchesTarget === false) {
    return handlePageMismatch(
      context,
      target,
      object,
      prior,
      page.reason,
      identityNames.failure,
      onOutcome
    );
  }
  cacheMetacriticTarget(context, target);
  return finishParsedPage(
    context,
    target,
    object,
    prior,
    page,
    generation,
    onOutcome
  );
};

export { fetchRatingForTarget };
