import { requestRatingResponse } from "@/modules/subject/api/external-ratings/shared/request-rating-response";
import { parseHtml } from "@/shared/utils/dom";

import { requestSeasonEpisodeRatings, requestSeasonEpisodeRows } from "./api";
import { loadEpisodePageScores } from "./episode-page";
import { readSeasonUrl, sameSeason, SERIALIZD_ORIGIN } from "./urls";

type Season = NonNullable<ReturnType<typeof readSeasonUrl>>;
type SerializdSeasonEpisode = {
  episodeId: number;
  episodeNumber: number;
  rating: { score: number } | null;
  sourceUrl: string;
  stillUrl: string | null;
  title: string | null;
};

type RawEpisode = {
  episodeId?: unknown;
  episodeNumber?: unknown;
  name?: unknown;
  seasonNumber?: unknown;
  stillPath?: unknown;
};
type RawSeasonIdentity = {
  seasonId?: unknown;
  seasonNumber?: unknown;
  showId?: unknown;
};
type RawSeasonPage = {
  props?: {
    pageProps?: RawSeasonIdentity & {
      data?: {
        seasonDetails?: {
          episodes?: unknown;
          id?: unknown;
          seasonId?: unknown;
          seasonNumber?: unknown;
        };
      };
      showDetails?: { id?: unknown };
    };
  };
  query?: RawSeasonIdentity;
};

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

const matchesId = (value: unknown, id: string): boolean =>
  value === id || (isPositiveInteger(value) && String(value) === id);

const matchesSeason = (
  identity: RawSeasonIdentity | undefined,
  season: Season
): boolean =>
  Boolean(
    identity &&
    matchesId(identity.showId, season.seriesId) &&
    matchesId(identity.seasonId, season.seasonId) &&
    matchesId(identity.seasonNumber, String(season.season))
  );

const readSeasonEpisodeRows = (
  raw: RawSeasonPage | null,
  season: Season
): unknown[] => {
  const query = raw?.query;
  const props = raw?.props?.pageProps;
  const details = props?.data?.seasonDetails;
  return Array.isArray(details?.episodes) &&
    matchesSeason(query, season) &&
    matchesSeason(props, season) &&
    matchesId(props?.showDetails?.id, season.seriesId) &&
    matchesId(details.id, season.seasonId) &&
    matchesId(details.seasonId, season.seasonId) &&
    details.seasonNumber === season.season
    ? details.episodes
    : [];
};

const readEpisodeRows = (html: string, season: Season): unknown[] => {
  const doc = parseHtml(html);
  const canonical = doc.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  const scripts = doc.querySelectorAll<HTMLScriptElement>(
    'script[id="__NEXT_DATA__"]'
  );
  const json = scripts.length === 1 ? scripts[0]?.textContent : null;
  if (!json || !sameSeason(canonical?.getAttribute("href"), season.url)) {
    return [];
  }
  return readSeasonEpisodeRows(
    JSON.parse(json) as RawSeasonPage | null,
    season
  );
};

const readStillUrl = (value: unknown): string | null =>
  typeof value === "string" &&
  /^\/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$/iu.test(value)
    ? `https://image.tmdb.org/t/p/w500${value}`
    : null;

const readEpisodes = (
  rows: unknown[],
  season: Season
): Map<number, SerializdSeasonEpisode> => {
  const episodes = new Map<number, SerializdSeasonEpisode>();
  const ids = new Set<number>();
  for (const row of rows) {
    const episode = row as RawEpisode | null;
    if (!episode || typeof episode !== "object") {
      return new Map();
    }
    const { episodeId, episodeNumber, name, seasonNumber, stillPath } = episode;
    if (
      seasonNumber !== season.season ||
      !isPositiveInteger(episodeNumber) ||
      !isPositiveInteger(episodeId) ||
      ids.has(episodeId) ||
      episodes.has(episodeNumber)
    ) {
      return new Map();
    }
    ids.add(episodeId);
    episodes.set(episodeNumber, {
      episodeId,
      episodeNumber,
      rating: null,
      sourceUrl: `${season.url}/episode/${episodeNumber}`,
      stillUrl: readStillUrl(stillPath),
      title: typeof name === "string" ? name.trim() || null : null,
    });
  }
  return episodes;
};

const readEpisodeScores = (
  rows: unknown[],
  episodes: Map<number, SerializdSeasonEpisode>
): Map<number, number> => {
  const scores = new Map<number, number>();
  const seen = new Set<number>();
  for (const row of rows) {
    const rating = row as {
      averageRating?: unknown;
      episodeNumber?: unknown;
    } | null;
    const number = rating?.episodeNumber;
    if (
      !isPositiveInteger(number) ||
      !episodes.has(number) ||
      seen.has(number)
    ) {
      return new Map();
    }
    seen.add(number);
    const score = rating?.averageRating;
    if (typeof score === "number" && score >= 1 && score <= 10) {
      scores.set(number, Number((score / 2).toFixed(2)));
    }
  }
  return scores;
};

const requestEpisodePageRows = async (season: Season, signal: AbortSignal) => {
  const numericUrl = `${SERIALIZD_ORIGIN}/show/${season.seriesId}/season/${season.seasonId}/${season.season}`;
  const response = await requestRatingResponse(numericUrl, undefined, {
    signal,
    timeoutMs: 18_000,
  });
  return signal.aborted || !sameSeason(response.finalUrl, numericUrl)
    ? []
    : readEpisodeRows(response.responseText, season);
};

const requestVerifiedSeasonEpisodes = async (
  sourceUrl: string,
  signal: AbortSignal
): Promise<SerializdSeasonEpisode[]> => {
  const season = readSeasonUrl(sourceUrl);
  if (!season || signal.aborted) {
    return [];
  }
  const [apiRows, rows] = await Promise.all([
    requestSeasonEpisodeRows(season, signal),
    requestSeasonEpisodeRatings(season, signal),
  ]);
  if (signal.aborted) {
    return [];
  }
  const apiEpisodes = readEpisodes(apiRows, season);
  const episodes =
    apiEpisodes.size > 0
      ? apiEpisodes
      : readEpisodes(await requestEpisodePageRows(season, signal), season);
  if (episodes.size === 0) {
    return [];
  }
  const scores = readEpisodeScores(rows, episodes);
  const verifiedScores =
    scores.size > 0
      ? scores
      : await loadEpisodePageScores(season, [...episodes.values()], signal);
  if (signal.aborted) {
    return [];
  }
  return [...episodes.values()]
    .map((episode): SerializdSeasonEpisode => {
      const score = verifiedScores.get(episode.episodeNumber);
      return score === undefined ? episode : { ...episode, rating: { score } };
    })
    .toSorted((a, b) => a.episodeNumber - b.episodeNumber);
};

export { requestVerifiedSeasonEpisodes };
export type { SerializdSeasonEpisode };
