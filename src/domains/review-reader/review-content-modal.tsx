import { useState } from "preact/hooks";

import { reviewSourceUrl } from "./review-identity";
import { ReviewModal } from "./review-modal";
import type { ReviewModalProps } from "./review-modal";
import { reviewVoteApi } from "./review-vote-state";
import type { ReviewVoteState } from "./review-vote-state";
import { useReviewComments } from "./use-review-comments";
import { useReviewContent } from "./use-review-content";

type ReviewContentModalProps = Omit<ReviewModalProps, "comments" | "content">;
const ReviewContentModal = ({
  onVote,
  onVoteStateChange,
  review,
  voteState,
  ...props
}: ReviewContentModalProps) => {
  const reviewUrl = reviewSourceUrl(review);
  const comments = useReviewComments(
    review.id,
    props.isAuthenticated ?? false,
    reviewUrl
  );
  const content = useReviewContent(review.id, reviewUrl);
  const [localVote, setLocalVote] = useState<{
    id: string;
    state: ReviewVoteState;
  }>();
  const nativeVotes = content.status === "loaded" ? content.votes : undefined;
  const visibleVoteState =
    voteState ??
    (localVote?.id === review.id ? localVote.state : nativeVotes?.state);
  const handleVoteStateChange: NonNullable<
    ReviewModalProps["onVoteStateChange"]
  > =
    onVoteStateChange ??
    ((item, state, options) => {
      setLocalVote({ id: item.id, state });
      if (options?.persist) {
        reviewVoteApi.persist(item, state);
      }
    });
  const avatar =
    review.avatar ||
    (content.status === "loaded" ? content.authorAvatar : undefined);
  return (
    <ReviewModal
      {...props}
      comments={comments}
      content={content}
      {...(onVote && (voteState || !nativeVotes?.isOwner) ? { onVote } : {})}
      onVoteStateChange={handleVoteStateChange}
      review={avatar ? { ...review, avatar } : review}
      showVotes={props.showVotes ?? visibleVoteState !== undefined}
      {...(visibleVoteState ? { voteState: visibleVoteState } : {})}
    />
  );
};
export { ReviewContentModal };
export type { ReviewContentModalProps };
