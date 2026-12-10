import type {
  LetterboxdObject,
  LetterboxdRating,
} from "@/modules/subject/domain";
import type { ResolutionContext } from "@/modules/subject/resolve/types";

import { createRatingSnapshotStore } from "../shared/snapshot-store";
import { createVerifiedTargetCache } from "../shared/verified-target-cache";

type ResolvedLetterboxdTarget = {
  identityImdbIds: string[];
  identityPersonIds: string[];
  letterboxdId: string;
  source: "imdb-redirect" | "wikidata";
};

type LetterboxdSnapshot = LetterboxdRating & {
  contextImdbId?: string | null;
};

type LetterboxdSnapshotContext = Pick<ResolutionContext, "kind" | "subjectId"> &
  Partial<Pick<ResolutionContext, "imdbId">>;

const matchesIdentity = (
  rating: LetterboxdSnapshot,
  context: LetterboxdSnapshotContext
): boolean => {
  if (context.imdbId && rating.contextImdbId !== context.imdbId.toLowerCase()) {
    return false;
  }
  return true;
};

const isRating = (value: unknown): value is LetterboxdSnapshot => {
  if (!value || typeof value !== "object") {
    return false;
  }
  const rating = value as Partial<LetterboxdSnapshot>;
  return Boolean(
    rating.object &&
    typeof rating.object.subjectId === "string" &&
    typeof rating.object.letterboxdId === "string" &&
    rating.object.kind === "movie" &&
    typeof rating.score === "number" &&
    Number.isFinite(rating.score) &&
    rating.score >= 0.5 &&
    rating.score <= 5 &&
    (rating.count === null ||
      (typeof rating.count === "number" &&
        Number.isSafeInteger(rating.count) &&
        rating.count > 0)) &&
    typeof rating.fetchedAt === "number" &&
    Number.isFinite(rating.fetchedAt) &&
    typeof rating.sourceUrl === "string"
  );
};

const snapshotStore = createRatingSnapshotStore<
  LetterboxdObject,
  LetterboxdSnapshot,
  LetterboxdSnapshotContext
>({
  identityKey: (object) =>
    JSON.stringify([object.subjectId, object.kind, object.letterboxdId]),
  isRating,
  matchesContext: (rating, context) =>
    rating.object.subjectId === context.subjectId &&
    rating.object.kind === context.kind &&
    matchesIdentity(rating, context),
  storageKey: "dp:letterboxd-snapshots:v1",
});

const targetCache = createVerifiedTargetCache<ResolvedLetterboxdTarget>(
  "dp:letterboxd-targets:v1"
);

const revisions = new Map<string, number>();

const revisionKey = (context: ResolutionContext): string =>
  JSON.stringify([
    context.subjectId,
    context.imdbId,
    context.kind,
    context.season,
  ]);

const currentRevision = (context: ResolutionContext): number =>
  revisions.get(revisionKey(context)) ?? 0;

const isCurrent = (context: ResolutionContext, revision: number): boolean =>
  currentRevision(context) === revision;

const invalidateRequests = (context: ResolutionContext): number => {
  const next = currentRevision(context) + 1;
  revisions.set(revisionKey(context), next);
  return next;
};

const readSnapshot = (
  context: ResolutionContext,
  object: LetterboxdObject
): LetterboxdRating | null => {
  const rating = snapshotStore.readSnapshot(object);
  return rating && matchesIdentity(rating, context) ? rating : null;
};

const readUniqueSnapshot = (
  context: ResolutionContext
): LetterboxdRating | null => snapshotStore.readUniqueSnapshot(context);

const writeSnapshot = (
  context: ResolutionContext,
  rating: LetterboxdRating
): void => {
  snapshotStore.writeSnapshot({
    ...rating,
    contextImdbId: context.imdbId?.toLowerCase() ?? null,
  });
};

const removeSnapshot = (object: LetterboxdObject): void => {
  snapshotStore.removeSnapshot(object);
};

const removeSnapshotsForContext = (subjectId: string): void => {
  snapshotStore.removeSnapshotsForContext({ kind: "movie", subjectId });
};

const getCachedLetterboxdTarget = targetCache.get;
const cacheLetterboxdTarget = targetCache.set;
const invalidateLetterboxdTarget = targetCache.invalidate;

export {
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
  type ResolvedLetterboxdTarget,
};
