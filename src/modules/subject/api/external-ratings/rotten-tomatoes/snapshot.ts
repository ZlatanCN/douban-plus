import type { RtRating } from "@/modules/subject/domain";
import type { ResolutionContext } from "@/modules/subject/resolve/types";

import { createRatingSnapshotStore } from "../shared/snapshot-store";
import { parseRottenTomatoesPath } from "../shared/wikidata-identity";

type RtSnapshot = RtRating & { contextImdbId?: string | null };
type RtContext = Pick<ResolutionContext, "kind" | "subjectId"> &
  Partial<Pick<ResolutionContext, "imdbId" | "season">>;

const matchesIdentity = (rating: RtSnapshot, context: RtContext): boolean => {
  if (
    context.imdbId !== undefined &&
    rating.contextImdbId !== (context.imdbId?.toLowerCase() ?? null)
  ) {
    return false;
  }
  if (context.kind === "season" && context.season !== undefined) {
    const path = parseRottenTomatoesPath(rating.object.rtId);
    return path?.kind === "season" && path.season === context.season;
  }
  return true;
};

const isRating = (value: unknown): value is RtSnapshot => {
  if (!value || typeof value !== "object") {
    return false;
  }
  const rating = value as Partial<RtSnapshot>;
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
  RtSnapshot,
  RtContext
>({
  identityKey: (object) =>
    JSON.stringify([object.subjectId, object.kind, object.rtId]),
  isRating,
  matchesContext: (rating, context) =>
    rating.object.subjectId === context.subjectId &&
    rating.object.kind === context.kind &&
    matchesIdentity(rating, context),
  storageKey: "dp:rotten-snapshots:v2",
});

const readSnapshot = (
  context: ResolutionContext,
  object: RtRating["object"]
): RtRating | null => {
  const rating = store.readSnapshot(object);
  return rating && matchesIdentity(rating, context) ? rating : null;
};

const readUniqueSnapshot = (context: ResolutionContext): RtRating | null =>
  store.readUniqueSnapshot(context);

const writeSnapshot = (context: ResolutionContext, rating: RtRating): void => {
  store.writeSnapshot({
    ...rating,
    contextImdbId: context.imdbId?.toLowerCase() ?? null,
  });
};

const removeSnapshot = (object: RtRating["object"]): void => {
  store.removeSnapshot(object);
};

const removeSnapshotsForContext = (
  subjectId: string,
  kind: RtContext["kind"]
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
