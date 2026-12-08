import { fetchSubjectReviewsPage } from "@/domains/subject-reviews";
import type {
  ReviewSortKey,
  SubjectReview,
  SubjectReviewsBrowseOption,
} from "@/domains/subject-reviews";
import { usePagedFeed } from "@/shared/runtime/paged-feed";

type ReviewsFeed = {
  reviews: SubjectReview[];
  next: string | null;
  ratings: readonly SubjectReviewsBrowseOption[];
  total: number | undefined;
};

const nativeSorts = { follows: "follow", hot: "hotest", new: "time" } as const;

const reviewsFeedHref = (href: string, sort: ReviewSortKey): string => {
  const url = new URL(new URL(href).pathname, href);
  if (sort !== "hot") {
    url.searchParams.set("sort", nativeSorts[sort]);
  }
  return url.href;
};

const nativeSort = (url: URL) =>
  url.searchParams.get("sort") || nativeSorts.hot;

const nextPage = (
  href: string,
  candidate: string | undefined
): string | null => {
  if (!candidate) {
    return null;
  }
  let current: URL;
  let next: URL;
  try {
    current = new URL(href);
    next = new URL(candidate, current);
  } catch {
    return null;
  }
  const offset = Number(next.searchParams.get("start"));
  const currentOffset = Number(current.searchParams.get("start") ?? 0);
  return next.origin === current.origin &&
    next.pathname.replace(/\/$/u, "") ===
      current.pathname.replace(/\/$/u, "") &&
    nativeSort(next) === nativeSort(current) &&
    !next.searchParams.get("rating") &&
    Number.isSafeInteger(offset) &&
    Number.isSafeInteger(currentOffset) &&
    offset > currentOffset
    ? next.href
    : null;
};

const readReviewsFeed = async (
  href: string,
  signal: AbortSignal,
  previous?: ReviewsFeed
): Promise<ReviewsFeed> => {
  const { data } = await fetchSubjectReviewsPage(
    href,
    AbortSignal.any([signal, AbortSignal.timeout(10_000)])
  );
  const reviews = new Map(
    previous?.reviews.map((review) => [review.id, review])
  );
  for (const review of data.reviews) {
    reviews.set(review.id, review);
  }
  return {
    next: nextPage(href, data.next),
    ratings: previous?.ratings ?? data.ratings,
    reviews: [...reviews.values()],
    total: previous?.total ?? data.total,
  };
};

const useReviewsFeed = (href: string, authRevision: number) =>
  usePagedFeed(href, authRevision, readReviewsFeed);

export { nextPage, reviewsFeedHref, useReviewsFeed };
