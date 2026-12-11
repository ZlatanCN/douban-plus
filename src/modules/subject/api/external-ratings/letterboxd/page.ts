import { requestRatingResponse } from "@/modules/subject/api/external-ratings/shared/request-rating-response";
import { parseHtml } from "@/shared/utils/dom";

import { structuredTypes } from "../shared/structured-page";

const LETTERBOXD_ORIGIN = "https://letterboxd.com";
const REQUEST_TIMEOUT = 8000;

type LetterboxdPageResponse = {
  html: string;
  slug: string;
  url: string;
};

type LetterboxdImdbLookupResponse =
  | ({ status: "loaded" } & LetterboxdPageResponse)
  | { status: "not-found" };

type ParsedLetterboxdPage = {
  canonicalSlug: string;
  directors: string[];
  imdbIds: string[];
  rating:
    | { count: number | null; score: number; status: "matched" }
    | { reason: string; status: "invalid" }
    | { status: "no-rating" };
  releaseYear: string | null;
  sourceUrl: string;
  title: string | null;
};

type ParseLetterboxdResult =
  | { page: ParsedLetterboxdPage; status: "parsed" }
  | { reason: string; status: "invalid-page" };

const readLetterboxdFilmSlug = (value: string): string | null => {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "letterboxd.com" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    ) {
      return null;
    }
    const match = url.pathname.match(/^\/film\/(?<slug>[^/]+)\/?$/u);
    const slug = match?.groups?.slug ?? "";
    return /^[a-z0-9][a-z0-9._-]*$/iu.test(slug) ? slug.toLowerCase() : null;
  } catch {
    return null;
  }
};

const isLetterboxdImdbNotFoundPage = (
  finalUrl: string,
  imdbId: string,
  html: string
): boolean => {
  try {
    const url = new URL(finalUrl);
    if (
      url.protocol !== "https:" ||
      url.hostname !== "letterboxd.com" ||
      url.pathname.toLowerCase() !== `/imdb/${imdbId.toLowerCase()}/`
    ) {
      return false;
    }
    return /IMDb ID Not found/iu.test(html);
  } catch {
    return false;
  }
};

const isChallengeResponse = (status: number, html: string): boolean =>
  status === 403 ||
  status === 429 ||
  status >= 500 ||
  /<title>\s*Just a moment\.\.\.\s*<\/title>/iu.test(html);

const canonicalFilmUrl = (slug: string): string =>
  `${LETTERBOXD_ORIGIN}/film/${slug}/`;

const requestLetterboxdFilmPage = async (
  slug: string,
  signal: AbortSignal
): Promise<LetterboxdPageResponse> => {
  const url = canonicalFilmUrl(slug);
  if (readLetterboxdFilmSlug(url) !== slug) {
    throw new Error("Letterboxd target was not a supported film page");
  }
  const response = await requestRatingResponse(url, `${LETTERBOXD_ORIGIN}/`, {
    signal,
    timeoutMs: REQUEST_TIMEOUT,
  });
  if (
    response.status < 200 ||
    response.status >= 400 ||
    isChallengeResponse(response.status, response.responseText)
  ) {
    throw new Error("Letterboxd request failed");
  }
  const finalSlug = readLetterboxdFilmSlug(response.finalUrl);
  if (!finalSlug) {
    throw new Error("Letterboxd response did not land on a film page");
  }
  return {
    html: response.responseText,
    slug: finalSlug,
    url: canonicalFilmUrl(finalSlug),
  };
};

const requestLetterboxdByImdb = async (
  imdbId: string,
  signal: AbortSignal
): Promise<LetterboxdImdbLookupResponse> => {
  if (!/^tt\d{7,}$/iu.test(imdbId)) {
    return { status: "not-found" };
  }
  const normalizedImdb = imdbId.toLowerCase();
  const url = `${LETTERBOXD_ORIGIN}/imdb/${normalizedImdb}/`;
  const response = await requestRatingResponse(url, `${LETTERBOXD_ORIGIN}/`, {
    signal,
    timeoutMs: REQUEST_TIMEOUT,
  });
  if (isChallengeResponse(response.status, response.responseText)) {
    throw new Error("Letterboxd IMDb lookup blocked or unavailable");
  }
  if (response.status === 404) {
    return { status: "not-found" };
  }
  if (response.status < 200 || response.status >= 400) {
    throw new Error("Letterboxd IMDb lookup failed");
  }
  const finalSlug = readLetterboxdFilmSlug(response.finalUrl);
  if (finalSlug) {
    return {
      html: response.responseText,
      slug: finalSlug,
      status: "loaded",
      url: canonicalFilmUrl(finalSlug),
    };
  }
  if (
    isLetterboxdImdbNotFoundPage(
      response.finalUrl,
      normalizedImdb,
      response.responseText
    )
  ) {
    return { status: "not-found" };
  }
  throw new Error("Letterboxd IMDb lookup returned an unexpected response");
};

const stripJsonLdCdata = (raw: string): string =>
  raw
    .trim()
    .replace(/^\/\*\s*<!\[CDATA\[\s*\*\//iu, "")
    .replace(/\/\*\s*\]\]>\s*\*\/$/iu, "")
    .replace(/^<!\[CDATA\[/iu, "")
    .replace(/\]\]>$/iu, "")
    .trim();

const readLetterboxdJsonLd = (html: string): Record<string, unknown>[] => {
  const entries: Record<string, unknown>[] = [];
  for (const match of html.matchAll(
    /<script\b(?=[^>]*\btype=["']application\/ld\+json["'])[^>]*>(?<body>[\s\S]*?)<\/script>/giu
  )) {
    const cleaned = stripJsonLdCdata(match.groups?.body ?? "");
    if (!cleaned) {
      continue;
    }
    try {
      const parsed: unknown = JSON.parse(cleaned);
      for (const item of Array.isArray(parsed) ? parsed : [parsed]) {
        if (item && typeof item === "object") {
          entries.push(item as Record<string, unknown>);
        }
      }
    } catch {
      // Ignore unrelated invalid JSON-LD blocks; caller validates required Movie entry.
    }
  }
  return entries;
};

const readOgUrl = (html: string): string | null =>
  html.match(
    /<meta\b(?=[^>]*\bproperty=["']og:url["'])(?=[^>]*\bcontent=["'](?<content>[^"']+)["'])[^>]*>/iu
  )?.groups?.content ?? null;

const readPeopleNames = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.flatMap(readPeopleNames);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? [trimmed] : [];
  }
  if (value && typeof value === "object") {
    const name = Reflect.get(value, "name");
    return typeof name === "string" && name.trim() ? [name.trim()] : [];
  }
  return [];
};

const readYear = (value: unknown): string | null => {
  if (typeof value === "string") {
    return value.match(/\b(?<year>(?:18|19|20)\d{2})\b/u)?.groups?.year ?? null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const year = readYear(item);
      if (year) {
        return year;
      }
    }
    return null;
  }
  if (value && typeof value === "object") {
    return readYear(Reflect.get(value, "startDate"));
  }
  return null;
};

const readImdbIdFromHref = (href: string): string | null => {
  try {
    const url = new URL(href, "https://www.imdb.com");
    if (url.hostname !== "imdb.com" && !url.hostname.endsWith(".imdb.com")) {
      return null;
    }
    return (
      url.pathname
        .match(/^\/title\/(?<id>tt\d{7,})(?:\/|$)/iu)
        ?.groups?.id?.toLowerCase() ?? null
    );
  } catch {
    return null;
  }
};

const readPageImdbIds = (html: string): string[] => {
  const doc = parseHtml(html);
  const trackedAnchors = [
    ...doc.querySelectorAll<HTMLAnchorElement>(
      'a[data-track-action="IMDb"], a.micro-button[href*="imdb.com/title/"]'
    ),
  ];
  const ids = trackedAnchors
    .map((anchor) => readImdbIdFromHref(anchor.getAttribute("href") ?? ""))
    .filter((id): id is string => id !== null);
  return [...new Set(ids)];
};

const readRatingCount = (value: unknown): number | null | false => {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const normalized =
    typeof value === "string" ? value.replaceAll(",", "").trim() : value;
  const count = Number(normalized);
  return Number.isSafeInteger(count) && count > 0 ? count : false;
};

const readAggregateRating = (
  entry: Record<string, unknown>
): ParsedLetterboxdPage["rating"] => {
  const aggregate = entry.aggregateRating;
  if (aggregate === null || aggregate === undefined) {
    return { reason: "missing-aggregate-rating", status: "invalid" };
  }
  if (typeof aggregate !== "object" || Array.isArray(aggregate)) {
    return { reason: "invalid-aggregate-rating", status: "invalid" };
  }
  const rawScore: unknown = Reflect.get(aggregate, "ratingValue");
  const rawCount: unknown = Reflect.get(aggregate, "ratingCount");
  if (
    (rawCount === 0 || rawCount === "0") &&
    (rawScore === undefined ||
      rawScore === null ||
      rawScore === 0 ||
      rawScore === "0")
  ) {
    return { status: "no-rating" };
  }
  if (typeof rawScore !== "number" && typeof rawScore !== "string") {
    return { reason: "missing-rating-value", status: "invalid" };
  }
  const trimmedScore = String(rawScore).trim();
  if (!/^\d+(?:\.\d+)?$/u.test(trimmedScore)) {
    return { reason: "invalid-rating-value", status: "invalid" };
  }
  const score = Number(trimmedScore);
  if (!Number.isFinite(score) || score < 0.5 || score > 5) {
    return { reason: "out-of-range-rating", status: "invalid" };
  }
  const count = readRatingCount(rawCount);
  if (count === false) {
    return { reason: "invalid-rating-count", status: "invalid" };
  }
  return { count, score, status: "matched" };
};

const readCanonicalSlug = (
  entry: Record<string, unknown>,
  ogUrl: string | null
): string | null => {
  const candidates = [
    ogUrl,
    typeof entry.url === "string" ? entry.url : null,
    typeof entry["@id"] === "string" ? entry["@id"] : null,
  ].filter((value): value is string => value !== null);
  if (candidates.length === 0) {
    return null;
  }
  const slugs = candidates.map(readLetterboxdFilmSlug);
  if (slugs.some((slug) => slug === null)) {
    return null;
  }
  const uniqueSlugs = new Set(slugs as string[]);
  if (uniqueSlugs.size !== 1) {
    return null;
  }
  return [...uniqueSlugs][0] ?? null;
};

const parseLetterboxdPage = (
  html: string,
  finalUrl: string
): ParseLetterboxdResult => {
  const finalSlug = readLetterboxdFilmSlug(finalUrl);
  if (!finalSlug) {
    return { reason: "invalid-final-url", status: "invalid-page" };
  }
  const jsonLd = readLetterboxdJsonLd(html);
  const movieEntry = jsonLd.find((entry) =>
    structuredTypes(entry).includes("Movie")
  );
  if (!movieEntry) {
    return { reason: "missing-movie-jsonld", status: "invalid-page" };
  }
  const ogUrl = readOgUrl(html);
  const canonicalSlug = readCanonicalSlug(movieEntry, ogUrl);
  if (!canonicalSlug || canonicalSlug !== finalSlug) {
    return { reason: "canonical-mismatch", status: "invalid-page" };
  }
  const rating = readAggregateRating(movieEntry);
  const title =
    typeof movieEntry.name === "string" && movieEntry.name.trim()
      ? movieEntry.name.trim()
      : null;
  const releaseYear =
    readYear(movieEntry.dateCreated) ?? readYear(movieEntry.releasedEvent);
  return {
    page: {
      canonicalSlug,
      directors: readPeopleNames(movieEntry.director),
      imdbIds: readPageImdbIds(html),
      rating,
      releaseYear,
      sourceUrl: canonicalFilmUrl(canonicalSlug),
      title,
    },
    status: "parsed",
  };
};

export {
  canonicalFilmUrl,
  LETTERBOXD_ORIGIN,
  parseLetterboxdPage,
  readLetterboxdFilmSlug,
  requestLetterboxdByImdb,
  requestLetterboxdFilmPage,
  type LetterboxdImdbLookupResponse,
  type LetterboxdPageResponse,
  type ParsedLetterboxdPage,
  type ParseLetterboxdResult,
};
