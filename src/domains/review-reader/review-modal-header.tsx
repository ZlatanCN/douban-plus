import { Stars } from "@/shared/components/common/stars";

import type { Review } from "./domain";
import { reviewDisplayName } from "./review-identity";
import { SpoilerNote } from "./spoiler-note";

type ReviewModalHeaderProps = {
  review: Review;
};

const ReviewModalHeader = ({ review }: ReviewModalHeaderProps) => {
  const name = reviewDisplayName(review.name);
  return (
    <div class="atv-review-modal-header">
      <div class="atv-review-modal-header-primary">
        <div
          class="atv-review-modal-title"
          id="atv-review-modal-title"
          tabindex={-1}
        >
          {review.title}
        </div>
        {review.stars > 0 ? (
          <Stars
            className="atv-review-modal-stars"
            outOfFive
            score={review.stars}
          />
        ) : null}
      </div>
      <div class="atv-review-modal-header-meta">
        <div class="atv-review-modal-byline">
          <div
            class="atv-review-modal-avatar"
            style={
              review.avatar
                ? { backgroundImage: `url("${review.avatar}")` }
                : undefined
            }
          >
            {review.avatar ? null : name.slice(0, 1).toUpperCase()}
          </div>
          <div class="atv-review-modal-byline-text">
            <span class="atv-review-modal-byline-name">{name}</span>
            {review.time ? (
              <span class="atv-review-modal-byline-time">· {review.time}</span>
            ) : null}
          </div>
        </div>
        {review.spoiler ? <SpoilerNote compact /> : null}
      </div>
    </div>
  );
};

export { ReviewModalHeader };
