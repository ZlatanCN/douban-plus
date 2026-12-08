import type { RtObjectKind, RtRating } from "@/modules/subject/domain";

import { createRatingSnapshotStore } from "../shared/snapshot-store";

type RtContext = { kind: RtObjectKind; subjectId: string };

const isRating = (value: unknown): value is RtRating => {
  if (!value || typeof value !== "object") {
    return false;
  }
  const rating = value as Partial<RtRating>;
  return Boolean(
    rating.object &&
    typeof rating.object.subjectId === "string" &&
    typeof rating.object.rtId === "string" &&
    typeof rating.object.kind === "string" &&
    typeof rating.fetchedAt === "number" &&
    Number.isFinite(rating.fetchedAt) &&
    typeof rating.sourceUrl === "string"
  );
};

const store = createRatingSnapshotStore<
  RtRating["object"],
  RtRating,
  RtContext
>({
  identityKey: (object) =>
    JSON.stringify([object.subjectId, object.kind, object.rtId]),
  isRating,
  matchesContext: (rating, { kind, subjectId }) =>
    rating.object.subjectId === subjectId && rating.object.kind === kind,
  storageKey: "dp:rotten-snapshots:v2",
});

const readSnapshot = (
  object: RtRating["object"],
  now: number = Date.now()
): RtRating | null => store.readSnapshot(object, now);

const readUniqueSnapshot = (
  subjectId: string,
  kind: RtObjectKind,
  now: number = Date.now()
): RtRating | null => store.readUniqueSnapshot({ kind, subjectId }, now);

const writeSnapshot = (rating: RtRating): void => {
  store.writeSnapshot(rating);
};

const removeSnapshot = (object: RtRating["object"]): void => {
  store.removeSnapshot(object);
};

const removeSnapshotsForContext = (
  subjectId: string,
  kind: RtObjectKind
): void => {
  store.removeSnapshotsForContext({ kind, subjectId });
};

export {
  readSnapshot,
  readUniqueSnapshot,
  removeSnapshot,
  removeSnapshotsForContext,
  writeSnapshot,
};
