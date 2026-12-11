import {
  fetchImdbSeasonEpisodes,
  fetchImdbSingleSeasonEpisodes,
  resolveSeasonSeries,
} from "@/modules/subject/api/external-ratings/imdb";
import type { fetchTitleInfo } from "@/modules/subject/api/external-ratings/imdb/query";
import { fetchSerializdSeasonEpisodes } from "@/modules/subject/api/external-ratings/serializd";
import type {
  EpisodeSource,
  OnEpisodesUpdate,
} from "@/modules/subject/episodes/types";

import type { ResolutionContext } from "./types";

type EpisodeRecord = {
  episodeNumber: number;
  rating: { score: number } | null;
  sourceUrl: string;
  stillUrl: string | null;
  title: string | null;
};

type GetSeasonTitleInfo = () => ReturnType<typeof fetchTitleInfo>;
type GetParentContext = () => Promise<ResolutionContext | null>;

const resolveEpisodes = async (
  context: ResolutionContext,
  signal: AbortSignal,
  publish: OnEpisodesUpdate | undefined,
  getSeasonTitleInfo: GetSeasonTitleInfo | undefined,
  getParentContext: GetParentContext
): Promise<void> => {
  const { imdbId, kind, season, seasonConflict, unsupportedEpisode } = context;
  if (!publish || kind === "movie" || seasonConflict || unsupportedEpisode) {
    return;
  }
  const load = async (
    source: EpisodeSource,
    request: Promise<EpisodeRecord[]>
  ) => {
    const episodes = await request.catch(() => []);
    if (!signal.aborted) {
      publish(
        source,
        episodes.map((episode) => ({
          [source]: episode.rating
            ? { score: episode.rating.score, url: episode.sourceUrl }
            : undefined,
          number: episode.episodeNumber,
          stillUrl: episode.stillUrl ?? undefined,
          title: episode.title ?? "",
        }))
      );
    }
  };

  let imdb: Promise<void> | undefined;
  if (kind === "series" && imdbId) {
    imdb = load("imdb", fetchImdbSingleSeasonEpisodes(imdbId, signal));
  } else if (getSeasonTitleInfo && imdbId && season !== null) {
    const loadImdb = async () => {
      const info = await getSeasonTitleInfo();
      const target =
        "response" in info ? resolveSeasonSeries(imdbId, info.response) : null;
      const parent = target ? null : await getParentContext();
      const seriesId = target?.seriesId ?? parent?.imdbId;
      return seriesId && !signal.aborted
        ? fetchImdbSeasonEpisodes(seriesId, season, signal)
        : [];
    };
    imdb = load("imdb", loadImdb());
  }
  await Promise.all([
    imdb,
    load(
      "serializd",
      fetchSerializdSeasonEpisodes(context, signal, getParentContext)
    ),
  ]);
};

export { resolveEpisodes };
