import type { ImdbRating } from "@/modules/subject/domain";
import { gmPost, GmResponseUnavailableError } from "@/shared/utils/request";

import {
  parseResponse,
  parseSeasonEpisodes,
  readEpisodeRating,
} from "./parsers";
import type { ParsedResponse } from "./parsers";
import { titleUrl } from "./title-page";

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

const DISPLAYABLE_SEASONS_QUERY = `query GetDisplayableSeasons($id: ID!) {
  title(id: $id) {
    id
    titleType { id }
    episodes {
      displayableSeasons(first: 2) {
        pageInfo { hasNextPage }
        edges { node { season } }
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
            titleText { text }
            primaryImage { url }
            series {
              series { id }
              episodeNumber { seasonNumber episodeNumber }
            }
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
type SeasonFailure = {
  errorCode: string;
  status: "cancelled" | "parse-error" | "request-error";
};
type SeasonRatingResult =
  | { rating: NonNullable<ImdbRating>; status: "rating" }
  | SeasonFailure
  | { status: "source-no-rating" };
type SeasonEdgesResult =
  | { edges: unknown[]; status: "complete" }
  | SeasonFailure;
type ImdbSeasonEpisode = {
  episodeId: string;
  episodeNumber: number;
  rating: ImdbRating | null;
  sourceUrl: string;
  stillUrl: string | null;
  title: string | null;
};
type ImdbSeasonEpisodeBatch = {
  identity: { seriesId: string; season: number };
  episodes: ImdbSeasonEpisode[];
  seasonRating?: ImdbRating;
};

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
      episodes?: {
        displayableSeasons?: {
          edges?: unknown;
          pageInfo?: { hasNextPage?: unknown };
        };
        episodes?: RawSeasonConnection;
      };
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
  if (response?.errors !== undefined) {
    return { errorCode: "imdb-api-error", status: "request-error" };
  }
  const title = response?.data?.title;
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

const requestSeasonEdges = async (
  seriesId: string,
  season: number,
  signal?: AbortSignal
): Promise<SeasonEdgesResult> => {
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
      return { edges, status: "complete" };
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

// A subject resolution shares its signal between the aggregate and episode list.
const seasonRequests = new WeakMap<
  AbortSignal,
  Map<string, Promise<SeasonEdgesResult>>
>();

const fetchSeasonEdges = (
  seriesId: string,
  season: number,
  signal?: AbortSignal
): Promise<SeasonEdgesResult> => {
  if (!signal || signal.aborted) {
    return requestSeasonEdges(seriesId, season, signal);
  }
  const requests =
    seasonRequests.get(signal) ?? new Map<string, Promise<SeasonEdgesResult>>();
  seasonRequests.set(signal, requests);
  const key = `${seriesId}/${season}`;
  const existing = requests.get(key);
  if (existing) {
    return existing;
  }
  const request = requestSeasonEdges(seriesId, season, signal).then(
    (result) => {
      if (result.status !== "complete") {
        requests.delete(key);
      }
      return result;
    }
  );
  requests.set(key, request);
  return request;
};

const fetchSeasonRating = async (
  seriesId: string,
  season: number,
  signal?: AbortSignal
): Promise<SeasonRatingResult> => {
  const result = await fetchSeasonEdges(seriesId, season, signal);
  if (signal?.aborted) {
    return { errorCode: "aborted", status: "cancelled" };
  }
  if (result.status !== "complete") {
    return result;
  }
  const aggregate = parseSeasonEpisodes(result.edges);
  return aggregate
    ? { rating: aggregate.rating, status: "rating" }
    : { status: "source-no-rating" };
};

type EpisodeEdge = {
  node: {
    id: string;
    primaryImage?: { url?: unknown };
    series?: {
      episodeNumber?: { episodeNumber?: unknown; seasonNumber?: unknown };
      series?: { id?: unknown };
    };
    titleText?: { text?: unknown };
  };
};

const readStillUrl = (value: unknown): string | null => {
  const url = typeof value === "string" ? URL.parse(value) : null;
  return url?.origin === "https://m.media-amazon.com" &&
    !url.username &&
    !url.password &&
    url.pathname.startsWith("/images/")
    ? url.href
    : null;
};

const readSeasonEpisode = (
  node: EpisodeEdge["node"],
  seriesId: string,
  season: number
): ImdbSeasonEpisode | null => {
  const episode = node.series?.episodeNumber;
  const episodeNumber = episode?.episodeNumber;
  if (
    node.series?.series?.id !== seriesId ||
    episode?.seasonNumber !== season ||
    typeof episodeNumber !== "number" ||
    !Number.isSafeInteger(episodeNumber) ||
    episodeNumber < 1
  ) {
    return null;
  }
  const rating = readEpisodeRating(node);
  const title = node.titleText?.text;
  return {
    episodeId: node.id,
    episodeNumber,
    rating,
    sourceUrl: titleUrl(node.id),
    stillUrl: readStillUrl(node.primaryImage?.url),
    title: typeof title === "string" ? title.trim() || null : null,
  };
};

const fetchImdbSeasonEpisodes = async (
  seriesId: string,
  season: number,
  signal?: AbortSignal
): Promise<ImdbSeasonEpisodeBatch | null> => {
  if (
    !/^tt\d+$/u.test(seriesId) ||
    !Number.isSafeInteger(season) ||
    season < 1
  ) {
    return null;
  }
  const result = await fetchSeasonEdges(seriesId, season, signal);
  if (
    signal?.aborted ||
    result.status !== "complete" ||
    result.edges.length === 0
  ) {
    return null;
  }
  const episodes = new Map<number, ImdbSeasonEpisode>();
  // Pagination has already verified that every edge has a unique IMDb ID.
  for (const { node } of result.edges as EpisodeEdge[]) {
    const episode = readSeasonEpisode(node, seriesId, season);
    if (!episode || episodes.has(episode.episodeNumber)) {
      return null;
    }
    episodes.set(episode.episodeNumber, episode);
  }
  const aggregate = parseSeasonEpisodes(result.edges);
  return {
    identity: { season, seriesId },
    ...(aggregate ? { seasonRating: aggregate.rating } : {}),
    episodes: [...episodes.values()].toSorted(
      (a, b) => a.episodeNumber - b.episodeNumber
    ),
  };
};

const parseSingleDisplayableSeason = (
  json: string,
  imdbId: string
): number | null => {
  const raw = parseRawSeasonResponse(json);
  if (raw.status !== "parsed" || raw.response?.errors !== undefined) {
    return null;
  }
  const title = raw.response?.data?.title;
  if (!isExpectedSeriesTitle(title, imdbId)) {
    return null;
  }
  const connection = title.episodes?.displayableSeasons;
  const edges = connection?.edges;
  if (
    connection?.pageInfo?.hasNextPage !== false ||
    !Array.isArray(edges) ||
    edges.length !== 1
  ) {
    return null;
  }
  const season: unknown = edges[0]?.node?.season;
  return typeof season === "string" && /^[1-9]\d*$/u.test(season)
    ? Number(season)
    : null;
};

const fetchImdbSingleSeasonEpisodes = async (
  imdbId: string,
  signal: AbortSignal
): Promise<ImdbSeasonEpisodeBatch | null> => {
  if (!/^tt\d+$/u.test(imdbId) || signal.aborted) {
    return null;
  }

  let json: string;
  try {
    json = await postGraphQL(DISPLAYABLE_SEASONS_QUERY, { id: imdbId }, signal);
  } catch {
    return null;
  }
  const season = parseSingleDisplayableSeason(json, imdbId);
  return season === null || signal.aborted
    ? null
    : fetchImdbSeasonEpisodes(imdbId, season, signal);
};

export {
  fetchImdbSeasonEpisodes,
  fetchImdbSingleSeasonEpisodes,
  fetchSeasonRating,
  fetchTitleInfo,
};
export type { SeasonRatingResult, TitleInfoResult };
