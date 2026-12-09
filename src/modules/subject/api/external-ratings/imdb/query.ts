import type { ImdbRating } from "@/modules/subject/domain";
import { gmPost, GmResponseUnavailableError } from "@/shared/utils/request";

import { parseResponse, parseSeasonEpisodes } from "./parsers";
import type { ParsedResponse } from "./parsers";

const GRAPHQL_QUERY = `query GetRating($id: ID!) {
  title(id: $id) {
    id
    titleText { text }
    titleType { id }
    ratingsSummary { aggregateRating voteCount }
    series {
      series {
        id
        titleText { text }
      }
    }
  }
}`;

const SEASON_EPISODES_QUERY = `query GetSeasonEpisodes($id: ID!, $season: String!, $after: ID) {
  title(id: $id) {
    id
    titleType { id }
    episodes {
      episodes(first: 50, after: $after, filter: {includeSeasons: [$season]}) {
        total
        pageInfo { endCursor hasNextPage }
        edges {
          node {
            id
            ratingsSummary { aggregateRating voteCount }
          }
        }
      }
    }
  }
}`;

type TitleInfoResult =
  | { response: ParsedResponse }
  | {
      errorCode: string;
      reason: "cancelled" | "parse-error" | "request-error";
    };
type SeasonRatingResult =
  | { rating: NonNullable<ImdbRating>; status: "rating" }
  | {
      errorCode: string;
      status: "cancelled" | "parse-error" | "request-error";
    }
  | { status: "source-no-rating" };
type SeasonPageResponse =
  | {
      edges: unknown[];
      endCursor: string | null;
      hasNextPage: boolean;
      status: "page";
      total: number;
    }
  | {
      errorCode: string;
      status: "cancelled" | "parse-error" | "request-error";
    };
type RawSeasonConnection = {
  edges?: unknown;
  pageInfo?: { endCursor?: unknown; hasNextPage?: unknown };
  total?: unknown;
};
type RawSeasonResponse = {
  data?: {
    title?: {
      episodes?: { episodes?: RawSeasonConnection };
      id?: unknown;
      titleType?: { id?: unknown };
    };
  };
  errors?: unknown;
};
type RawSeasonTitle = NonNullable<
  NonNullable<RawSeasonResponse["data"]>["title"]
>;
type CompleteSeasonConnection = {
  edges: unknown[];
  pageInfo: { endCursor: string | null; hasNextPage: boolean };
  total: number;
};

const IMDB_GRAPHQL_URL = "https://graphql.imdb.com/";
const IMDB_REFERER = "https://www.imdb.com/";
const IMDB_HEADERS = {
  "Content-Type": "application/json",
  "x-imdb-client-name": "imdb-web-next",
};
const SERIES_TITLE_TYPES = new Set(["tvSeries", "tvMiniSeries"]);
const MAX_SEASON_PAGES = 100;

const failureReason = (
  error: unknown
): "cancelled" | "parse-error" | "request-error" => {
  if (error instanceof DOMException && error.name === "AbortError") {
    return "cancelled";
  }
  if (error instanceof SyntaxError) {
    return "parse-error";
  }
  return "request-error";
};

const postGraphQL = async (
  query: string,
  variables: Record<string, unknown>,
  signal?: AbortSignal
): Promise<string> => {
  const body = JSON.stringify({ query, variables });
  const request = (): Promise<string> =>
    gmPost(
      IMDB_GRAPHQL_URL,
      body,
      IMDB_REFERER,
      IMDB_HEADERS,
      signal ? { signal } : undefined
    );
  try {
    return await request();
  } catch (error) {
    // These GraphQL operations are reads and can be sent once more after a transient failure.
    if (!signal?.aborted && error instanceof GmResponseUnavailableError) {
      return request();
    }
    throw error;
  }
};

const parsedResponseFailure = (
  json: string
): { errorCode: string; reason: "parse-error" | "request-error" } => {
  try {
    const data = JSON.parse(json) as { errors?: unknown };
    if (data.errors !== undefined) {
      return { errorCode: "imdb-api-error", reason: "request-error" };
    }
    return { errorCode: "invalid-title-response", reason: "parse-error" };
  } catch {
    return { errorCode: "invalid-json", reason: "parse-error" };
  }
};

const fetchTitleInfo = async (
  imdbId: string,
  signal?: AbortSignal,
  identityOnly = false
): Promise<TitleInfoResult> => {
  try {
    const json = await postGraphQL(GRAPHQL_QUERY, { id: imdbId }, signal);
    const parsed = parseResponse(json, identityOnly);
    if ("error" in parsed) {
      return parsedResponseFailure(json);
    }
    if (parsed.titleId !== imdbId) {
      return { errorCode: "imdb-id-mismatch", reason: "parse-error" };
    }
    return { response: parsed };
  } catch (error) {
    const reason = failureReason(error);
    return {
      errorCode: reason === "cancelled" ? "aborted" : "imdb-request",
      reason,
    };
  }
};

const parseRawSeasonResponse = (
  json: string
): { response: RawSeasonResponse; status: "parsed" } | SeasonPageResponse => {
  try {
    return {
      response: JSON.parse(json) as RawSeasonResponse,
      status: "parsed",
    };
  } catch {
    return { errorCode: "invalid-json", status: "parse-error" };
  }
};

const isExpectedSeriesTitle = (
  title: RawSeasonTitle | undefined,
  seriesId: string
): title is RawSeasonTitle =>
  Boolean(
    title?.id === seriesId &&
    typeof title.titleType?.id === "string" &&
    SERIES_TITLE_TYPES.has(title.titleType.id)
  );

const isValidSeasonConnection = (
  connection: RawSeasonConnection | undefined
): connection is CompleteSeasonConnection => {
  const pageInfo = connection?.pageInfo;
  const endCursor = pageInfo?.endCursor;
  const cursorValid =
    pageInfo?.hasNextPage === true
      ? typeof endCursor === "string" && endCursor.length > 0
      : endCursor === null || typeof endCursor === "string";
  return (
    Array.isArray(connection?.edges) &&
    typeof connection.total === "number" &&
    Number.isSafeInteger(connection.total) &&
    connection.total >= 0 &&
    typeof pageInfo?.hasNextPage === "boolean" &&
    cursorValid
  );
};

const parseSeasonPageResponse = (
  json: string,
  seriesId: string
): SeasonPageResponse => {
  const raw = parseRawSeasonResponse(json);
  if (raw.status !== "parsed") {
    return raw;
  }
  const { response } = raw;
  if (response.errors !== undefined) {
    return { errorCode: "imdb-api-error", status: "request-error" };
  }
  const title = response.data?.title;
  if (!isExpectedSeriesTitle(title, seriesId)) {
    return { errorCode: "imdb-season-title-mismatch", status: "parse-error" };
  }
  const connection = title.episodes?.episodes;
  if (!isValidSeasonConnection(connection)) {
    return { errorCode: "invalid-season-response", status: "parse-error" };
  }
  const { edges, pageInfo, total } = connection;
  if (!Array.isArray(edges) || typeof total !== "number") {
    return { errorCode: "invalid-season-response", status: "parse-error" };
  }
  const hasNextPage = pageInfo?.hasNextPage;
  if (typeof hasNextPage !== "boolean") {
    return { errorCode: "invalid-season-response", status: "parse-error" };
  }
  const endCursor = pageInfo?.endCursor;
  if (!hasNextPage && endCursor !== null && typeof endCursor !== "string") {
    return { errorCode: "invalid-season-response", status: "parse-error" };
  }
  return {
    edges,
    endCursor: typeof endCursor === "string" ? endCursor : null,
    hasNextPage,
    status: "page",
    total,
  };
};

const appendUniqueEpisodeIds = (
  edges: unknown[],
  seenEpisodeIds: Set<string>
): boolean => {
  for (const edge of edges) {
    const node =
      edge && typeof edge === "object" ? Reflect.get(edge, "node") : null;
    const id =
      node && typeof node === "object" ? Reflect.get(node, "id") : null;
    if (
      typeof id !== "string" ||
      !/^tt\d+$/u.test(id) ||
      seenEpisodeIds.has(id)
    ) {
      return false;
    }
    seenEpisodeIds.add(id);
  }
  return true;
};

const fetchSeasonRating = async (
  seriesId: string,
  season: number,
  signal?: AbortSignal
): Promise<SeasonRatingResult> => {
  let after: string | null = null;
  let total: number | null = null;
  const seenCursors = new Set<string>();
  const seenEpisodeIds = new Set<string>();
  const edges: unknown[] = [];

  for (let pageNumber = 0; pageNumber < MAX_SEASON_PAGES; pageNumber += 1) {
    if (signal?.aborted) {
      return { errorCode: "aborted", status: "cancelled" };
    }
    let json: string;
    try {
      // Each page cursor depends on the response from the previous request.
      // eslint-disable-next-line no-await-in-loop -- IMDb cursor pagination is sequential by design.
      json = await postGraphQL(
        SEASON_EPISODES_QUERY,
        { after, id: seriesId, season: String(season) },
        signal
      );
    } catch (error) {
      const reason = failureReason(error);
      return {
        errorCode: reason === "cancelled" ? "aborted" : "imdb-season-request",
        status: reason,
      };
    }

    const response = parseSeasonPageResponse(json, seriesId);
    if (response.status !== "page") {
      return response;
    }
    if (total !== null && response.total !== total) {
      return { errorCode: "season-total-changed", status: "parse-error" };
    }
    const { total: responseTotal } = response;
    total = responseTotal;
    if (
      !appendUniqueEpisodeIds(response.edges, seenEpisodeIds) ||
      (response.hasNextPage && response.edges.length === 0)
    ) {
      return { errorCode: "invalid-season-episodes", status: "parse-error" };
    }
    edges.push(...response.edges);

    if (!response.hasNextPage) {
      if (total !== edges.length) {
        return {
          errorCode: "incomplete-season-response",
          status: "parse-error",
        };
      }
      const result = parseSeasonEpisodes(edges);
      return result
        ? { rating: result.rating, status: "rating" }
        : { status: "source-no-rating" };
    }

    const cursor = response.endCursor;
    if (!cursor || seenCursors.has(cursor)) {
      return { errorCode: "invalid-season-cursor", status: "parse-error" };
    }
    seenCursors.add(cursor);
    after = cursor;
  }
  return { errorCode: "season-page-limit", status: "parse-error" };
};

export { fetchSeasonRating, fetchTitleInfo };
export type { SeasonRatingResult, TitleInfoResult };
