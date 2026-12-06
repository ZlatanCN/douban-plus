import type { ComponentChildren } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";

import type { Review } from "@/domains/review-reader";
import type { ReviewSortKey } from "@/domains/subject-reviews";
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
  useLayoutEffect(() => {
    if (feed?.reviews.length) {
      onReviewsLoaded(feed.reviews.map(reviewFromDirectory));
    }
  }, [feed, onReviewsLoaded]);
  const reviews = searchReviews(feed?.reviews ?? [], query, score);
  const noFriends = sort === "follows" && feed?.reviews.length === 0;
  const renderedPhase = feed ? "ready" : phase;
  const pagePhase = phase === "ready" ? "more" : phase;
  const status = introPending ? "loading" : renderedPhase;
  const tail = feed?.next ? pagePhase : "done";

  return (
    <ReviewsDrawer
      counts={
        feed ? reviewScoreCounts(feed.reviews, feed.ratings, feed.total) : {}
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
      total={feed?.total}
      totalLoaded={feed?.reviews.length ?? 0}
      totalShown={reviews.length}
    />
  );
};

export { SubjectReviewsDrawer };
