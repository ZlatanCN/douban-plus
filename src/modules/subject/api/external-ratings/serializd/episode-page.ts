import { parseHtml } from "@/shared/utils/dom";
import { gmGetResponse } from "@/shared/utils/request";

import type { SerializdSeasonEpisode } from "./season-episodes";
import type { readSeasonUrl } from "./urls";

type Season = NonNullable<ReturnType<typeof readSeasonUrl>>;

type EpisodePageData = {
  query?: {
    episodeNumber?: unknown;
    seasonId?: unknown;
    seasonNumber?: unknown;
    showId?: unknown;
  };
  props?: {
    pageProps?: {
      data?: {
        averageRating?: unknown;
        episodeNumber?: unknown;
        id?: unknown;
        seasonNumber?: unknown;
      };
    };
  };
};

const isSamePage = (
  value: string | null | undefined,
  expected: string
): boolean => {
  const url = value ? URL.parse(value) : null;
  return url?.href.replace(/\/$/u, "") === expected;
};

const readEpisodeScore = (
  { props, query }: EpisodePageData,
  season: Season,
  episode: SerializdSeasonEpisode
): number | null => {
  const data = props?.pageProps?.data;
  if (
    query?.showId !== season.seriesId ||
    query.seasonId !== season.seasonId ||
    query.seasonNumber !== String(season.season) ||
    query.episodeNumber !== String(episode.episodeNumber) ||
    data?.id !== episode.episodeId ||
    data.seasonNumber !== season.season ||
    data.episodeNumber !== episode.episodeNumber
  ) {
    return null;
  }
  const { averageRating } = data;
  return typeof averageRating === "number" &&
    averageRating >= 1 &&
    averageRating <= 10
    ? Number((averageRating / 2).toFixed(2))
    : null;
};

const readEpisodePageScore = async (
  season: Season,
  episode: SerializdSeasonEpisode,
  signal: AbortSignal
): Promise<number | null> => {
  try {
    const response = await gmGetResponse(episode.sourceUrl, undefined, {
      anonymous: true,
      signal,
      timeoutMs: 4500,
    });
    if (!isSamePage(response.finalUrl, episode.sourceUrl)) {
      return null;
    }
    const page = parseHtml(response.responseText);
    const canonical = page
      .querySelector('link[rel="canonical"]')
      ?.getAttribute("href");
    const json = page.querySelector('script[id="__NEXT_DATA__"]')?.textContent;
    if (!json || !isSamePage(canonical, episode.sourceUrl)) {
      return null;
    }
    return readEpisodeScore(
      JSON.parse(json) as EpisodePageData,
      season,
      episode
    );
  } catch {
    return null;
  }
};

const loadEpisodePageScores = async (
  season: Season,
  episodes: SerializdSeasonEpisode[],
  signal: AbortSignal
): Promise<Map<number, number>> => {
  const scores = new Map<number, number>();
  let cursor = 0;
  const load = async (): Promise<void> => {
    while (!signal.aborted && cursor < episodes.length) {
      const episode = episodes[cursor];
      cursor += 1;
      if (!episode) {
        return;
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each worker holds one request slot.
      const score = await readEpisodePageScore(season, episode, signal);
      if (score !== null) {
        scores.set(episode.episodeNumber, score);
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, episodes.length) }, load));
  return scores;
};

export { loadEpisodePageScores };
