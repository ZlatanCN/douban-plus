import { ReviewModal } from "./review-modal";
import type { ReviewModalProps } from "./review-modal";
import { useReviewComments } from "./use-review-comments";
import { useReviewContent } from "./use-review-content";

type ReviewContentModalProps = Omit<
  ReviewModalProps,
  "comments" | "content"
> & {
  showComments?: boolean;
};
const ReviewContentModal = ({
  review,
  showComments = false,
  ...props
}: ReviewContentModalProps) => {
  const comments = useReviewComments(
    review.id,
    showComments,
    props.isAuthenticated ?? false
  );
  const content = useReviewContent(review.id);
  return (
    <ReviewModal
      {...props}
      comments={comments}
      content={content}
      review={review}
    />
  );
};
export { ReviewContentModal };
export type { ReviewContentModalProps };
