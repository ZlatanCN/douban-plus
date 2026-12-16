import { requestRatingResponse } from "../shared/request-rating-response";
import { readSeasonUrl, SERIALIZD_ORIGIN } from "./urls";

const API_ORIGIN = "https://serializddesktop.onrender.com";

type Season = NonNullable<ReturnType<typeof readSeasonUrl>>;
type SeasonAiring = "ongoing" | "complete";
type ApiSeason = { url: string; airing?: SeasonAiring };
type SeriesSeason = {
  id?: unknown;
  seasonId?: unknown;
  seasonNumber?: unknown;
  airDate?: unknown;
  episodeCount?: unknown;
};

const isPositiveInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;

const readAirDate = (value: unknown): string | null => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) {
    return null;
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value)
    ? value
    : null;
};

const readNextEpisodeAirDate = (next: object, seriesId: string) =>
  Reflect.get(next, "show_id") === Number(seriesId) &&
  isPositiveInteger(Reflect.get(next, "id")) &&
  isPositiveInteger(Reflect.get(next, "episode_number"))
    ? readAirDate(Reflect.get(next, "air_date"))
    : null;

const hasLaterAiredSeason = (
  seasons: (SeriesSeason | null)[],
  targetId: unknown,
  targetNumber: number,
  targetAirDate: string,
  lastAirDate: string
): boolean =>
  seasons.some((row) => {
    const airDate = readAirDate(row?.airDate);
    return (
      row &&
      isPositiveInteger(row.id) &&
      row.id === row.seasonId &&
      row.id !== targetId &&
      isPositiveInteger(row.seasonNumber) &&
      row.seasonNumber > targetNumber &&
      isPositiveInteger(row.episodeCount) &&
      airDate !== null &&
      airDate > targetAirDate &&
      airDate <= lastAirDate &&
      seasons.filter(
        (candidate) => candidate?.seasonNumber === row.seasonNumber
      ).length === 1 &&
      seasons.filter((candidate) => candidate?.id === row.id).length === 1
    );
  });

const readAiring = (
  show: object,
  seriesId: string,
  season: SeriesSeason,
  seasons: (SeriesSeason | null)[]
): SeasonAiring | undefined => {
  const today = new Date().toISOString().slice(0, 10);
  const seasonAirDate = readAirDate(season.airDate);
  const number = season.seasonNumber;
  if (!seasonAirDate || seasonAirDate > today || !isPositiveInteger(number)) {
    return undefined;
  }

  const status: unknown = Reflect.get(show, "status");
  const lastAirDate = readAirDate(Reflect.get(show, "lastAirDate")) ?? "";
  const lastAired = lastAirDate <= today ? lastAirDate : "";
  const next: unknown = Reflect.get(show, "nextEpisodeToAir");
  const laterSeasonAired =
    lastAired >= seasonAirDate &&
    hasLaterAiredSeason(seasons, season.id, number, seasonAirDate, lastAired);
  if (
    next &&
    typeof next === "object" &&
    Reflect.get(next, "season_number") === number
  ) {
    const airDate = readNextEpisodeAirDate(next, seriesId);
    return status === "Running" &&
      !laterSeasonAired &&
      airDate !== null &&
      airDate >= today &&
      airDate > lastAirDate
      ? "ongoing"
      : undefined;
  }
  if (
    laterSeasonAired ||
    (status === "Ended" && next === null && lastAired >= seasonAirDate)
  ) {
    return "complete";
  }
  return undefined;
};

const seasonPageUrl = (season: Season, part: 1 | 2 | 3) => {
  const url = new URL(
    `/mobile/page/show/${season.seriesId}/season_v2_part_${part}/${season.season}`,
    API_ORIGIN
  );
  url.searchParams.set("season_id", season.seasonId);
  return url;
};

const requestApiData = async (target: URL, signal: AbortSignal) => {
  const response = await requestRatingResponse(target.href, undefined, {
    anonymous: true,
    headers: {
      Accept: "application/json",
      "X-Requested-With": "serializd_vercel",
    },
    signal,
    timeoutMs: 4000,
  });
  if (response.finalUrl !== target.href) {
    return null;
  }
  const data: unknown = JSON.parse(response.responseText);
  return data && typeof data === "object" ? data : null;
};

const readScore = (average: unknown): number | null =>
  typeof average === "number" && average >= 1 && average <= 10
    ? Number((average / 2).toFixed(2))
    : null;

const readSeriesCount = (value: unknown): number | null => {
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }
  const buckets = new Set<number>();
  let count = 0;
  for (const row of value) {
    const score: unknown = row?.rating;
    const ratingCount: unknown = row?.ratingCount;
    if (
      typeof score !== "number" ||
      !Number.isInteger(score) ||
      score < 1 ||
      score > 10 ||
      buckets.has(score) ||
      typeof ratingCount !== "number" ||
      !Number.isSafeInteger(ratingCount) ||
      ratingCount < 0
    ) {
      return null;
    }
    buckets.add(score);
    count += ratingCount;
  }
  return Number.isSafeInteger(count) && count > 0 ? count : null;
};

const requestSeriesApiRating = async (
  seriesId: string,
  signal: AbortSignal
) => {
  try {
    const data = await requestApiData(
      new URL(`/mobile/page/show_v2_part_1/${seriesId}`, API_ORIGIN),
      signal
    );
    const details: unknown = data && Reflect.get(data, "showDetails");
    if (
      !data ||
      !details ||
      typeof details !== "object" ||
      Reflect.get(details, "id") !== Number(seriesId)
    ) {
      return null;
    }
    const score = readScore(Reflect.get(data, "averageRating"));
    // The whole-show page uses the sum of its rating histogram for JSON-LD ratingCount.
    const count = readSeriesCount(Reflect.get(data, "ratings"));
    return score !== null && count !== null
      ? { count, displayCount: null, score }
      : null;
  } catch {
    return null;
  }
};

const requestApiSeason = async (
  seriesId: string,
  season: number | null,
  signal: AbortSignal
): Promise<ApiSeason | null> => {
  try {
    const show = await requestApiData(
      new URL(`/api/show/${seriesId}`, API_ORIGIN),
      signal
    );
    const seasons: unknown = show && Reflect.get(show, "seasons");
    if (
      !show ||
      String(Reflect.get(show, "id")) !== seriesId ||
      !Array.isArray(seasons)
    ) {
      return null;
    }
    if (season === null && Reflect.get(show, "numSeasons") !== 1) {
      return null;
    }
    const rows = seasons as (SeriesSeason | null)[];
    const matches = rows.filter((row) =>
      season === null ? row?.seasonNumber !== 0 : row?.seasonNumber === season
    );
    const [match] = matches;
    if (matches.length !== 1 || !match) {
      return null;
    }
    const { id, seasonId, seasonNumber } = match;
    if (
      !isPositiveInteger(id) ||
      seasonId !== id ||
      !isPositiveInteger(seasonNumber)
    ) {
      return null;
    }
    const url = `${SERIALIZD_ORIGIN}/show/${seriesId}/season/${id}/${seasonNumber}`;
    const airing = readAiring(show, seriesId, match, rows);
    return airing ? { url, airing } : { url };
  } catch {
    return null;
  }
};

const requestSeasonApiRating = async (url: string, signal: AbortSignal) => {
  const season = readSeasonUrl(url);
  if (!season) {
    return null;
  }
  const ratingUrl = seasonPageUrl(season, 2);
  const statsUrl = new URL(
    `/api/show/${season.seriesId}/${season.seasonId}/stats`,
    API_ORIGIN
  );
  try {
    const [rating, stats] = await Promise.all([
      requestApiData(ratingUrl, signal),
      requestApiData(statsUrl, signal),
    ]);
    const score = readScore(rating && Reflect.get(rating, "averageRating"));
    // The website's Ratings link shows reviewCount, separately from its histogram.
    const count: unknown = stats && Reflect.get(stats, "reviewCount");
    if (
      score === null ||
      typeof count !== "number" ||
      !Number.isSafeInteger(count) ||
      count <= 0
    ) {
      return null;
    }
    return {
      count,
      displayCount: null,
      score,
    };
  } catch {
    return null;
  }
};

const requestSeasonEpisodeRows = async (
  season: Season,
  signal: AbortSignal
): Promise<unknown[]> => {
  try {
    const data = await requestApiData(seasonPageUrl(season, 1), signal);
    const details: unknown = data && Reflect.get(data, "seasonDetails");
    if (
      !details ||
      typeof details !== "object" ||
      String(Reflect.get(details, "id")) !== season.seasonId ||
      String(Reflect.get(details, "seasonId")) !== season.seasonId ||
      Reflect.get(details, "seasonNumber") !== season.season
    ) {
      return [];
    }
    const episodes: unknown = Reflect.get(details, "episodes");
    return Array.isArray(episodes) ? episodes : [];
  } catch {
    return [];
  }
};

const requestSeasonEpisodeRatings = async (
  season: Season,
  signal: AbortSignal
): Promise<unknown[]> => {
  try {
    const data = await requestApiData(seasonPageUrl(season, 3), signal);
    const ratings: unknown =
      data && Reflect.get(data, "averageRatingsForEpisodes");
    return Array.isArray(ratings) ? ratings : [];
  } catch {
    return [];
  }
};

export {
  requestApiSeason,
  requestSeasonApiRating,
  requestSeasonEpisodeRatings,
  requestSeasonEpisodeRows,
  requestSeriesApiRating,
};
export type { SeasonAiring };
