import type { McObject, McRating } from "@/modules/subject/domain";
import type { ResolutionContext } from "@/modules/subject/resolve/types";

import { createRatingSnapshotStore } from "../shared/snapshot-store";

type McSnapshot = McRating & { contextImdbId: string | null };
type SnapshotStore = Record<string, McSnapshot>;
type McContext = Pick<ResolutionContext, "kind" | "season" | "subjectId"> &
  Partial<Pick<ResolutionContext, "imdbId">>;

const matchesIdentity = (
  rating: McSnapshot,
  { imdbId }: Pick<ResolutionContext, "imdbId">
): boolean => rating.contextImdbId === (imdbId?.toLowerCase() ?? null);

const isMcScoreSide = (
  side: unknown,
  maximum: number,
  requireInteger: boolean
): side is {
  displayScore: string;
  reviewCount: number | null;
  score: number;
} => {
  if (!side || typeof side !== "object") {
    return false;
  }
  const candidate = side as {
    displayScore?: unknown;
    reviewCount?: unknown;
    score?: unknown;
  };
  return Boolean(
    typeof candidate.score === "number" &&
    Number.isFinite(candidate.score) &&
    candidate.score >= 0 &&
    candidate.score <= maximum &&
    (!requireInteger || Number.isInteger(candidate.score)) &&
    typeof candidate.displayScore === "string" &&
    /^\d+(?:\.\d+)?$/u.test(candidate.displayScore) &&
    Number(candidate.displayScore) === candidate.score &&
    (candidate.reviewCount === null ||
      (typeof candidate.reviewCount === "number" &&
        Number.isSafeInteger(candidate.reviewCount) &&
        candidate.reviewCount >= 0))
  );
};

const isRating = (value: unknown): value is McSnapshot => {
  if (!value || typeof value !== "object") {
    return false;
  }
  const rating = value as Partial<McSnapshot>;
  return Boolean(
    (rating.contextImdbId === null ||
      typeof rating.contextImdbId === "string") &&
    rating.object &&
    typeof rating.object.subjectId === "string" &&
    typeof rating.object.metacriticId === "string" &&
    typeof rating.object.kind === "string" &&
    typeof rating.fetchedAt === "number" &&
    Number.isFinite(rating.fetchedAt) &&
    typeof rating.sourceUrl === "string" &&
    (rating.critics === null || isMcScoreSide(rating.critics, 100, true)) &&
    (rating.audience === null || isMcScoreSide(rating.audience, 10, false)) &&
    (rating.critics !== null || rating.audience !== null)
  );
};

const store = createRatingSnapshotStore<McObject, McSnapshot, McContext>({
  identityKey: (object) =>
    JSON.stringify([
      object.subjectId,
      object.kind,
      object.season,
      object.seriesId,
      object.seriesMetacriticId,
      object.metacriticId,
    ]),
  isRating,
  matchesContext: (rating, { imdbId, kind, season, subjectId }) =>
    rating.object.subjectId === subjectId &&
    rating.object.kind === kind &&
    rating.object.season === season &&
    (imdbId === undefined || matchesIdentity(rating, { imdbId })),
  storageKey: "dp:metacritic-snapshots:v2",
});

const readSnapshot = (
  context: ResolutionContext,
  object: McObject
): McRating | null => {
  const rating = store.readSnapshot(object);
  return rating && matchesIdentity(rating, context) ? rating : null;
};

const readUniqueSnapshot = (context: ResolutionContext): McRating | null =>
  store.readUniqueSnapshot(context);

const writeSnapshot = (context: ResolutionContext, rating: McRating): void => {
  store.writeSnapshot({
    ...rating,
    contextImdbId: context.imdbId?.toLowerCase() ?? null,
  });
};

const removeSnapshot = (object: McObject): void => {
  store.removeSnapshot(object);
};

const removeSnapshotsForContext = (
  subjectId: string,
  kind: McObject["kind"],
  season: number | null
): void => {
  store.removeSnapshotsForContext({ kind, season, subjectId });
};

export {
  readSnapshot,
  readUniqueSnapshot,
  removeSnapshot,
  removeSnapshotsForContext,
  writeSnapshot,
  type SnapshotStore,
};
