import type { ResolutionContext } from "@/modules/subject/resolve/types";

import {
  EPISODE_TYPES,
  SEASON_TYPES,
  activeClaimValues,
  activeClaims,
  snakValue,
} from "../shared/wikidata-claims";
import type { WikidataEntity } from "../shared/wikidata-claims";
import {
  entityReference,
  fetchEntities,
  findEntityCandidates,
} from "../shared/wikidata-client";

type IdentifierProperty = "P345" | "P4529";
type SeriesMapping =
  | { id: string; status: "matched" }
  | { status: "conflict" | "missing" };

const isSeriesId = (value: unknown): value is string =>
  typeof value === "string" && /^[1-9]\d*$/u.test(value);

const readSeriesIds = ({ claims }: WikidataEntity): string[] =>
  activeClaimValues(claims?.P4983).filter(isSeriesId);

const entityTypes = ({ claims }: WikidataEntity): string[] =>
  activeClaimValues(claims?.P31).flatMap((value) => {
    const id = entityReference(value);
    return id ? [id] : [];
  });

const readSeasonParent = (entity: WikidataEntity, season: number | null) => {
  const links = activeClaims(entity.claims?.P179);
  const ordinals = [
    ...activeClaimValues(entity.claims?.P1545),
    ...links.flatMap((link) => (link.qualifiers?.P1545 ?? []).map(snakValue)),
  ];
  const parents = [
    ...new Set(
      links.flatMap((link) => {
        const id = entityReference(snakValue(link.mainsnak));
        return id && /^Q\d+$/u.test(id) ? [id] : [];
      })
    ),
  ];
  return {
    conflict:
      parents.length > 1 ||
      ordinals.some(
        (ordinal) => ordinal !== undefined && String(ordinal) !== String(season)
      ),
    id: parents[0],
  };
};

const lookupExact = async (
  property: IdentifierProperty,
  value: string,
  signal: AbortSignal
) => {
  const result = await findEntityCandidates<WikidataEntity>(
    property,
    value,
    signal
  );
  const entities =
    result.status === "matched"
      ? result.entities.filter((entity) =>
          activeClaimValues(entity.claims?.[property]).includes(value)
        )
      : [];
  return {
    conflict: result.status === "ambiguous" || entities.length > 1,
    entity: entities[0],
  };
};

const matchesIdentifiers = (
  entity: WikidataEntity,
  { imdbId, kind, subjectId }: ResolutionContext
): boolean => {
  const imdbIds = activeClaimValues(entity.claims?.P345);
  const doubanIds = activeClaimValues(entity.claims?.P4529);
  return (
    (!imdbId || imdbIds.length === 0 || imdbIds.includes(imdbId)) &&
    (kind === "season" ||
      doubanIds.length === 0 ||
      doubanIds.includes(subjectId))
  );
};

const readEntityMapping = (
  entity: WikidataEntity,
  context: ResolutionContext
) => {
  const types = entityTypes(entity);
  const isSeason = types.some((type) => SEASON_TYPES.has(type));
  const isEpisode = types.some((type) => EPISODE_TYPES.has(type));
  if (isSeason || isEpisode) {
    if (context.kind !== "season" || (isSeason && isEpisode)) {
      return { conflict: true };
    }
    if (isSeason) {
      const parent = readSeasonParent(entity, context.season);
      return { conflict: parent.conflict, parentId: parent.id };
    }
    return { conflict: false };
  }
  return {
    conflict: !matchesIdentifiers(entity, context),
    seriesIds: readSeriesIds(entity),
  };
};

const resolveSeriesId = async (
  context: ResolutionContext,
  signal: AbortSignal
): Promise<SeriesMapping> => {
  const { imdbId, subjectId } = context;
  const [douban, imdb] = await Promise.all([
    lookupExact("P4529", subjectId, signal),
    imdbId ? lookupExact("P345", imdbId, signal) : null,
  ]);
  if (douban.conflict || imdb?.conflict) {
    return { status: "conflict" };
  }
  const seriesIds = new Set<string>();
  const parentIds = new Set<string>();
  for (const entity of [douban.entity, imdb?.entity]) {
    if (!entity) {
      continue;
    }
    const evidence = readEntityMapping(entity, context);
    if (evidence.conflict) {
      return { status: "conflict" };
    }
    if (evidence.parentId) {
      parentIds.add(evidence.parentId);
    }
    for (const id of evidence.seriesIds ?? []) {
      seriesIds.add(id);
    }
  }
  const [parentId] = parentIds;
  if (parentIds.size > 1) {
    return { status: "conflict" };
  }
  if (parentId) {
    const parents = await fetchEntities<WikidataEntity>([parentId], signal);
    const parent = parents[parentId];
    if (parent) {
      const evidence = readEntityMapping(parent, context);
      // A season can link to the show even when Douban's IMDb ID is an episode.
      if (!evidence.seriesIds) {
        return { status: "conflict" };
      }
      for (const id of evidence.seriesIds) {
        seriesIds.add(id);
      }
    }
  }
  const [id] = seriesIds;
  if (seriesIds.size > 1) {
    return { status: "conflict" };
  }
  return id ? { id, status: "matched" } : { status: "missing" };
};

export { resolveSeriesId };
