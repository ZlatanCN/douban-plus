import type { ExternalRatingDiagnostic } from "@/modules/subject/api/external-ratings/outcome";
import {
  ACTIVE_RANKS,
  activeClaimValues,
  EPISODE_TYPES,
  SEASON_TYPES,
  STANDARD_SERIES_TYPES,
} from "@/modules/subject/api/external-ratings/shared/wikidata-claims";
import type {
  WikidataClaim,
  WikidataEntity,
} from "@/modules/subject/api/external-ratings/shared/wikidata-claims";
import {
  entityReference,
  findEntityCandidates,
} from "@/modules/subject/api/external-ratings/shared/wikidata-client";
import { isFilmInstance } from "@/modules/subject/api/external-ratings/shared/wikidata-identity";
import type { ResolutionContext } from "@/modules/subject/resolve/types";

type LetterboxdMappingEvidence = Pick<
  ExternalRatingDiagnostic,
  | "acceptedEvidence"
  | "candidateTargets"
  | "missingEvidence"
  | "rejectedEvidence"
  | "unverifiedEvidence"
>;

type LetterboxdWikidataMapping = (
  | {
      identityImdbIds: string[];
      identityPersonIds: string[];
      letterboxdId: string;
      status: "matched";
    }
  | {
      failure?: "parse-error" | "request-error";
      reason:
        | "ambiguous"
        | "conflict"
        | "deprecated"
        | "error"
        | "missing"
        | "multiple-film-ids"
        | "type-conflict";
      status: "unavailable";
    }
) &
  Partial<LetterboxdMappingEvidence>;

type EntityMapping = {
  entity: WikidataEntity;
  letterboxdId: string;
};

type IdentityLookup = (
  | {
      failure?: "parse-error" | "request-error";
      mappings: EntityMapping[];
      state: "error";
    }
  | {
      mappings: EntityMapping[];
      state:
        | "ambiguous"
        | "deprecated"
        | "matched"
        | "missing"
        | "multiple-film-ids"
        | "type-conflict";
    }
) &
  Partial<LetterboxdMappingEvidence>;

const NON_MOVIE_TYPES = new Set([
  ...EPISODE_TYPES,
  ...SEASON_TYPES,
  ...STANDARD_SERIES_TYPES,
]);

const normalizeLetterboxdSlug = (value: unknown): string | null => {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }
  let raw = value.trim();
  if (/^https?:\/\//iu.test(raw)) {
    try {
      const url = new URL(raw);
      if (
        url.protocol !== "https:" ||
        url.hostname !== "letterboxd.com" ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      ) {
        return null;
      }
      const match = url.pathname.match(/^\/film\/(?<slug>[^/]+)\/?$/u);
      raw = match?.groups?.slug ?? "";
    } catch {
      return null;
    }
  } else {
    raw = raw.replaceAll(/^\/+|\/+$/gu, "");
    if (raw.startsWith("film/")) {
      raw = raw.slice("film/".length);
    }
  }
  return /^[a-z0-9][a-z0-9._-]*$/iu.test(raw) ? raw.toLowerCase() : null;
};

const activeIdentityClaims = (
  entity: WikidataEntity,
  property: "P345" | "P4529",
  value: string
): WikidataClaim[] =>
  (entity.claims?.[property] ?? []).filter(
    (claim) =>
      ACTIVE_RANKS.has(claim.rank ?? "") &&
      claim.mainsnak?.snaktype === "value" &&
      String(claim.mainsnak.datavalue?.value) === value
  );

const isDeprecatedIdentity = (
  entity: WikidataEntity,
  property: "P345" | "P4529",
  value: string
): boolean =>
  (entity.claims?.[property] ?? []).some(
    (claim) =>
      claim.rank === "deprecated" &&
      claim.mainsnak?.snaktype === "value" &&
      String(claim.mainsnak.datavalue?.value) === value
  );

const readLetterboxdId = (
  entity: WikidataEntity
):
  | { letterboxdId: string; status: "matched" }
  | {
      status: "ambiguous" | "deprecated" | "missing" | "multiple-film-ids";
    } => {
  const activeValues = activeClaimValues(entity.claims?.P6127);
  const slugs = activeValues
    .map(normalizeLetterboxdSlug)
    .filter((slug): slug is string => slug !== null);
  if (slugs.length !== activeValues.length) {
    return { status: "ambiguous" };
  }
  const uniqueSlugs = new Set(slugs);
  if (uniqueSlugs.size > 1) {
    return { status: "multiple-film-ids" };
  }
  const [letterboxdId] = uniqueSlugs;
  if (letterboxdId) {
    return { letterboxdId, status: "matched" };
  }
  const hasDeprecated = (entity.claims?.P6127 ?? []).some(
    (claim) => claim.rank === "deprecated"
  );
  return { status: hasDeprecated ? "deprecated" : "missing" };
};

const matchMovieEntity = async (
  entity: WikidataEntity,
  signal: AbortSignal
): Promise<"conflict" | "matched" | "missing"> => {
  const types = activeClaimValues(entity.claims?.P31)
    .map(entityReference)
    .filter((id): id is string => id !== null);
  if (types.length === 0) {
    return "missing";
  }
  const hasNonMovie = types.some((id) => NON_MOVIE_TYPES.has(id));
  if (hasNonMovie) {
    return "conflict";
  }
  return (await isFilmInstance(types, signal)) ? "matched" : "missing";
};

const lookupByIdentifier = async (
  property: "P345" | "P4529",
  value: string,
  signal: AbortSignal
): Promise<IdentityLookup> => {
  const candidates = await findEntityCandidates<WikidataEntity>(
    property,
    value,
    signal
  );
  if (candidates.status !== "matched") {
    return {
      candidateTargets: [],
      mappings: [],
      state: candidates.status,
      unverifiedEvidence: ["exact-id", "type", "canonical", "aggregate-rating"],
    };
  }
  const candidateTargets = candidates.entities
    .map((entity) => entity.id)
    .filter((id) => /^Q\d+$/u.test(id));
  const activeEntities = candidates.entities.filter(
    (entity) => activeIdentityClaims(entity, property, value).length > 0
  );
  const deprecated = candidates.entities.some((entity) =>
    isDeprecatedIdentity(entity, property, value)
  );
  if (activeEntities.length > 1) {
    return {
      candidateTargets,
      mappings: [],
      rejectedEvidence: ["exact-id"],
      state: "ambiguous",
      unverifiedEvidence: ["type", "canonical", "aggregate-rating"],
    };
  }
  const [entity] = activeEntities;
  if (!entity) {
    return {
      candidateTargets,
      mappings: [],
      rejectedEvidence: deprecated ? ["exact-id"] : [],
      state: deprecated ? "deprecated" : "missing",
      ...(deprecated ? {} : { missingEvidence: ["exact-id"] }),
      unverifiedEvidence: ["type", "canonical", "aggregate-rating"],
    };
  }

  const movieMatch = await matchMovieEntity(entity, signal);
  if (movieMatch !== "matched") {
    if (movieMatch === "conflict") {
      return {
        acceptedEvidence: ["exact-id"],
        candidateTargets,
        mappings: [],
        rejectedEvidence: ["type"],
        state: "type-conflict",
        unverifiedEvidence: ["canonical", "aggregate-rating"],
      };
    }
    return {
      acceptedEvidence: ["exact-id"],
      candidateTargets,
      mappings: [],
      missingEvidence: ["type"],
      state: "missing",
      unverifiedEvidence: ["canonical", "aggregate-rating"],
    };
  }

  const target = readLetterboxdId(entity);
  if (target.status !== "matched") {
    return {
      acceptedEvidence: ["exact-id", "type"],
      candidateTargets,
      mappings: [],
      ...(target.status === "missing"
        ? { missingEvidence: ["exact-id"] }
        : { rejectedEvidence: ["exact-id"] }),
      state: target.status,
      unverifiedEvidence: ["canonical", "aggregate-rating"],
    };
  }

  return {
    acceptedEvidence: ["exact-id", "type"],
    candidateTargets,
    mappings: [{ entity, letterboxdId: target.letterboxdId }],
    state: "matched",
  };
};

const fromSettled = (
  result: PromiseSettledResult<IdentityLookup | null>
): IdentityLookup | null =>
  result.status === "fulfilled"
    ? result.value
    : {
        failure:
          result.reason instanceof SyntaxError
            ? "parse-error"
            : "request-error",
        mappings: [],
        state: "error",
      };

const collectEvidence = (
  lookups: (IdentityLookup | null)[]
): LetterboxdMappingEvidence => {
  const valid = lookups.filter(
    (lookup): lookup is IdentityLookup => lookup !== null
  );
  return {
    acceptedEvidence: valid.flatMap((lookup) => lookup.acceptedEvidence ?? []),
    candidateTargets: [
      ...new Set(valid.flatMap((lookup) => lookup.candidateTargets ?? [])),
    ],
    missingEvidence: valid.flatMap((lookup) => lookup.missingEvidence ?? []),
    rejectedEvidence: valid.flatMap((lookup) => lookup.rejectedEvidence ?? []),
    unverifiedEvidence: valid.flatMap(
      (lookup) => lookup.unverifiedEvidence ?? []
    ),
  };
};

const extractIdentityHints = (
  mappings: EntityMapping[]
): { identityImdbIds: string[]; identityPersonIds: string[] } => {
  const identityImdbIds = [
    ...new Set(
      mappings
        .flatMap((mapping) => activeClaimValues(mapping.entity.claims?.P345))
        .map(String)
        .filter((id) => /^tt\d{7,}$/u.test(id))
        .map((id) => id.toLowerCase())
    ),
  ].toSorted();
  const identityPersonIds = [
    ...new Set(
      mappings.flatMap((mapping) =>
        activeClaimValues(mapping.entity.claims?.P57)
          .map(entityReference)
          .filter((id): id is string => id !== null && /^Q\d+$/u.test(id))
      )
    ),
  ].toSorted();
  return { identityImdbIds, identityPersonIds };
};

const hasSharedEntityWithMultipleFilmIds = (
  imdb: IdentityLookup | null,
  douban: IdentityLookup | null
): boolean =>
  imdb?.state === "multiple-film-ids" &&
  douban?.state === "multiple-film-ids" &&
  imdb.candidateTargets?.length === 1 &&
  douban.candidateTargets?.length === 1 &&
  imdb.candidateTargets[0] === douban.candidateTargets[0];

const combineLookups = (
  imdb: IdentityLookup | null,
  douban: IdentityLookup | null
): LetterboxdWikidataMapping => {
  const states = new Set([imdb?.state, douban?.state]);
  if (states.has("ambiguous")) {
    return { reason: "ambiguous", status: "unavailable" };
  }
  if (states.has("type-conflict")) {
    return { reason: "type-conflict", status: "unavailable" };
  }
  if (states.has("deprecated")) {
    return { reason: "deprecated", status: "unavailable" };
  }
  if (states.has("multiple-film-ids")) {
    return {
      reason: hasSharedEntityWithMultipleFilmIds(imdb, douban)
        ? "multiple-film-ids"
        : "ambiguous",
      status: "unavailable",
    };
  }
  const mappings = [...(imdb?.mappings ?? []), ...(douban?.mappings ?? [])];
  if (mappings.length === 0) {
    const errorLookup = [imdb, douban].find(
      (lookup) => lookup?.state === "error"
    );
    if (errorLookup?.state === "error") {
      return {
        failure: errorLookup.failure ?? "request-error",
        reason: "error",
        status: "unavailable",
      };
    }
    return { reason: "missing", status: "unavailable" };
  }

  const uniqueSlugs = [
    ...new Set(mappings.map((mapping) => mapping.letterboxdId)),
  ];
  if (uniqueSlugs.length !== 1 || !uniqueSlugs[0]) {
    return { reason: "conflict", status: "unavailable" };
  }

  const { identityImdbIds, identityPersonIds } = extractIdentityHints(mappings);
  return {
    identityImdbIds,
    identityPersonIds,
    letterboxdId: uniqueSlugs[0],
    status: "matched",
  };
};

const resolveLetterboxdWikidata = async (
  context: ResolutionContext,
  signal: AbortSignal
): Promise<LetterboxdWikidataMapping> => {
  if (!context.subjectId || context.kind !== "movie") {
    return { reason: "missing", status: "unavailable" };
  }
  if (context.seasonConflict) {
    return { reason: "conflict", status: "unavailable" };
  }
  const [imdbSettled, doubanSettled] = await Promise.allSettled([
    context.imdbId
      ? lookupByIdentifier("P345", context.imdbId, signal)
      : Promise.resolve(null),
    lookupByIdentifier("P4529", context.subjectId, signal),
  ]);
  const imdb = fromSettled(imdbSettled);
  const douban = fromSettled(doubanSettled);
  const evidence = collectEvidence([imdb, douban]);
  const combined = combineLookups(imdb, douban);
  return { ...combined, ...evidence };
};

export {
  normalizeLetterboxdSlug,
  resolveLetterboxdWikidata,
  type LetterboxdMappingEvidence,
  type LetterboxdWikidataMapping,
};
