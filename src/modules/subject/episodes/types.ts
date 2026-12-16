type EpisodeRating = {
  score: number;
  url: string;
};

type SeasonEpisode = {
  number: number;
  title: string;
  originalTitle?: string | undefined;
  stillUrl?: string | undefined;
  imdb?: EpisodeRating | undefined;
  serializd?: EpisodeRating | undefined;
};

type EpisodeSource = "imdb" | "serializd";

type OnEpisodesUpdate = (
  source: EpisodeSource,
  episodes: readonly SeasonEpisode[]
) => void;

export type { EpisodeRating, EpisodeSource, OnEpisodesUpdate, SeasonEpisode };
