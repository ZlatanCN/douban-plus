import type { ImdbRating } from "@/modules/subject/domain";

type ParsedResponse = {
  titleId: string;
  titleText: string | null;
  aggregateRating: number | undefined;
  voteCount: number | undefined;
  titleTypeId: string | null;
  /** When the queried tconst is an episode, the parent series id + title.
   *  Null for movies and series-level tconsts. */
  seriesInfo: {
    id: string;
    titleText: string;
  } | null;
};

type ParsedRaw = {
  data?: {
    title?: {
      id: string;
      titleText?: { text: string };
      titleType?: { id?: string };
      ratingsSummary?: {
        aggregateRating?: number | null;
        voteCount?: number | null;
      } | null;
      series?: {
        series?: {
          id: string;
          titleText?: { text: string };
        };
      } | null;
    };
  };
  errors?: unknown;
};

type RawTitle = NonNullable<NonNullable<ParsedRaw["data"]>["title"]>;

const hasValidRatingsSummary = (
  title: RawTitle | undefined
): title is RawTitle =>
  Boolean(
    title?.id &&
    Object.hasOwn(title, "ratingsSummary") &&
    (title.ratingsSummary === null ||
      title.ratingsSummary === undefined ||
      (Object.hasOwn(title.ratingsSummary, "aggregateRating") &&
        Object.hasOwn(title.ratingsSummary, "voteCount")))
  );

const readSeriesInfo = (
  title: RawTitle | undefined
): ParsedResponse["seriesInfo"] => {
  const series = title?.series?.series;
  if (!series?.id) {
    return null;
  }
  return {
    id: series.id,
    titleText: series.titleText?.text ?? title?.titleText?.text ?? "",
  };
};

const extractTitleFields = (
  parsed: ParsedRaw,
  identityOnly = false
): ParsedResponse | null => {
  if (parsed.errors) {
    return null;
  }
  const title = parsed.data?.title;
  if (!title?.id || (!identityOnly && !hasValidRatingsSummary(title))) {
    return null;
  }
  const ratingsSummary = title?.ratingsSummary;
  return {
    aggregateRating:
      typeof ratingsSummary?.aggregateRating === "number"
        ? ratingsSummary.aggregateRating
        : undefined,
    seriesInfo: readSeriesInfo(title),
    titleId: title.id,
    titleText: title?.titleText?.text ?? null,
    titleTypeId: title?.titleType?.id ?? null,
    voteCount:
      typeof ratingsSummary?.voteCount === "number"
        ? ratingsSummary.voteCount
        : undefined,
  };
};

const parseResponse = (
  json: string,
  identityOnly = false
): ParsedResponse | { error: true } => {
  try {
    const parsed = JSON.parse(json) as ParsedRaw;
    const result = extractTitleFields(parsed, identityOnly);
    return result ?? { error: true as const };
  } catch {
    return { error: true as const };
  }
};

const readEpisodeRating = (node: object): NonNullable<ImdbRating> | null => {
  const ratingsSummary = Reflect.get(node, "ratingsSummary");
  if (!ratingsSummary || typeof ratingsSummary !== "object") {
    return null;
  }
  const score: unknown = Reflect.get(ratingsSummary, "aggregateRating");
  const count: unknown = Reflect.get(ratingsSummary, "voteCount");
  return typeof score === "number" &&
    score >= 0 &&
    score <= 10 &&
    typeof count === "number" &&
    Number.isSafeInteger(count) &&
    count > 0
    ? { count, score }
    : null;
};

/** Compute a vote-weighted average from a complete list of season episodes. */
const parseSeasonEpisodes = (
  edges: unknown[]
): { rating: NonNullable<ImdbRating> } | null => {
  let totalWeighted = 0;
  let totalVotes = 0;
  for (const edge of edges) {
    if (!edge || typeof edge !== "object") {
      continue;
    }
    const node = Reflect.get(edge, "node");
    if (!node || typeof node !== "object") {
      continue;
    }
    const rating = readEpisodeRating(node);
    if (rating) {
      totalWeighted += rating.score * rating.count;
      totalVotes += rating.count;
    }
  }

  if (totalVotes === 0) {
    return null;
  }
  return {
    rating: {
      count: totalVotes,
      score: Math.round((totalWeighted / totalVotes) * 10) / 10,
    },
  };
};

/** Parse a single legacy season response shape for parser-level callers. */
const parseSeasonRating = (
  json: string
): { rating: NonNullable<ImdbRating> } | null => {
  try {
    const parsed = JSON.parse(json) as {
      data?: {
        title?: {
          episodes?: { episodes?: { edges?: unknown[] } };
        };
      };
    };
    const edges = parsed.data?.title?.episodes?.episodes?.edges;
    return Array.isArray(edges) ? parseSeasonEpisodes(edges) : null;
  } catch {
    return null;
  }
};

export {
  extractTitleFields,
  parseResponse,
  parseSeasonEpisodes,
  parseSeasonRating,
  readEpisodeRating,
};
export type { ParsedRaw, ParsedResponse };
