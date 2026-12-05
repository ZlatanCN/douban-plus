import { ReviewCard } from "@/domains/review-reader";
import type {
  ReviewVoteDirection,
  ReviewVoteState,
} from "@/domains/review-reader";
import type {
  AccountActionGuard,
  Review,
  ReviewVoteCallback,
} from "@/modules/subject/domain";
import { Section } from "@/shared/components/layout/section";
import { handleNativeNavigationLink } from "@/shared/runtime/native-navigation";

import { getSubjectSectionCopy } from "../navigation/section-copy";

type ReviewsSectionProps = {
  canVote?: AccountActionGuard;
  getVoteState?: (review: Review) => ReviewVoteState;
  isTV: boolean;
  onAuthenticationRequired?: (
    review: Review,
    direction: ReviewVoteDirection
  ) => void;
  onOpen: (review: Review) => void;
  onOpenAll?: (href: string, trigger: HTMLAnchorElement) => void;
  onVoteStateChange?: (
    review: Review,
    state: ReviewVoteState,
    options?: { persist?: boolean }
  ) => void;
  onVote?: ReviewVoteCallback;
  reviews: Review[];
  subjectId: string;
};

const ReviewsSection = ({
  canVote,
  getVoteState,
  isTV,
  onAuthenticationRequired,
  onOpen,
  onOpenAll,
  onVoteStateChange,
  onVote,
  reviews,
  subjectId,
}: ReviewsSectionProps) => {
  if (!reviews.length) {
    return null;
  }

  const href = `https://movie.douban.com/subject/${subjectId}/reviews`;
  return (
    <Section
      actions={
        onOpenAll ? (
          <a
            aria-haspopup="dialog"
            class="atv-section-more"
            href={href}
            onClick={(event) => {
              const trigger = event.currentTarget;
              handleNativeNavigationLink(event, false, () =>
                onOpenAll(href, trigger)
              );
            }}
            rel="noopener noreferrer"
            target="_blank"
          >
            查看全部 →
          </a>
        ) : null
      }
      id="atv-reviews"
      {...(onOpenAll ? {} : { moreLink: { href, text: "查看全部 →" } })}
      title={getSubjectSectionCopy(isTV ? "tvReviews" : "movieReviews")}
    >
      <div class="atv-reviews">
        {reviews.map((review) => {
          const voteState = getVoteState?.(review);
          return (
            <ReviewCard
              {...(canVote ? { canVote } : {})}
              key={review.id}
              {...(onAuthenticationRequired
                ? { onAuthenticationRequired }
                : {})}
              onOpen={onOpen}
              {...(onVote ? { onVote } : {})}
              {...(onVoteStateChange ? { onVoteStateChange } : {})}
              review={review}
              {...(voteState ? { voteState } : {})}
            />
          );
        })}
      </div>
    </Section>
  );
};

export { ReviewsSection };
