import { gmGetResponse } from "@/shared/utils/request";

type SearchSuggestion = {
  destinationUrl: string;
  episode: string | null;
  id: string;
  imageUrl: string | null;
  kind: "celebrity" | "subject";
  originalTitle: string | null;
  title: string;
  year: string | null;
};

type CachedSuggestions = {
  expiresAt: number;
  suggestions: SearchSuggestion[];
};

const CACHE_DURATION_MS = 2 * 60 * 1000;
const suggestionCache = new Map<string, CachedSuggestions>();
const subjectPathPattern = /^\/subject\/(?<id>\d+)\/?$/u;
const celebrityPathPattern = /^\/celebrity\/(?<id>\d+)\/?$/u;

const normalizeSearchQuery = (query: string): string =>
  query.trim().replaceAll(/\s+/gu, " ");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const optionalText = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value.trim() : null;

const validImageUrl = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      (url.hostname === "doubanio.com" ||
        url.hostname.endsWith(".doubanio.com"))
      ? value
      : null;
  } catch {
    return null;
  }
};

const verifiedDestination = (
  kind: SearchSuggestion["kind"],
  id: string,
  value: unknown
): string | null => {
  if (typeof value !== "string") {
    return null;
  }

  try {
    const url = new URL(value);
    const pattern =
      kind === "subject" ? subjectPathPattern : celebrityPathPattern;
    return url.protocol === "https:" &&
      url.hostname === "movie.douban.com" &&
      pattern.exec(url.pathname)?.groups?.id === id
      ? value
      : null;
  } catch {
    return null;
  }
};

const toSuggestion = (value: unknown): SearchSuggestion | null => {
  if (!isRecord(value)) {
    return null;
  }

  const id = optionalText(value.id);
  const title = optionalText(value.title);
  let kind: SearchSuggestion["kind"] | null = null;
  if (value.type === "movie") {
    kind = "subject";
  } else if (value.type === "celebrity") {
    kind = "celebrity";
  }
  if (!id || !/^\d+$/u.test(id) || !title || !kind) {
    return null;
  }

  const destinationUrl = verifiedDestination(kind, id, value.url);
  if (!destinationUrl) {
    return null;
  }

  return {
    destinationUrl,
    episode: kind === "subject" ? optionalText(value.episode) : null,
    id: `${kind}:${id}`,
    imageUrl: validImageUrl(value.img),
    kind,
    originalTitle: optionalText(value.sub_title),
    title,
    year: kind === "subject" ? optionalText(value.year) : null,
  };
};

const parseSearchSuggestions = (value: unknown): SearchSuggestion[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.flatMap((candidate) => {
    const suggestion = toSuggestion(candidate);
    return suggestion ? [suggestion] : [];
  });
};

const fetchSearchSuggestions = async (
  query: string,
  signal?: AbortSignal
): Promise<SearchSuggestion[]> => {
  const normalizedQuery = normalizeSearchQuery(query);
  if (!normalizedQuery) {
    return [];
  }

  const cached = suggestionCache.get(normalizedQuery);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.suggestions;
  }

  const url = `/j/subject_suggest?q=${encodeURIComponent(normalizedQuery)}`;
  let raw: unknown;
  if (window.location.hostname === "www.douban.com") {
    const { responseText } = await gmGetResponse(
      `https://movie.douban.com${url}`,
      "https://movie.douban.com/",
      signal ? { signal } : undefined
    );
    raw = JSON.parse(responseText);
  } else {
    const response = await (signal ? fetch(url, { signal }) : fetch(url));
    if (!response.ok) {
      throw new Error("Douban search suggestions request failed.");
    }
    raw = await response.json();
  }

  const suggestions = parseSearchSuggestions(raw);
  suggestionCache.set(normalizedQuery, {
    expiresAt: Date.now() + CACHE_DURATION_MS,
    suggestions,
  });
  return suggestions;
};

export { fetchSearchSuggestions, normalizeSearchQuery, parseSearchSuggestions };

export type { SearchSuggestion };
