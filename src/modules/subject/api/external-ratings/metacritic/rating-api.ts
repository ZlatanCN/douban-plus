import type { McScore } from "@/modules/subject/domain";
import { gmGetResponse } from "@/shared/utils/request";

import { METACRITIC_ORIGIN } from "./page-request";
import type { MetacriticTarget } from "./wikidata/claims";

const API_ORIGIN = "https://backend.metacritic.com";

type MovieSearchItem = {
  type?: unknown;
  slug?: unknown;
  images?: { id?: unknown; provider?: unknown }[];
};

const findMcMoviePath = async (
  title: string,
  imdbId: string,
  signal: AbortSignal
): Promise<string | null> => {
  const url = new URL(
    `/finder/metacritic/search/${encodeURIComponent(title)}/web`,
    API_ORIGIN
  ).href;
  try {
    const response = await gmGetResponse(url, undefined, {
      anonymous: true,
      headers: { Accept: "application/json" },
      signal,
      timeoutMs: 4000,
    });
    if (
      signal.aborted ||
      response.status !== 200 ||
      response.finalUrl !== url
    ) {
      return null;
    }
    const payload = JSON.parse(response.responseText) as {
      data?: { items?: MovieSearchItem[] };
    } | null;
    const items = payload?.data?.items;
    if (!Array.isArray(items)) {
      return null;
    }
    const paths = new Set(
      items.flatMap((item) => {
        if (
          item?.type !== "movie" ||
          typeof item.slug !== "string" ||
          !/^[a-z0-9][a-z0-9-]*$/u.test(item.slug)
        ) {
          return [];
        }
        const ids = new Set(
          Array.isArray(item.images)
            ? item.images.flatMap((image) => {
                const id =
                  image?.provider === "5" && typeof image.id === "string"
                    ? /^5-(?<imdbId>tt\d{7,})$/u.exec(image.id)?.groups?.imdbId
                    : undefined;
                return id ? [id] : [];
              })
            : []
        );
        return ids.size === 1 && ids.has(imdbId) ? [`movie/${item.slug}`] : [];
      })
    );
    return paths.size === 1 ? ([...paths][0] ?? null) : null;
  } catch {
    return null;
  }
};

type RatingRoute = {
  apiPath: string;
  query: string;
  workPath: string;
};

const ratingRoute = (target: MetacriticTarget): RatingRoute | null => {
  const workPath = `/${target.metacriticId}/`;
  const movie = target.metacriticId.match(/^movie\/(?<slug>[\w-]+)$/u)?.groups;
  if (target.kind === "movie" && movie?.slug) {
    return { apiPath: `movies/${movie.slug}`, query: "", workPath };
  }
  const season = target.metacriticId.match(
    /^tv\/(?<slug>[\w-]+)\/(?<season>season-\d+)$/u
  )?.groups;
  if (
    target.kind !== "season" ||
    !season?.slug ||
    season.season !== `season-${target.season}` ||
    target.seriesMetacriticId !== `tv/${season.slug}`
  ) {
    return null;
  }
  return {
    apiPath: `seasons/${season.slug}/season/${season.season}`,
    query: `?season=${season.season}`,
    workPath: `/tv/${season.slug}/`,
  };
};

const requestScore = async (
  route: RatingRoute,
  side: "critic" | "user",
  signal: AbortSignal
): Promise<McScore["critics"]> => {
  const target = new URL(
    `/reviews/metacritic/${side}/${route.apiPath}/stats/web`,
    API_ORIGIN
  );
  target.searchParams.set("componentName", `${side}-score-summary`);
  target.searchParams.set("componentType", "ScoreSummary");
  const response = await gmGetResponse(target.href, undefined, {
    anonymous: true,
    headers: { Accept: "application/json" },
    signal,
    timeoutMs: 4000,
  });
  if (response.finalUrl !== target.href) {
    return null;
  }
  const payload = JSON.parse(response.responseText) as {
    data?: { item?: Record<string, unknown> };
  } | null;
  const item = payload?.data?.item;
  const digits = side === "critic" ? 0 : 1;
  const max = side === "critic" ? 100 : 10;
  const expectedUrl = `${METACRITIC_ORIGIN}${route.workPath}${side}-reviews/${route.query}`;
  if (
    !item ||
    typeof item.url !== "string" ||
    URL.parse(item.url, METACRITIC_ORIGIN)?.href !== expectedUrl ||
    typeof item.score !== "number" ||
    item.max !== max ||
    !(item.score >= 0 && item.score <= max) ||
    Number(item.score.toFixed(digits)) !== item.score ||
    typeof item.reviewCount !== "number" ||
    !Number.isSafeInteger(item.reviewCount) ||
    item.reviewCount <= 0
  ) {
    return null;
  }
  const { score, reviewCount } = item;
  return {
    displayScore: score.toFixed(digits),
    reviewCount,
    score,
  };
};

const requestMcApiRating = async (
  target: MetacriticTarget,
  signal: AbortSignal
): Promise<McScore | null> => {
  const route = ratingRoute(target);
  if (!route || signal.aborted) {
    return null;
  }
  try {
    const [critics, audience] = await Promise.all([
      requestScore(route, "critic", signal),
      requestScore(route, "user", signal),
    ]);
    return critics && audience
      ? {
          audience,
          critics,
          sourceUrl: `${METACRITIC_ORIGIN}/${target.metacriticId}/`,
        }
      : null;
  } catch {
    return null;
  }
};

export { findMcMoviePath, requestMcApiRating };
