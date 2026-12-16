const SERIALIZD_ORIGIN = "https://www.serializd.com";
const SEASON_RATING_HASH = "#douban-plus-season-rating";

const readSerializdUrl = (value: unknown): URL | null => {
  if (typeof value !== "string") {
    return null;
  }
  try {
    const url = new URL(value);
    return url.origin === SERIALIZD_ORIGIN &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash
      ? url
      : null;
  } catch {
    return null;
  }
};

const readSeasonUrl = (value: unknown) => {
  const url = readSerializdUrl(value);
  const match = url?.pathname.match(
    /^\/show\/(?:[^/]+-)?(?<seriesId>[1-9]\d*)\/season\/(?<seasonId>[1-9]\d*)\/(?<season>[1-9]\d*)\/?$/u
  );
  const { seriesId, seasonId, season } = match?.groups ?? {};
  return url && seriesId && seasonId && season
    ? {
        season: Number(season),
        seasonId,
        seriesId,
        url: url.href.replace(/\/$/u, ""),
      }
    : null;
};

const sameSeason = (left: unknown, right: unknown): boolean => {
  const a = readSeasonUrl(left);
  const b = readSeasonUrl(right);
  return Boolean(
    a &&
    b &&
    a.seriesId === b.seriesId &&
    a.seasonId === b.seasonId &&
    a.season === b.season
  );
};

export {
  readSeasonUrl,
  readSerializdUrl,
  sameSeason,
  SEASON_RATING_HASH,
  SERIALIZD_ORIGIN,
};
