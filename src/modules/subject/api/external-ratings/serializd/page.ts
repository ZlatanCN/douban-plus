import { parseHtml } from "@/shared/utils/dom";

import { readStructuredPage, structuredTypes } from "../shared/structured-page";
import { readSeasonUrl, readSerializdUrl, SERIALIZD_ORIGIN } from "./urls";

type PageRating = { count: number | null; displayCount: null; score: number };
type SeasonLink =
  | { status: "season"; url: string }
  | { status: "conflict" | "season-missing" };
type ShowPage =
  | {
      rating: PageRating | null | "invalid";
      seasonUrl: string | null;
      status: "series";
      url: string;
    }
  | SeasonLink
  | { status: "invalid" };
type RawSeason = { id?: number; seasonId?: number; seasonNumber: number };
type RawShowPage = {
  props?: {
    pageProps?: {
      data?: {
        showDetails?: { id?: unknown; numSeasons?: unknown; seasons?: unknown };
      };
    };
  };
};

const readShowUrl = (value: unknown) => {
  const url = readSerializdUrl(value);
  const id = url?.pathname.match(/^\/show\/(?:[^/]+-)?(?<id>[1-9]\d*)\/?$/u)
    ?.groups?.id;
  return url && id ? { id, url: url.href.replace(/\/$/u, "") } : null;
};

const readNumber = (value: unknown): number => {
  if (typeof value === "number") {
    return value;
  }
  return typeof value === "string" && /^\d+(?:\.\d+)?$/u.test(value)
    ? Number(value)
    : Number.NaN;
};

const parseAggregate = (aggregate: unknown): PageRating | null | "invalid" => {
  if (aggregate === undefined) {
    return null;
  }
  if (!aggregate || typeof aggregate !== "object") {
    return "invalid";
  }
  const score = readNumber(Reflect.get(aggregate, "ratingValue"));
  const bestRating: unknown = Reflect.get(aggregate, "bestRating");
  const count = readNumber(Reflect.get(aggregate, "ratingCount"));
  if (
    !Number.isFinite(score) ||
    score < 0 ||
    score > 5 ||
    (bestRating !== undefined && readNumber(bestRating) !== 5)
  ) {
    return "invalid";
  }
  if (count === 0) {
    return score === 0 ? null : "invalid";
  }
  return {
    count: Number.isSafeInteger(count) && count > 0 ? count : null,
    displayCount: null,
    score,
  };
};

const findSeasonLink = (
  doc: Document,
  seriesId: string,
  season: number | null
): SeasonLink => {
  const links = doc.querySelectorAll<HTMLAnchorElement>('a[href*="/season/"]');
  const matches = new Set<string>();
  for (const link of links) {
    const href = link.getAttribute("href");
    if (!href) {
      continue;
    }
    const parsed = readSeasonUrl(URL.parse(href, SERIALIZD_ORIGIN)?.href);
    if (
      parsed?.seriesId === seriesId &&
      (season === null || parsed.season === season)
    ) {
      matches.add(parsed.url);
    }
  }
  const [url] = matches;
  if (matches.size > 1) {
    return { status: "conflict" };
  }
  return url ? { status: "season", url } : { status: "season-missing" };
};

const readShowDetails = (doc: Document) => {
  const scripts = doc.querySelectorAll('script[id="__NEXT_DATA__"]');
  const json = scripts.length === 1 ? scripts[0]?.textContent : null;
  if (!json) {
    return null;
  }
  try {
    const raw = JSON.parse(json) as RawShowPage | null;
    return raw?.props?.pageProps?.data?.showDetails ?? null;
  } catch {
    return null;
  }
};

const findSingleSeasonUrl = (
  doc: Document,
  seriesId: string
): string | null => {
  const details = readShowDetails(doc);
  if (
    details?.numSeasons !== 1 ||
    (details.id !== undefined &&
      details.id !== seriesId &&
      details.id !== Number(seriesId)) ||
    !Array.isArray(details.seasons)
  ) {
    return null;
  }
  const regularSeasons = (details.seasons as (RawSeason | null)[]).filter(
    (row) => row?.seasonNumber !== 0
  );
  const [season] = regularSeasons;
  if (
    regularSeasons.length !== 1 ||
    !season ||
    !Number.isSafeInteger(season.seasonNumber) ||
    season.seasonNumber < 1 ||
    !Number.isSafeInteger(season.id) ||
    season.id !== season.seasonId
  ) {
    return null;
  }
  const link = findSeasonLink(doc, seriesId, null);
  const url = link.status === "season" ? readSeasonUrl(link.url) : null;
  return url &&
    url.season === season.seasonNumber &&
    url.seasonId === String(season.id)
    ? url.url
    : null;
};

const parseShow = (
  html: string,
  finalUrl: string,
  id: string,
  season: number | null
): ShowPage => {
  if (readShowUrl(finalUrl)?.id !== id) {
    return { status: "conflict" };
  }
  const { canonicalUrl, jsonLd } = readStructuredPage(html);
  const canonical = readShowUrl(canonicalUrl);
  const series = jsonLd.filter((value) =>
    structuredTypes(value).includes("TVSeries")
  );
  const [show] = series;
  if (!canonical || !show || series.length !== 1) {
    return { status: "invalid" };
  }
  const sameAs = Array.isArray(show.sameAs) ? show.sameAs : [show.sameAs];
  if (
    canonical.id !== id ||
    readShowUrl(show.url)?.url !== canonical.url ||
    !sameAs.includes(`https://www.themoviedb.org/tv/${id}`)
  ) {
    return { status: "conflict" };
  }
  const doc = parseHtml(html);
  return season === null
    ? {
        rating: parseAggregate(show.aggregateRating),
        seasonUrl: findSingleSeasonUrl(doc, id),
        status: "series",
        url: canonical.url,
      }
    : findSeasonLink(doc, id, season);
};

export { parseShow, readShowUrl };
