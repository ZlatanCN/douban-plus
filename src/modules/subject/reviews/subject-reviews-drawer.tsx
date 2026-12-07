import type { ComponentChildren } from "preact";
import { useLayoutEffect, useMemo, useState } from "preact/hooks";

import type { Review } from "@/domains/review-reader";
import type { ReviewSortKey, SubjectReview } from "@/domains/subject-reviews";
import {
  reviewDistribution,
  reviewFromDirectory,
  reviewScoreCounts,
  searchReviews,
} from "@/domains/subject-reviews";
import type { ScoreFilterKey } from "@/shared/utils/rating-bands";

import { getSubjectSectionCopy } from "../navigation/section-copy";
import { useDrawerIntro } from "../navigation/use-drawer-intro";
import { ReviewsDrawer } from "./reviews-drawer";
import { reviewsFeedHref, useReviewsFeed } from "./reviews-feed";

const mergeOptimisticReviews = (
  optimisticReviews: readonly SubjectReview[] | undefined,
  feedReviews: readonly SubjectReview[]
): readonly SubjectReview[] => {
  if (!optimisticReviews?.length) {
    return feedReviews;
  }
  const seen = new Set(feedReviews.map((item) => item.id));
  const prepended = optimisticReviews.filter((item) => !seen.has(item.id));
  return prepended.length ? [...prepended, ...feedReviews] : feedReviews;
};

type SubjectReviewsDrawerProps = {
  authRevision: number;
  doc: Document;
  href: string;
  intro: boolean;
  isTV: boolean;
  loggedIn: boolean;
  onClose: () => void;
  onLoginRequired: (action: string, resume: () => void) => void;
  onReviewsLoaded: (reviews: readonly Review[]) => void;
  onOpenReview: (review: Review, trigger: HTMLButtonElement) => void;
  onWrite?: (trigger: HTMLButtonElement) => void;
  optimisticReviews?: readonly SubjectReview[];
  overlayContent: ComponentChildren;
  renderVote: (review: Review) => ComponentChildren;
  suspended: boolean;
};

const SubjectReviewsDrawer = ({
  authRevision,
  doc,
  href,
  intro,
  isTV,
  loggedIn,
  onClose,
  onLoginRequired,
  onOpenReview,
  onReviewsLoaded,
  onWrite,
  optimisticReviews,
  overlayContent,
  renderVote,
  suspended,
}: SubjectReviewsDrawerProps) => {
  const [score, setScore] = useState<ScoreFilterKey>("all");
  const [sort, setSort] = useState<ReviewSortKey>("hot");
  const [query, setQuery] = useState("");
  const introPending = useDrawerIntro(doc, intro);
  const { feed, more, phase, reload } = useReviewsFeed(
    reviewsFeedHref(href, sort),
    authRevision
  );
  const baseReviews = useMemo(
    () => mergeOptimisticReviews(optimisticReviews, feed?.reviews ?? []),
    [feed?.reviews, optimisticReviews]
  );
  useLayoutEffect(() => {
    if (baseReviews.length) {
      onReviewsLoaded(baseReviews.map(reviewFromDirectory));
    }
  }, [baseReviews, onReviewsLoaded]);
  const reviews = searchReviews(baseReviews, query, score);
  const noFriends = sort === "follows" && baseReviews.length === 0;
  const renderedPhase = feed ? "ready" : phase;
  const pagePhase = phase === "ready" ? "more" : phase;
  const status = introPending ? "loading" : renderedPhase;
  const tail = feed?.next ? pagePhase : "done";
  const mergedTotal =
    feed?.total === undefined
      ? undefined
      : Math.max(feed.total, baseReviews.length);

  return (
    <ReviewsDrawer
      counts={
        feed ? reviewScoreCounts(baseReviews, feed.ratings, mergedTotal) : {}
      }
      distribution={reviewDistribution(reviews, score)}
      doc={doc}
      isTV={isTV}
      noFriends={noFriends}
      onClose={onClose}
      onMore={more}
      onOpenReview={(review, trigger) =>
        onOpenReview(reviewFromDirectory(review), trigger)
      }
      onQueryChange={setQuery}
      onReset={() => {
        if (noFriends) {
          setSort("hot");
        }
        setScore("all");
        setQuery("");
      }}
      onRetry={feed ? more : reload}
      onScoreChange={setScore}
      onSortChange={(next) => {
        if (next === "follows" && !loggedIn) {
          onLoginRequired(
            `查看好友${getSubjectSectionCopy(isTV ? "tvReviews" : "movieReviews")}`,
            () => setSort(next)
          );
          return;
        }
        setSort(next);
      }}
      {...(onWrite ? { onWrite } : {})}
      overlayContent={overlayContent}
      query={query}
      renderVote={(review) => renderVote(reviewFromDirectory(review))}
      reviews={reviews}
      score={score}
      showSkeleton={introPending || (intro && !feed && sort === "hot")}
      sort={sort}
      status={status}
      surfaceInert={suspended}
      tail={tail}
      total={mergedTotal}
      totalLoaded={baseReviews.length}
      totalShown={reviews.length}
    />
  );
};

export { SubjectReviewsDrawer };
