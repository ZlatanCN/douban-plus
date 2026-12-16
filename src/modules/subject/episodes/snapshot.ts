import type { ImdbRating } from "@/modules/subject/domain";
import type { ResolutionContext } from "@/modules/subject/resolve/types";
import { createSnapshotCache } from "@/shared/utils/snapshot-cache";

import type { EpisodeSource, SeasonEpisode } from "./types";

const DAY = 24 * 60 * 60 * 1000;
const RETENTION = 30 * DAY;
const COMPLETE_FRESHNESS = 7 * DAY;
const ACTIVE_FRESHNESS = DAY / 4;

type Airing = "ongoing" | "complete";
type SeasonIdentity = { seriesId: string; season: number; seasonId?: string };
type ProviderEpisode = {
  episodeId: string | number;
  episodeNumber: number;
  rating: { score: number; count?: number } | null;
  sourceUrl: string;
  stillUrl: string | null;
  title: string | null;
};
type EpisodeBatch = {
  identity: SeasonIdentity;
  episodes: ProviderEpisode[];
  airing?: Airing;
  seasonRating?: ImdbRating;
};
type Timed<T> = { value: T; at: number };
type EpisodeRow = {
  id: string;
  number: number;
  seenAt: number;
  url: string;
  score: Timed<number> | null;
  still: Timed<string> | null;
  title: Timed<string> | null;
};
type EpisodeSnapshot = {
  identity: SeasonIdentity;
  nativeNumbers: readonly number[];
  airing?: Airing;
  seasonRating?: ImdbRating;
  rows: EpisodeRow[];
};
type EpisodeScope = {
  key: string;
  season: number | null;
  expectedImdbSeriesId: string | null;
  nativeNumbers: readonly number[];
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === "object" && !Array.isArray(value));
const isPositiveInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const isTimestamp = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const isRetained = (value: number, now: number): boolean =>
  value <= now && now - value <= RETENTION;
const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0 && value.length <= 512;
const isPositiveId = (value: unknown): value is string =>
  typeof value === "string" && /^[1-9]\d*$/u.test(value);
const isImdbId = (value: unknown): value is string =>
  typeof value === "string" && /^tt\d+$/u.test(value);
const isScore = (value: unknown): value is number =>
  typeof value === "number" && value >= 0 && value <= 10;

const isTimed = (
  value: unknown,
  validate: (input: unknown) => boolean
): boolean =>
  value === null ||
  (isObject(value) && isTimestamp(value.at) && validate(value.value));

const isStill = (value: unknown): value is string => {
  if (typeof value !== "string" || value.length > 2048) {
    return false;
  }
  const url = URL.parse(value);
  return Boolean(
    url &&
    !url.username &&
    !url.password &&
    ((url.origin === "https://m.media-amazon.com" &&
      url.pathname.startsWith("/images/")) ||
      (url.origin === "https://image.tmdb.org" &&
        url.pathname.startsWith("/t/p/")))
  );
};

const isSourceUrl = (
  value: unknown,
  source: EpisodeSource,
  identity: SeasonIdentity,
  id: string,
  number: number
): value is string => {
  if (typeof value !== "string" || value.length > 1024) {
    return false;
  }
  const url = URL.parse(value);
  if (!url || url.username || url.password || url.search || url.hash) {
    return false;
  }
  if (source === "imdb") {
    return (
      url.origin === "https://www.imdb.com" && url.pathname === `/title/${id}/`
    );
  }
  const [show, series, seasonLabel, seasonId, season, episode, index] =
    url.pathname.slice(1).split("/");
  return (
    url.origin === "https://www.serializd.com" &&
    show === "show" &&
    (series === identity.seriesId ||
      series?.endsWith(`-${identity.seriesId}`) === true) &&
    seasonLabel === "season" &&
    seasonId === identity.seasonId &&
    season === String(identity.season) &&
    episode === "episode" &&
    index === String(number) &&
    url.pathname.split("/").length === 8
  );
};

const isEpisodeSnapshot = (value: unknown): value is EpisodeSnapshot =>
  isObject(value) &&
  isObject(value.identity) &&
  isPositiveInteger(value.identity.season) &&
  (isImdbId(value.identity.seriesId) ||
    isPositiveId(value.identity.seriesId)) &&
  (value.identity.seasonId === undefined ||
    isPositiveId(value.identity.seasonId)) &&
  (value.airing === undefined ||
    value.airing === "complete" ||
    value.airing === "ongoing") &&
  (value.seasonRating === undefined ||
    (isObject(value.seasonRating) &&
      isScore(value.seasonRating.score) &&
      isPositiveInteger(value.seasonRating.count))) &&
  Array.isArray(value.nativeNumbers) &&
  value.nativeNumbers.every(isPositiveInteger) &&
  Array.isArray(value.rows) &&
  value.rows.length > 0 &&
  value.rows.every(
    (row: unknown) =>
      isObject(row) &&
      (isImdbId(row.id) || isPositiveId(row.id)) &&
      isPositiveInteger(row.number) &&
      isTimestamp(row.seenAt) &&
      typeof row.url === "string" &&
      isTimed(row.score, isScore) &&
      isTimed(row.still, isStill) &&
      isTimed(row.title, isText)
  );

const snapshots = createSnapshotCache<EpisodeSnapshot>({
  namespace: "subject-episodes",
  version: 1,
  retentionMs: RETENTION,
  maxEntries: 96,
  maxBytes: 1024 * 1024,
  isValue: isEpisodeSnapshot,
});

const episodeScope = (
  context: ResolutionContext,
  nativeNumbers: readonly number[]
): EpisodeScope => ({
  key: JSON.stringify([
    context.subjectId,
    context.kind,
    context.season,
    context.imdbId,
  ]),
  season: context.season,
  expectedImdbSeriesId: context.kind === "series" ? context.imdbId : null,
  nativeNumbers,
});

const snapshotKey = (scope: EpisodeScope, source: EpisodeSource) =>
  `${source}:${scope.key}`;

const matchesScope = (
  scope: EpisodeScope,
  source: EpisodeSource,
  identity: SeasonIdentity
): boolean =>
  (scope.season === null || scope.season === identity.season) &&
  (source === "serializd" ||
    scope.expectedImdbSeriesId === null ||
    scope.expectedImdbSeriesId === identity.seriesId);

const readEpisodeSnapshot = (scope: EpisodeScope, source: EpisodeSource) => {
  const snapshot = snapshots.get(snapshotKey(scope, source));
  if (!snapshot) {
    return;
  }
  const { identity, rows } = snapshot.value;
  const imdb = source === "imdb";
  if (
    !matchesScope(scope, source, identity) ||
    (imdb
      ? !isImdbId(identity.seriesId) || identity.seasonId !== undefined
      : !isPositiveId(identity.seriesId) ||
        !isPositiveId(identity.seasonId) ||
        snapshot.value.seasonRating !== undefined) ||
    new Set(rows.map(({ number }) => number)).size !== rows.length ||
    new Set(rows.map(({ id }) => id)).size !== rows.length ||
    rows.some(
      ({ id, number, url, score }) =>
        !(imdb ? isImdbId(id) : isPositiveId(id)) ||
        !isSourceUrl(url, source, identity, id, number) ||
        (!imdb && score !== null && score.value > 5)
    )
  ) {
    return;
  }
  return snapshot;
};

const episodeSnapshotNeedsRefresh = (
  scope: EpisodeScope,
  snapshot: NonNullable<ReturnType<typeof readEpisodeSnapshot>>,
  airing: Airing | undefined,
  now = Date.now()
): boolean => {
  const { checkedAt, value } = snapshot;
  const status = value.airing ?? airing;
  const observed = new Set(value.nativeNumbers);
  let freshness = status === "complete" ? COMPLETE_FRESHNESS : DAY;
  if (status === "ongoing") {
    freshness = ACTIVE_FRESHNESS;
  }
  return (
    now - checkedAt >= freshness ||
    scope.nativeNumbers.some((number) => !observed.has(number))
  );
};

const readFreshImdbSeasonRating = (
  scope: EpisodeScope,
  seriesId: string,
  season: number
) => {
  const snapshot = readEpisodeSnapshot(scope, "imdb");
  if (
    !snapshot?.value.seasonRating ||
    snapshot.value.identity.seriesId !== seriesId ||
    snapshot.value.identity.season !== season ||
    episodeSnapshotNeedsRefresh(
      scope,
      snapshot,
      readEpisodeSnapshot(scope, "serializd")?.value.airing
    )
  ) {
    return;
  }
  return { checkedAt: snapshot.checkedAt, rating: snapshot.value.seasonRating };
};

const currentField = <T>(
  value: T | null,
  old: Timed<T> | null | undefined,
  now: number
): Timed<T> | null => {
  if (value !== null) {
    return { at: now, value };
  }
  return old && isRetained(old.at, now) ? old : null;
};

const sameIdentity = (
  left: SeasonIdentity | undefined,
  right: SeasonIdentity
): boolean =>
  left?.seriesId === right.seriesId &&
  left.season === right.season &&
  left.seasonId === right.seasonId;

const mergeEpisodeSnapshot = (
  scope: EpisodeScope,
  source: EpisodeSource,
  batch: EpisodeBatch,
  previous: EpisodeSnapshot | undefined,
  now: number
): EpisodeSnapshot | null => {
  const { identity } = batch;
  if (batch.episodes.length === 0 || !matchesScope(scope, source, identity)) {
    return null;
  }
  const old = sameIdentity(previous?.identity, identity) ? previous : undefined;
  const oldById = new Map(old?.rows.map((row) => [row.id, row]));
  const rows = batch.episodes.map((episode): EpisodeRow => {
    const id = String(episode.episodeId);
    const older = oldById.get(id);
    return {
      id,
      number: episode.episodeNumber,
      seenAt: now,
      score: currentField(episode.rating?.score ?? null, older?.score, now),
      still: currentField(
        isStill(episode.stillUrl) ? episode.stillUrl : null,
        older?.still,
        now
      ),
      title: currentField(
        isText(episode.title) ? episode.title : null,
        older?.title,
        now
      ),
      url: episode.sourceUrl,
    };
  });
  const ids = new Set(rows.map(({ id }) => id));
  const numbers = new Set(rows.map(({ number }) => number));
  if (
    ids.size !== rows.length ||
    numbers.size !== rows.length ||
    rows.some(
      ({ id, number, url }) => !isSourceUrl(url, source, identity, id, number)
    )
  ) {
    return null;
  }
  // Serializd does not provide an independent completeness count for the roster.
  if (source === "serializd" && rows.length > 0) {
    rows.push(
      ...(old?.rows ?? []).filter(
        (row) =>
          !ids.has(row.id) &&
          !numbers.has(row.number) &&
          isRetained(row.seenAt, now)
      )
    );
  }
  return {
    identity,
    ...(batch.airing ? { airing: batch.airing } : {}),
    ...(source === "imdb" && batch.seasonRating
      ? { seasonRating: batch.seasonRating }
      : {}),
    nativeNumbers: scope.nativeNumbers,
    rows,
  };
};

const withSnapshotLock = <T>(signal: AbortSignal, task: () => T): Promise<T> =>
  typeof navigator.locks?.request === "function"
    ? navigator.locks.request("douban-plus:subject-episodes", { signal }, task)
    : Promise.resolve(task());

const discardConflictingSnapshot = (
  scope: EpisodeScope,
  source: EpisodeSource,
  identity: SeasonIdentity | null,
  startedAt: number,
  signal: AbortSignal
): Promise<boolean> =>
  withSnapshotLock(signal, () => {
    const current = readEpisodeSnapshot(scope, source);
    if (
      signal.aborted ||
      !current ||
      current.checkedAt > startedAt ||
      (identity && sameIdentity(current.value.identity, identity))
    ) {
      return false;
    }
    snapshots.delete(snapshotKey(scope, source));
    return true;
  });

const writeEpisodeSnapshot = (
  scope: EpisodeScope,
  source: EpisodeSource,
  batch: EpisodeBatch,
  checkedAt: number,
  signal: AbortSignal
): Promise<EpisodeSnapshot | undefined> => {
  const key = snapshotKey(scope, source);
  const write = () => {
    if (signal.aborted) {
      return;
    }
    const latest = readEpisodeSnapshot(scope, source);
    if (latest && latest.checkedAt > checkedAt) {
      return latest.value;
    }
    const value = mergeEpisodeSnapshot(
      scope,
      source,
      batch,
      latest?.value,
      checkedAt
    );
    if (value) {
      snapshots.set(key, value, checkedAt);
    }
    return value ?? undefined;
  };
  // The lock covers the read–merge–write, including writes from other tabs.
  return withSnapshotLock(signal, write);
};

const displayEpisodes = (
  snapshot: EpisodeSnapshot,
  source: EpisodeSource,
  now = Date.now()
): SeasonEpisode[] =>
  snapshot.rows
    .filter(({ seenAt }) => isRetained(seenAt, now))
    .map((row) => {
      const score =
        row.score && isRetained(row.score.at, now)
          ? row.score.value
          : undefined;
      return {
        [source]: score === undefined ? undefined : { score, url: row.url },
        number: row.number,
        stillUrl:
          row.still && isRetained(row.still.at, now)
            ? row.still.value
            : undefined,
        title:
          row.title && isRetained(row.title.at, now) ? row.title.value : "",
      };
    });

export {
  discardConflictingSnapshot,
  displayEpisodes,
  episodeScope,
  episodeSnapshotNeedsRefresh,
  readEpisodeSnapshot,
  readFreshImdbSeasonRating,
  writeEpisodeSnapshot,
};
export type { EpisodeBatch, EpisodeScope, SeasonIdentity };
