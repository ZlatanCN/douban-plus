import { requestRatingResponse } from "../shared/request-rating-response";
import { readSeasonUrl, SERIALIZD_ORIGIN } from "./urls";

const API_ORIGIN = "https://serializddesktop.onrender.com";

type Season = NonNullable<ReturnType<typeof readSeasonUrl>>;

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

const requestApiSeasonUrl = async (
  seriesId: string,
  season: number | null,
  signal: AbortSignal
): Promise<string | null> => {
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
    const matches = seasons.filter((row: unknown) => {
      const number: unknown =
        row && typeof row === "object"
          ? Reflect.get(row, "seasonNumber")
          : undefined;
      return season === null ? number !== 0 : number === season;
    });
    const [match] = matches;
    const id: unknown = match?.id;
    const number: unknown = match?.seasonNumber;
    return matches.length === 1 &&
      typeof id === "number" &&
      Number.isSafeInteger(id) &&
      id > 0 &&
      typeof number === "number" &&
      Number.isSafeInteger(number) &&
      number > 0 &&
      match.seasonId === id
      ? `${SERIALIZD_ORIGIN}/show/${seriesId}/season/${id}/${number}`
      : null;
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
  requestApiSeasonUrl,
  requestSeasonApiRating,
  requestSeasonEpisodeRatings,
  requestSeasonEpisodeRows,
  requestSeriesApiRating,
};
