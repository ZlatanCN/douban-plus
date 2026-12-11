import {
  fetchImdbSeasonEpisodes,
  fetchImdbSingleSeasonEpisodes,
  resolveSeasonSeries,
} from "@/modules/subject/api/external-ratings/imdb";
import type { fetchTitleInfo } from "@/modules/subject/api/external-ratings/imdb/query";
import { fetchSerializdSeasonEpisodes } from "@/modules/subject/api/external-ratings/serializd";
import {
  discardConflictingSnapshot,
  displayEpisodes,
  episodeSnapshotNeedsRefresh,
  readEpisodeSnapshot,
  writeEpisodeSnapshot,
} from "@/modules/subject/episodes/snapshot";
import type {
  EpisodeBatch,
  EpisodeScope,
  SeasonIdentity,
} from "@/modules/subject/episodes/snapshot";
import type {
  EpisodeSource,
  OnEpisodesUpdate,
} from "@/modules/subject/episodes/types";

import type { ResolutionContext } from "./types";

type EpisodeResolution = { scope: EpisodeScope; publish: OnEpisodesUpdate };
type GetSeasonTitleInfo = () => ReturnType<typeof fetchTitleInfo>;
type GetParentContext = () => Promise<ResolutionContext | null>;

const resolveEpisodes = async (
  context: ResolutionContext,
  signal: AbortSignal,
  resolution: EpisodeResolution | undefined,
  getSeasonTitleInfo: GetSeasonTitleInfo | undefined,
  getParentContext: GetParentContext
): Promise<void> => {
  const { imdbId, kind, season, seasonConflict, unsupportedEpisode } = context;
  if (!resolution || kind === "movie" || seasonConflict || unsupportedEpisode) {
    return;
  }
  const { scope, publish } = resolution;
  const serializdSnapshot = readEpisodeSnapshot(scope, "serializd");
  const load = async (
    source: EpisodeSource,
    request: (
      onIdentity: (identity: SeasonIdentity | null) => void
    ) => Promise<EpisodeBatch | null>
  ) => {
    const cached =
      source === "serializd"
        ? serializdSnapshot
        : readEpisodeSnapshot(scope, source);
    if (
      signal.aborted ||
      (cached &&
        !episodeSnapshotNeedsRefresh(
          scope,
          cached,
          serializdSnapshot?.value.airing
        ))
    ) {
      return;
    }
    const startedAt = Date.now();
    try {
      let verifiedIdentity: SeasonIdentity | null | undefined;
      const batch = await request((identity) => {
        verifiedIdentity = identity;
      });
      if (signal.aborted) {
        return;
      }
      if (!batch) {
        if (
          verifiedIdentity !== undefined &&
          (await discardConflictingSnapshot(
            scope,
            source,
            verifiedIdentity,
            startedAt,
            signal
          )) &&
          !signal.aborted
        ) {
          publish(source, []);
        }
        return;
      }
      const snapshot = await writeEpisodeSnapshot(
        scope,
        source,
        batch,
        startedAt,
        signal
      );
      if (snapshot && !signal.aborted) {
        publish(source, displayEpisodes(snapshot, source));
      }
    } catch {
      // Retain any ratings and metadata already displayed from a verified snapshot.
    }
  };

  let imdb: Promise<void> | undefined;
  if (kind === "series" && imdbId) {
    imdb = load("imdb", () => fetchImdbSingleSeasonEpisodes(imdbId, signal));
  } else if (getSeasonTitleInfo && imdbId && season !== null) {
    imdb = load("imdb", async (onIdentity) => {
      const info = await getSeasonTitleInfo();
      const target =
        "response" in info ? resolveSeasonSeries(imdbId, info.response) : null;
      const parent = target ? null : await getParentContext();
      const seriesId = target?.seriesId ?? parent?.imdbId;
      if (!seriesId || signal.aborted) {
        return null;
      }
      onIdentity({ seriesId, season });
      return fetchImdbSeasonEpisodes(seriesId, season, signal);
    });
  }
  await Promise.all([
    imdb,
    load("serializd", (onIdentity) =>
      fetchSerializdSeasonEpisodes(
        context,
        signal,
        getParentContext,
        onIdentity
      )
    ),
  ]);
};

export { resolveEpisodes };
export type { EpisodeResolution };
