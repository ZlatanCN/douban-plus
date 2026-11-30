import { Stars } from "@/shared/components/common/stars";

import type { Review } from "./domain";
import { reviewDisplayName } from "./review-identity";
import { SpoilerNote } from "./spoiler-note";

type ReviewModalHeaderProps = {
  commentCount?: string;
  review: Review;
};

const ReviewModalHeader = ({
  commentCount,
  review,
}: ReviewModalHeaderProps) => {
  const name = reviewDisplayName(review.name);
  const profileUrl = review.link.trim();
  const hasSecondary = Boolean(review.time || commentCount);
  return (
    <div class="atv-review-modal-header">
      <div
        class="atv-review-modal-title"
        id="atv-review-modal-title"
        tabindex={-1}
      >
        {review.title}
      </div>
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
          <div class="atv-review-modal-byline-primary">
            {profileUrl ? (
              <a
                class="atv-review-modal-byline-name"
                href={profileUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                {name}
              </a>
            ) : (
              <span class="atv-review-modal-byline-name">{name}</span>
            )}
            {review.stars > 0 ? (
              <Stars
                className="atv-review-modal-stars"
                outOfFive
                score={review.stars}
              />
            ) : null}
            {review.spoiler ? <SpoilerNote compact /> : null}
          </div>
          {hasSecondary ? (
            <div class="atv-review-modal-byline-secondary">
              {review.time ? (
                <span class="atv-review-modal-byline-time">{review.time}</span>
              ) : null}
              {commentCount ? (
                <span aria-live="polite" class="atv-review-comments-count">
                  {commentCount}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

export { ReviewModalHeader };
