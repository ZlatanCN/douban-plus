import { gmGetResponse } from "@/shared/utils/request";

import { readSeasonUrl } from "./urls";

const API_ORIGIN = "https://serializddesktop.onrender.com";

const requestSeasonData = async (target: URL, signal: AbortSignal) => {
  const response = await gmGetResponse(target.href, undefined, {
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

const requestSeasonApiRating = async (url: string, signal: AbortSignal) => {
  const season = readSeasonUrl(url);
  if (!season) {
    return null;
  }
  const ratingUrl = new URL(
    `/mobile/page/show/${season.seriesId}/season_v2_part_2/${season.season}`,
    API_ORIGIN
  );
  ratingUrl.searchParams.set("season_id", season.seasonId);
  const statsUrl = new URL(
    `/api/show/${season.seriesId}/${season.seasonId}/stats`,
    API_ORIGIN
  );
  try {
    const [rating, stats] = await Promise.all([
      requestSeasonData(ratingUrl, signal),
      requestSeasonData(statsUrl, signal),
    ]);
    const average: unknown = rating && Reflect.get(rating, "averageRating");
    // The website's Ratings link shows reviewCount, separately from its histogram.
    const count: unknown = stats && Reflect.get(stats, "reviewCount");
    if (
      typeof average !== "number" ||
      !(average >= 1 && average <= 10) ||
      typeof count !== "number" ||
      !Number.isSafeInteger(count) ||
      count <= 0
    ) {
      return null;
    }
    return {
      count,
      displayCount: null,
      score: Number((average / 2).toFixed(2)),
    };
  } catch {
    return null;
  }
};

export { requestSeasonApiRating };
