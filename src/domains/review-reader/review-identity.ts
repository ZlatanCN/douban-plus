import type { Review } from "./domain";

type ReviewTarget = {
  id: string;
  origin: string;
  pageHref: string;
};

const DEFAULT_REVIEW_ORIGIN = "https://movie.douban.com";
const ALLOWED_REVIEW_HOSTS = new Set([
  "movie.douban.com",
  "book.douban.com",
  "music.douban.com",
  "www.douban.com",
]);

const reviewNumericId = (rid: string): string =>
  rid.match(/(?<num>\d+)$/u)?.groups?.num ?? rid;

const reviewDisplayName = (name: string): string => name.trim() || "匿名用户";

const reviewSourceUrl = (
  review: Pick<Review, "reply" | "reviewUrl">
): string | undefined => review.reviewUrl?.trim() || review.reply?.href?.trim();

const defaultBaseOrigin = (): string => {
  if (typeof location !== "undefined") {
    try {
      const current = new URL(location.href);
      if (
        current.protocol === "https:" &&
        !current.port &&
        !current.username &&
        !current.password &&
        ALLOWED_REVIEW_HOSTS.has(current.hostname)
      ) {
        return current.origin;
      }
    } catch {
      // Fall back to default movie review origin below.
    }
  }
  return DEFAULT_REVIEW_ORIGIN;
};

const resolveReviewTarget = (rid: string, reviewUrl?: string): ReviewTarget => {
  const id = reviewNumericId(rid);
  const encodedId = encodeURIComponent(id);
  const baseOrigin = defaultBaseOrigin();
  const trimmed = reviewUrl?.trim();
  if (trimmed) {
    try {
      const parsed = new URL(trimmed, baseOrigin);
      if (
        parsed.protocol === "https:" &&
        !parsed.port &&
        !parsed.username &&
        !parsed.password &&
        ALLOWED_REVIEW_HOSTS.has(parsed.hostname) &&
        /^\/review\/\d+(?:\/|$)/u.test(parsed.pathname)
      ) {
        return {
          id,
          origin: parsed.origin,
          pageHref: `${parsed.origin}/review/${encodedId}/`,
        };
      }
    } catch {
      // Fall back to default movie review origin below.
    }
  }
  return {
    id,
    origin: DEFAULT_REVIEW_ORIGIN,
    pageHref: `${DEFAULT_REVIEW_ORIGIN}/review/${encodedId}/`,
  };
};

export {
  resolveReviewTarget,
  reviewDisplayName,
  reviewNumericId,
  reviewSourceUrl,
};
export type { ReviewTarget };
