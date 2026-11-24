import {
  entityReference,
  fetchEntities,
  findEntityCandidates,
} from "@/modules/subject/api/external-ratings/shared/wikidata-client";
import { isFilmInstance } from "@/modules/subject/api/external-ratings/shared/wikidata-identity";
import type { ImdbRating, RtObjectKind } from "@/modules/subject/domain";

const IMDB_ENTITY_ID = "Q37312";
const GLOBAL_USER_RATING_UNIT = "Q137041451";
const USER_RATING_UNIT = "Q80700183";
const SERIES_TYPES = new Set(["Q5398426", "Q15416", "Q1259759"]);
const SEASON_TYPES = new Set(["Q3464665"]);
const EPISODE_TYPES = new Set(["Q21191270"]);
const ACTIVE_RANKS = new Set(["normal", "preferred"]);
const USER_RATING_UNITS = new Set([GLOBAL_USER_RATING_UNIT, USER_RATING_UNIT]);

type Snak = { datavalue?: { value?: unknown }; snaktype?: string };
type Claim = {
  mainsnak?: Snak;
  qualifiers?: Record<string, Snak[]>;
  rank?: string;
  references?: { snaks?: Record<string, Snak[]> }[];
};
type Entity = {
  claims?: Record<string, Claim[]>;
  id: string;
  labels?: Record<string, { value?: unknown }>;
};
type ImdbFallbackContext = {
  imdbId: string | null;
  kind: RtObjectKind;
  season: number | null;
  subjectId: string;
};
type ImdbFallbackInfo = {
  asOf: string;
  entityId: string;
  imdbId: string | null;
  wikidataUrl: string;
};
type ImdbFallbackResult =
  | {
      fallback: ImdbFallbackInfo;
      rating: ImdbRating;
      sourceUrl: string | null;
      status: "matched";
    }
  | {
      reason: "ambiguous" | "missing" | "parse-error" | "request-error";
      status: "unavailable";
    };
type EntityKind = "episode" | "movie" | "season" | "series" | "unknown";
type ResolvedTarget = {
  entity: Entity;
  kind: "movie" | "season" | "series";
  series: Entity | null;
};
type TargetResolution =
  | { status: "matched"; target: ResolvedTarget }
  | { status: "ambiguous" | "missing" };
type LookupResult =
  | { entity: Entity; status: "matched" }
  | { status: "ambiguous" | "missing" | "parse-error" | "request-error" };
type LookupSettled = PromiseSettledResult<LookupResult>;
type RatingSnapshot = {
  asOf: string;
  count: number;
  entityId: string;
  imdbId: string | null;
  score: number;
};

const lookupFromSettled = (result: LookupSettled): LookupResult => {
  if (result.status === "fulfilled") {
    return result.value;
  }
  return {
    status:
      result.reason instanceof SyntaxError ? "parse-error" : "request-error",
  };
};

const activeClaims = (entity: Entity, property: string): Claim[] =>
  (entity.claims?.[property] ?? []).filter(
    (claim) =>
      ACTIVE_RANKS.has(claim.rank ?? "normal") &&
      claim.mainsnak?.snaktype === "value"
  );

const snakValue = (snak: Snak | undefined): unknown =>
  snak?.snaktype === "value" ? snak.datavalue?.value : undefined;

const entityIds = (snaks: Snak[] | undefined): string[] => [
  ...new Set(
    (snaks ?? [])
      .map(snakValue)
      .map(entityReference)
      .filter((id): id is string => id !== null)
  ),
];

const itemIds = (entity: Entity, property: string): string[] =>
  entityIds(
    activeClaims(entity, property).map((claim) => claim.mainsnak ?? {})
  );

const identifierValues = (
  entity: Entity,
  property: "P345" | "P4529"
): string[] => [
  ...new Set(
    activeClaims(entity, property)
      .map((claim) => snakValue(claim.mainsnak))
      .filter((value): value is string => typeof value === "string")
  ),
];

const lookupEntity = async (
  property: "P345" | "P4529",
  value: string,
  signal: AbortSignal
): Promise<LookupResult> => {
  const result = await findEntityCandidates<Entity>(property, value, signal);
  if (result.status !== "matched") {
    return { status: result.status };
  }
  const matches = result.entities.filter((entity) =>
    identifierValues(entity, property).includes(value)
  );
  const unique = [
    ...new Map(matches.map((entity) => [entity.id, entity])).values(),
  ];
  if (unique.length === 0) {
    return { status: "missing" };
  }
  return unique.length === 1
    ? { entity: unique[0] as Entity, status: "matched" }
    : { status: "ambiguous" };
};

const entityKind = async (
  entity: Entity,
  signal: AbortSignal
): Promise<EntityKind> => {
  const types = itemIds(entity, "P31");
  const kinds = new Set<EntityKind>();
  if (types.some((id) => SERIES_TYPES.has(id))) {
    kinds.add("series");
  }
  if (types.some((id) => SEASON_TYPES.has(id))) {
    kinds.add("season");
  }
  if (types.some((id) => EPISODE_TYPES.has(id))) {
    kinds.add("episode");
  }
  if (kinds.size > 1) {
    return "unknown";
  }
  const [knownKind] = kinds;
  if (knownKind) {
    return knownKind;
  }
  return (await isFilmInstance(types, signal)) ? "movie" : "unknown";
};

const uniqueOrdinal = (
  snaks: Snak[] | undefined
):
  | { status: "matched"; value: number }
  | { status: "ambiguous" | "missing" } => {
  const values = (snaks ?? []).map((snak) => {
    const value = snakValue(snak);
    const number = typeof value === "number" ? value : Number(value);
    return Number.isSafeInteger(number) && number > 0 ? number : null;
  });
  if (values.length === 0) {
    return { status: "missing" };
  }
  if (values.some((value) => value === null)) {
    return { status: "ambiguous" };
  }
  const unique = [...new Set(values)];
  const [value] = unique;
  return unique.length === 1 && typeof value === "number"
    ? { status: "matched", value }
    : { status: "ambiguous" };
};

const seasonOrdinal = (entity: Entity) =>
  uniqueOrdinal(
    activeClaims(entity, "P1545").map((claim) => claim.mainsnak ?? {})
  );

const fetchEntity = async (
  id: string,
  signal: AbortSignal
): Promise<Entity | null> => {
  const entities = await fetchEntities<Entity>([id], signal);
  return entities[id] ?? null;
};

const seriesFromSeason = async (
  season: Entity,
  signal: AbortSignal
): Promise<Entity | null | "ambiguous"> => {
  const ids = itemIds(season, "P179");
  if (ids.length > 1) {
    return "ambiguous";
  }
  if (ids.length === 0) {
    return null;
  }
  const series = await fetchEntity(ids[0] as string, signal);
  return series && (await entityKind(series, signal)) === "series"
    ? series
    : "ambiguous";
};

const seasonFromSeries = async (
  series: Entity,
  expectedSeason: number,
  signal: AbortSignal
): Promise<TargetResolution> => {
  const seasonIds = [
    ...new Set(
      activeClaims(series, "P527")
        .filter((claim) => {
          const ordinal = uniqueOrdinal(claim.qualifiers?.P1545);
          return (
            ordinal.status === "matched" && ordinal.value === expectedSeason
          );
        })
        .flatMap((claim) => entityIds([claim.mainsnak ?? {}]))
    ),
  ];
  if (seasonIds.length !== 1) {
    return { status: seasonIds.length > 1 ? "ambiguous" : "missing" };
  }
  const season = await fetchEntity(seasonIds[0] as string, signal);
  if (!season || (await entityKind(season, signal)) !== "season") {
    return { status: "ambiguous" };
  }
  const ordinal = seasonOrdinal(season);
  if (
    ordinal.status === "ambiguous" ||
    (ordinal.status === "matched" && ordinal.value !== expectedSeason)
  ) {
    return { status: "ambiguous" };
  }
  const parents = itemIds(season, "P179");
  if (
    parents.length > 1 ||
    (parents.length === 1 && parents[0] !== series.id)
  ) {
    return { status: "ambiguous" };
  }
  return {
    status: "matched",
    target: { entity: season, kind: "season", series },
  };
};

const seasonFromEpisode = async (
  episode: Entity,
  expectedSeason: number,
  signal: AbortSignal
): Promise<TargetResolution> => {
  const episodeSeriesIds = itemIds(episode, "P179");
  const episodeSeasonIds = itemIds(episode, "P4908");
  if (episodeSeriesIds.length > 1 || episodeSeasonIds.length > 1) {
    return { status: "ambiguous" };
  }
  const [seriesId] = episodeSeriesIds;
  if (!seriesId) {
    return { status: "missing" };
  }
  const series = await fetchEntity(seriesId, signal);
  if (!series || (await entityKind(series, signal)) !== "series") {
    return { status: "ambiguous" };
  }
  let episodeSeason: Entity | null = null;
  const [episodeSeasonId] = episodeSeasonIds;
  if (episodeSeasonId) {
    episodeSeason = await fetchEntity(episodeSeasonId, signal);
    if (
      !episodeSeason ||
      (await entityKind(episodeSeason, signal)) !== "season"
    ) {
      return { status: "ambiguous" };
    }
  }
  const seasonSeriesIds = episodeSeason ? itemIds(episodeSeason, "P179") : [];
  if (
    seasonSeriesIds.length > 1 ||
    (seasonSeriesIds.length === 1 && seriesId !== seasonSeriesIds[0])
  ) {
    return { status: "ambiguous" };
  }
  // The linked IMDb tconst may be from another episode/season; the selected
  // Douban season is resolved from the verified parent series. P4908 is only
  // checked for a conflicting parent when Wikidata provides the season item.
  return seasonFromSeries(series, expectedSeason, signal);
};

const resolveTarget = async (
  entity: Entity,
  context: ImdbFallbackContext,
  signal: AbortSignal
): Promise<TargetResolution> => {
  const kind = await entityKind(entity, signal);
  if (context.kind === "movie") {
    return kind === "movie"
      ? { status: "matched", target: { entity, kind: "movie", series: null } }
      : { status: "ambiguous" };
  }
  if (context.kind === "series") {
    if (kind === "series") {
      return {
        status: "matched",
        target: { entity, kind: "series", series: entity },
      };
    }
    if (kind !== "episode") {
      return { status: "ambiguous" };
    }
    const parents = itemIds(entity, "P179");
    if (parents.length !== 1) {
      return { status: parents.length > 1 ? "ambiguous" : "missing" };
    }
    const series = await fetchEntity(parents[0] as string, signal);
    if (!series || (await entityKind(series, signal)) !== "series") {
      return { status: "ambiguous" };
    }
    return {
      status: "matched",
      target: { entity: series, kind: "series", series },
    };
  }
  if (context.season === null) {
    return { status: "ambiguous" };
  }
  if (kind === "series") {
    return seasonFromSeries(entity, context.season, signal);
  }
  if (kind === "episode") {
    return seasonFromEpisode(entity, context.season, signal);
  }
  if (kind !== "season") {
    return { status: "ambiguous" };
  }
  const ordinal = seasonOrdinal(entity);
  if (ordinal.status !== "matched" || ordinal.value !== context.season) {
    return { status: "ambiguous" };
  }
  const series = await seriesFromSeason(entity, signal);
  if (series === "ambiguous") {
    return { status: "ambiguous" };
  }
  return { status: "matched", target: { entity, kind: "season", series } };
};

const scoreFromValue = (value: unknown): number | null => {
  if (typeof value !== "string") {
    return null;
  }
  const match = value
    .trim()
    .match(/^(?<score>10(?:\.0)?|\d(?:\.\d+)?)\s*\/\s*10$/u);
  const score = Number(match?.groups?.score);
  return Number.isFinite(score) && score >= 0 && score <= 10 ? score : null;
};

const dateFromValue = (value: unknown): string | null => {
  if (!value || typeof value !== "object") {
    return null;
  }
  const time = Reflect.get(value, "time");
  if (typeof time !== "string") {
    return null;
  }
  const date = time.match(/^\+?(?<date>\d{4}-\d{2}-\d{2})/u)?.groups?.date;
  return date && Number.isFinite(Date.parse(date)) ? date : null;
};

const ratingCount = (claim: Claim): number | null => {
  const quantities = (claim.qualifiers?.P7887 ?? [])
    .map((snak) => snakValue(snak))
    .filter((value): value is Record<string, unknown> =>
      Boolean(value && typeof value === "object")
    )
    .flatMap((quantity) => {
      const unit = String(quantity.unit ?? "")
        .split("/")
        .at(-1);
      const amount = Number(quantity.amount);
      return USER_RATING_UNITS.has(unit ?? "") &&
        Number.isSafeInteger(amount) &&
        amount > 0 &&
        quantity.lowerBound === undefined &&
        quantity.upperBound === undefined
        ? [{ amount, unit }]
        : [];
    });
  const global = quantities.filter(
    ({ unit }) => unit === GLOBAL_USER_RATING_UNIT
  );
  const candidates = global.length > 0 ? global : quantities;
  const counts = [...new Set(candidates.map(({ amount }) => amount))];
  return counts.length === 1 ? (counts[0] ?? null) : null;
};

const hasImdbReference = (
  claim: Claim,
  expectedImdbIds: string[],
  requiredImdbId: string | null
): string | null | false => {
  for (const { snaks } of claim.references ?? []) {
    const sourceItems = entityIds(snaks?.P248);
    if (sourceItems.includes(IMDB_ENTITY_ID) && requiredImdbId === null) {
      return null;
    }
    for (const snak of snaks?.P854 ?? []) {
      const value = snakValue(snak);
      if (typeof value !== "string") {
        continue;
      }
      try {
        const url = new URL(value);
        const titleId = url.pathname.match(/^\/title\/(?<id>tt\d+)(?:\/|$)/u)
          ?.groups?.id;
        if (
          (url.hostname === "imdb.com" || url.hostname.endsWith(".imdb.com")) &&
          titleId &&
          (requiredImdbId === null || titleId === requiredImdbId) &&
          (expectedImdbIds.length === 0 || expectedImdbIds.includes(titleId))
        ) {
          return titleId;
        }
      } catch {
        continue;
      }
    }
  }
  return false;
};

const latestDateFor = (claim: Claim): string | null => {
  const pointInTime = (claim.qualifiers?.P585 ?? [])
    .map((snak) => dateFromValue(snakValue(snak)))
    .filter((date): date is string => date !== null);
  const referenceDates = (claim.references ?? []).flatMap(({ snaks }) =>
    (snaks?.P813 ?? [])
      .map((snak) => dateFromValue(snakValue(snak)))
      .filter((date): date is string => date !== null)
  );
  const dates = pointInTime.length > 0 ? pointInTime : referenceDates;
  return dates.length > 0 ? (dates.toSorted().at(-1) ?? null) : null;
};

const statementSeasonIds = (claim: Claim): string[] =>
  entityIds(claim.qualifiers?.P518);

const statementMatchesSeasonScope = (
  claim: Claim,
  seasonEntityId: string | null,
  statementOnSeries: boolean
): boolean => {
  const appliesTo = statementSeasonIds(claim);
  if (seasonEntityId === null) {
    return appliesTo.length === 0;
  }
  if (statementOnSeries) {
    return appliesTo.length === 1 && appliesTo[0] === seasonEntityId;
  }
  return (
    appliesTo.length <= 1 &&
    (appliesTo.length === 0 || appliesTo[0] === seasonEntityId)
  );
};

const snapshotsFromEntity = (
  entity: Entity,
  scope: {
    expectedImdbIds: string[];
    requiredImdbId: string | null;
    seasonEntityId: string | null;
    statementOnSeries: boolean;
  }
): RatingSnapshot[] =>
  activeClaims(entity, "P444").flatMap((claim) => {
    const issuers = entityIds(claim.qualifiers?.P447);
    if (issuers.length !== 1 || issuers[0] !== IMDB_ENTITY_ID) {
      return [];
    }
    if (
      !statementMatchesSeasonScope(
        claim,
        scope.seasonEntityId,
        scope.statementOnSeries
      )
    ) {
      return [];
    }
    const score = scoreFromValue(snakValue(claim.mainsnak));
    const count = ratingCount(claim);
    const asOf = latestDateFor(claim);
    const referenceImdbId = hasImdbReference(
      claim,
      scope.expectedImdbIds,
      scope.requiredImdbId
    );
    return score !== null && count !== null && asOf && referenceImdbId !== false
      ? [{ asOf, count, entityId: entity.id, imdbId: referenceImdbId, score }]
      : [];
  });

const selectLatestSnapshot = (
  snapshots: RatingSnapshot[]
):
  | {
      asOf: string;
      entityId: string;
      imdbId: string | null;
      rating: ImdbRating;
      status: "matched";
    }
  | { status: "ambiguous" | "missing" } => {
  if (snapshots.length === 0) {
    return { status: "missing" };
  }
  const latest = snapshots
    .map(({ asOf }) => asOf)
    .toSorted()
    .at(-1);
  if (!latest) {
    return { status: "missing" };
  }
  const newest = snapshots.filter(({ asOf }) => asOf === latest);
  const unique = new Map(
    newest.map((snapshot) => [
      `${snapshot.score}:${snapshot.count}:${snapshot.asOf}`,
      snapshot,
    ])
  );
  if (unique.size !== 1) {
    return { status: "ambiguous" };
  }
  const [snapshot] = unique.values();
  return snapshot
    ? {
        asOf: snapshot.asOf,
        entityId: snapshot.entityId,
        imdbId: snapshot.imdbId,
        rating: { count: snapshot.count, score: snapshot.score },
        status: "matched",
      }
    : { status: "missing" };
};

type IdentifierLookups = { douban: LookupResult; imdb: LookupResult };
type TargetResult =
  | { target: ResolvedTarget; status: "matched" }
  | {
      reason: "ambiguous" | "missing" | "parse-error" | "request-error";
      status: "unavailable";
    };
type RequiredReferenceResult =
  | { imdbId: string | null; status: "matched" }
  | { reason: "ambiguous" | "request-error"; status: "unavailable" };

const lookupFailureReason = (
  lookups: IdentifierLookups
): "parse-error" | "request-error" | null => {
  const statuses = new Set([lookups.imdb.status, lookups.douban.status]);
  if (statuses.has("parse-error")) {
    return "parse-error";
  }
  return statuses.has("request-error") ? "request-error" : null;
};

const lookupIdentifiers = async (
  context: ImdbFallbackContext,
  signal: AbortSignal
): Promise<IdentifierLookups> => {
  const results = await Promise.allSettled([
    context.imdbId
      ? lookupEntity("P345", context.imdbId, signal)
      : Promise.resolve({ status: "missing" as const }),
    context.subjectId
      ? lookupEntity("P4529", context.subjectId, signal)
      : Promise.resolve({ status: "missing" as const }),
  ]);
  const [imdbResult, doubanResult] = results;
  return {
    douban: lookupFromSettled(doubanResult),
    imdb: lookupFromSettled(imdbResult),
  };
};

const matchedLookups = (
  lookups: IdentifierLookups
): Extract<LookupResult, { status: "matched" }>[] =>
  [lookups.imdb, lookups.douban].filter(
    (lookup): lookup is Extract<LookupResult, { status: "matched" }> =>
      lookup.status === "matched"
  );

const resolveUniqueTarget = async (
  lookups: IdentifierLookups,
  failure: "parse-error" | "request-error" | null,
  context: ImdbFallbackContext,
  signal: AbortSignal
): Promise<TargetResult> => {
  if (
    lookups.imdb.status === "ambiguous" ||
    lookups.douban.status === "ambiguous"
  ) {
    return { reason: "ambiguous", status: "unavailable" };
  }
  const matches = matchedLookups(lookups);
  if (matches.length === 0) {
    return { reason: failure ?? "missing", status: "unavailable" };
  }
  const resolutions = await Promise.all(
    matches.map((lookup) => resolveTarget(lookup.entity, context, signal))
  );
  if (resolutions.some((resolution) => resolution.status !== "matched")) {
    return { reason: "ambiguous", status: "unavailable" };
  }
  const targets = resolutions.flatMap((resolution) => {
    if (resolution.status === "matched") {
      return [resolution.target];
    }
    return [];
  });
  const uniqueIds = new Set(targets.map(({ entity }) => entity.id));
  if (uniqueIds.size > 1) {
    return { reason: "ambiguous", status: "unavailable" };
  }
  const [target] = targets;
  return target
    ? { status: "matched", target }
    : { reason: "missing", status: "unavailable" };
};

const requiredReferenceId = (
  context: ImdbFallbackContext,
  lookups: IdentifierLookups,
  failure: "parse-error" | "request-error" | null
): RequiredReferenceResult => {
  if (
    !context.imdbId ||
    lookups.imdb.status === "matched" ||
    lookups.douban.status !== "matched"
  ) {
    return { imdbId: null, status: "matched" };
  }
  const subjectImdbIds = identifierValues(lookups.douban.entity, "P345");
  if (subjectImdbIds.length > 0 && !subjectImdbIds.includes(context.imdbId)) {
    return {
      reason: failure ? "request-error" : "ambiguous",
      status: "unavailable",
    };
  }
  return {
    imdbId: subjectImdbIds.length === 0 ? context.imdbId : null,
    status: "matched",
  };
};

const ratingSnapshotsFor = (
  context: ImdbFallbackContext,
  target: ResolvedTarget,
  requiredImdbId: string | null
): RatingSnapshot[] => {
  const sources = [{ entity: target.entity, statementOnSeries: false }];
  if (context.kind === "season" && target.series) {
    sources.push({ entity: target.series, statementOnSeries: true });
  }
  return sources.flatMap(({ entity, statementOnSeries }) =>
    snapshotsFromEntity(entity, {
      expectedImdbIds: [
        ...(context.imdbId ? [context.imdbId] : []),
        ...identifierValues(entity, "P345"),
        ...(target.series ? identifierValues(target.series, "P345") : []),
      ],
      requiredImdbId,
      seasonEntityId: context.kind === "season" ? target.entity.id : null,
      statementOnSeries,
    })
  );
};

const fallbackImdbIdFor = (
  selectedImdbId: string | null,
  target: ResolvedTarget,
  context: ImdbFallbackContext
): string | null => {
  const [entityImdbId] = identifierValues(target.entity, "P345");
  const [seriesImdbId] = target.series
    ? identifierValues(target.series, "P345")
    : [];
  return (
    selectedImdbId ?? entityImdbId ?? seriesImdbId ?? context.imdbId ?? null
  );
};

const fetchWikidataImdbFallback = async (
  context: ImdbFallbackContext,
  signal: AbortSignal
): Promise<ImdbFallbackResult> => {
  const lookups = await lookupIdentifiers(context, signal);
  const failure = lookupFailureReason(lookups);
  const targetResolution = await resolveUniqueTarget(
    lookups,
    failure,
    context,
    signal
  );
  if (targetResolution.status !== "matched") {
    return targetResolution;
  }

  const reference = requiredReferenceId(context, lookups, failure);
  if (reference.status !== "matched") {
    return reference;
  }
  const { target } = targetResolution;
  const snapshots = ratingSnapshotsFor(context, target, reference.imdbId);
  const selected = selectLatestSnapshot(snapshots);
  if (selected.status !== "matched") {
    return { reason: selected.status, status: "unavailable" };
  }

  const fallbackId = fallbackImdbIdFor(selected.imdbId, target, context);
  return {
    fallback: {
      asOf: selected.asOf,
      entityId: selected.entityId,
      imdbId: fallbackId,
      wikidataUrl: `https://www.wikidata.org/wiki/${selected.entityId}`,
    },
    rating: selected.rating,
    sourceUrl: fallbackId
      ? `https://www.imdb.com/title/${encodeURIComponent(fallbackId)}/`
      : null,
    status: "matched",
  };
};

export { fetchWikidataImdbFallback };
export type { ImdbFallbackContext, ImdbFallbackInfo, ImdbFallbackResult };
