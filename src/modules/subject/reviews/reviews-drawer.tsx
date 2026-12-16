import type { ComponentChildren } from "preact";

import type { ReviewSortKey, SubjectReview } from "@/domains/subject-reviews";
import { SafeImage } from "@/shared/components/common/safe-image";
import { Stars } from "@/shared/components/common/stars";
import type { ScoreFilterKey } from "@/shared/utils/rating-bands";

import { FeedbackDrawer } from "../navigation/feedback-drawer";
import type { DistributionSegment } from "../navigation/feedback-drawer-header";
import { getSubjectSectionCopy } from "../navigation/section-copy";

type ReviewsDrawerProps = {
  doc: Document;
  isTV: boolean;
  onClose: () => void;
  onWrite?: (trigger: HTMLButtonElement) => void;
  overlayContent?: ComponentChildren;
  surfaceInert?: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  score: ScoreFilterKey;
  onScoreChange: (score: ScoreFilterKey) => void;
  sort: ReviewSortKey;
  onSortChange: (sort: ReviewSortKey) => void;
  counts: Readonly<Partial<Record<ScoreFilterKey, number>>>;
  distribution: readonly DistributionSegment[];
  reviews: readonly SubjectReview[];
  status: "loading" | "error" | "ready";
  tail: "loading" | "error" | "more" | "done";
  total: number | undefined;
  totalLoaded: number;
  totalShown: number;
  showSkeleton: boolean;
  noFriends: boolean;
  onRetry: () => void;
  onMore: () => void;
  onOpenReview: (review: SubjectReview, trigger: HTMLButtonElement) => void;
  renderVote: (review: SubjectReview) => ComponentChildren;
  onReset: () => void;
};

const reviewDatePattern = /^\d{4}-\d{2}-\d{2}/u;
const replyCountPattern = /^(?<count>[\d,]+)\s*回应$/u;
const reviewMonth = (review: SubjectReview | undefined) =>
  review?.time.match(reviewDatePattern)?.[0].slice(0, 7);

const ReviewRow = ({
  onOpenReview,
  renderVote,
  review,
}: Pick<ReviewsDrawerProps, "onOpenReview" | "renderVote"> & {
  review: SubjectReview;
}) => {
  const { author, reply, stars, time, title } = review;
  const [initial] = author.name;
  const avatarColor = (initial?.codePointAt(0) ?? 0) % 8;
  const replyCount = reply?.label.match(replyCountPattern)?.groups?.count;
  return (
    <article class="atv-comments-drawer-row atv-reviews-drawer-row">
      <button
        aria-haspopup="dialog"
        aria-label={`展开阅读：${title}`}
        class="atv-review-open-button"
        onClick={(event) => onOpenReview(review, event.currentTarget)}
        type="button"
      />
      <div class="atv-comments-drawer-row-top atv-reviews-drawer-byline">
        <span
          aria-hidden="true"
          class="atv-comments-drawer-avatar"
          data-color={avatarColor}
        >
          <SafeImage alt="" fallback={initial} src={author.avatar} />
        </span>
        {author.href ? (
          <a class="atv-comments-drawer-row-author" href={author.href}>
            {author.name}
          </a>
        ) : (
          <span class="atv-comments-drawer-row-author">{author.name}</span>
        )}
        {stars > 0 || time ? (
          <span class="atv-comments-drawer-row-meta">
            <span aria-hidden="true" class="atv-comments-drawer-row-sep">
              ·
            </span>
            {stars > 0 ? (
              <>
                <span class="atv-sr-only">{stars} 星</span>
                <span aria-hidden="true">
                  <Stars
                    className="atv-comments-drawer-stars"
                    outOfFive
                    score={stars}
                  />
                </span>
              </>
            ) : null}
            {stars > 0 && time ? (
              <span aria-hidden="true" class="atv-comments-drawer-row-sep">
                ·
              </span>
            ) : null}
            {time ? (
              <time dateTime={time.match(reviewDatePattern)?.[0]}>{time}</time>
            ) : null}
          </span>
        ) : null}
      </div>
      <h3 class="atv-review-title">
        {title}
        {review.spoiler ? (
          <span class="atv-reviews-drawer-spoiler">剧透</span>
        ) : null}
      </h3>
      <p class="atv-review-excerpt">{review.content}</p>
      <div class="atv-reviews-drawer-foot">
        {reply ? (
          <span class="atv-review-reply">
            {replyCount ? `回应 ${replyCount}` : reply.label}
          </span>
        ) : null}
        <span aria-hidden="true" class="atv-review-readmore">
          展开阅读
        </span>
        <div class="atv-review-actions">{renderVote(review)}</div>
      </div>
    </article>
  );
};

const ReviewsDrawer = (props: ReviewsDrawerProps) => {
  const {
    distribution,
    doc,
    isTV,
    onOpenReview,
    query,
    renderVote,
    reviews,
    sort,
    status,
    totalLoaded,
  } = props;
  const reviewLabel = getSubjectSectionCopy(
    isTV ? "tvReviews" : "movieReviews"
  );
  return (
    <FeedbackDrawer
      {...props}
      alwaysShowManualMore
      canAutoLoad={
        Boolean(doc.defaultView?.IntersectionObserver) &&
        (reviews.length > 0 || !query.trim())
      }
      distribution={
        status === "ready" && reviews.length > 0 && !query.trim()
          ? distribution
          : []
      }
      drawerId="atv-reviews-drawer"
      emptyFollowsTitle={`友邻还没有人写${reviewLabel}`}
      emptySearchDetail={`换个关键词，或者清除筛选看看全部${reviewLabel}。`}
      focusSurface
      getMonth={reviewMonth}
      items={reviews}
      kind="review"
      label={reviewLabel}
      {...(status === "ready" ? { loaded: totalLoaded } : {})}
      manualMoreLabel="加载更多"
      overlayClassName="atv-modal-overlay atv-comments-drawer-overlay atv-reviews-drawer-overlay"
      renderRow={(review) => (
        <ReviewRow
          onOpenReview={onOpenReview}
          renderVote={renderVote}
          review={review}
        />
      )}
      showMonthDividers={sort !== "hot"}
      skeletonExtraLine
      spinnerSize="inline"
      surfaceClassName="atv-comments-drawer atv-reviews-drawer"
      unit="篇"
      unmatchedMoreHint={`已加载的${reviewLabel}中没有匹配结果`}
      writeLabel={`写${reviewLabel}`}
    />
  );
};

export { ReviewsDrawer };
export type { ReviewsDrawerProps };
