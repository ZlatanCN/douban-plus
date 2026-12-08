import type { McObject, McRating } from "@/modules/subject/domain";

import { createRatingSnapshotStore } from "../shared/snapshot-store";

type SnapshotStore = Record<string, McRating>;
type McContext = {
  kind: McObject["kind"];
  season: number | null;
  subjectId: string;
};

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

const isRating = (value: unknown): value is McRating => {
  if (!value || typeof value !== "object") {
    return false;
  }
  const rating = value as Partial<McRating>;
  return Boolean(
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

const store = createRatingSnapshotStore<McObject, McRating, McContext>({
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
  matchesContext: (rating, { kind, season, subjectId }) =>
    rating.object.subjectId === subjectId &&
    rating.object.kind === kind &&
    rating.object.season === season,
  storageKey: "dp:metacritic-snapshots:v2",
});

const readSnapshot = (
  object: McObject,
  now: number = Date.now()
): McRating | null => store.readSnapshot(object, now);

const readUniqueSnapshot = (
  subjectId: string,
  kind: McObject["kind"],
  season: number | null,
  now: number = Date.now()
): McRating | null =>
  store.readUniqueSnapshot({ kind, season, subjectId }, now);

const writeSnapshot = (rating: McRating): void => {
  store.writeSnapshot(rating);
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
