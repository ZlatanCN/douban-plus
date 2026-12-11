import type { McRating, McScore } from "@/modules/subject/domain";
import type { ResolutionContext } from "@/modules/subject/resolve/types";

import { makeDiagnostic } from "./diagnostics";
import type { OnMcOutcome } from "./diagnostics";
import type { readMcPage } from "./page";
import { handlePageMismatch, loadPageForTarget } from "./page-validation";
import { findMcMoviePath, requestMcApiRating } from "./rating-api";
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
    return readSnapshot(context, object);
  }
  const rating: McRating = {
    ...score,
    fetchedAt: Date.now(),
    object,
    stale: false,
  };
  writeSnapshot(context, rating);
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
      return readSnapshot(context, object);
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
  requireIndependentIdentity = false,
  recoverMovieSlug = true
): Promise<McRating | null> => {
  const object = targetObject(context, target);
  const prior = requireIndependentIdentity
    ? null
    : readSnapshot(context, object);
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
      return readSnapshot(context, object);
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
    return readSnapshot(context, object);
  }
  if (!loadedPage || signal.aborted) {
    return signal.aborted && !requireIndependentIdentity
      ? readSnapshot(context, object)
      : prior;
  }
  const { identityNames, page } = loadedPage;
  if (page.matchesTarget === false) {
    const recovered = await recoverRedirectedMovie({
      context,
      generation,
      mayRecover: recoverMovieSlug && !requireIndependentIdentity,
      onOutcome,
      signal,
      target,
      unresolvedRedirect: loadedPage.unresolvedRedirect,
    });
    if (recovered !== undefined) {
      return recovered;
    }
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

const recoverRedirectedMovie = async ({
  context,
  generation,
  mayRecover,
  onOutcome,
  signal,
  target,
  unresolvedRedirect,
}: {
  context: ResolutionContext;
  generation: number;
  mayRecover: boolean;
  onOutcome: OnMcOutcome | undefined;
  signal: AbortSignal;
  target: MetacriticTarget;
  unresolvedRedirect: boolean;
}): Promise<McRating | null | undefined> => {
  const { imdbId, identityEvidence } = context;
  if (
    !mayRecover ||
    !unresolvedRedirect ||
    target.kind !== "movie" ||
    !imdbId ||
    !identityEvidence.originalTitle
  ) {
    return undefined;
  }
  const path = await findMcMoviePath(
    identityEvidence.originalTitle,
    imdbId,
    signal
  );
  if (signal.aborted || generationOf(context) !== generation) {
    return readSnapshot(context, targetObject(context, target));
  }
  if (!path || path === target.metacriticId) {
    return undefined;
  }
  return fetchRatingForTarget(
    context,
    { ...target, metacriticId: path },
    signal,
    onOutcome,
    false,
    false
  );
};

export { fetchRatingForTarget };
