import { parseHtml } from "@/shared/utils/dom";

import { readStructuredPage, structuredTypes } from "../shared/structured-page";
import { readSeasonUrl, readSerializdUrl, SERIALIZD_ORIGIN } from "./urls";

type PageRating = { count: number | null; displayCount: null; score: number };
type ShowPage =
  | { rating: PageRating | null; status: "series"; url: string }
  | { status: "season"; url: string }
  | { status: "conflict" | "invalid" | "season-missing" };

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

const parseAggregate = (aggregate: unknown, url: string): ShowPage => {
  if (aggregate === undefined) {
    return { rating: null, status: "series", url };
  }
  if (!aggregate || typeof aggregate !== "object") {
    return { status: "invalid" };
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
    return { status: "invalid" };
  }
  if (count === 0) {
    return score === 0
      ? { rating: null, status: "series", url }
      : { status: "invalid" };
  }
  return {
    rating: {
      count: Number.isSafeInteger(count) && count > 0 ? count : null,
      displayCount: null,
      score,
    },
    status: "series",
    url,
  };
};

const findSeasonLink = (
  html: string,
  seriesId: string,
  season: number
): ShowPage => {
  const links = parseHtml(html).querySelectorAll<HTMLAnchorElement>(
    'a[href*="/season/"]'
  );
  const matches = new Set<string>();
  for (const link of links) {
    const href = link.getAttribute("href");
    if (!href) {
      continue;
    }
    const parsed = readSeasonUrl(URL.parse(href, SERIALIZD_ORIGIN)?.href);
    if (parsed?.seriesId === seriesId && parsed.season === season) {
      matches.add(parsed.url);
    }
  }
  const [url] = matches;
  if (matches.size > 1) {
    return { status: "conflict" };
  }
  return url ? { status: "season", url } : { status: "season-missing" };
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
  return season === null
    ? parseAggregate(show.aggregateRating, canonical.url)
    : findSeasonLink(html, id, season);
};

export { parseShow, readShowUrl };
