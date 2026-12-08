import type { ComponentChildren } from "preact";

import type {
  CommentSortKey,
  ScoreFilterKey,
  SubjectComment,
} from "@/domains/subject-comments/domain";
import { SafeImage } from "@/shared/components/common/safe-image";
import { Stars } from "@/shared/components/common/stars";

import { FeedbackDrawer } from "../navigation/feedback-drawer";
import type { DistributionSegment } from "../navigation/feedback-drawer-header";
import { getSubjectSectionCopy } from "../navigation/section-copy";

type CommentsDrawerProps = {
  doc: Document;
  onClose: () => void;
  onWrite?: (trigger: HTMLButtonElement) => void;
  overlayContent?: ComponentChildren;
  surfaceInert?: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  score: ScoreFilterKey;
  onScoreChange: (score: ScoreFilterKey) => void;
  sort: CommentSortKey;
  onSortChange: (sort: CommentSortKey) => void;
  counts: Readonly<Partial<Record<ScoreFilterKey, number>>>;
  distribution: readonly DistributionSegment[];
  comments: readonly SubjectComment[];
  status: "loading" | "error" | "ready";
  tail: "loading" | "error" | "more" | "done";
  total: number | undefined;
  totalShown: number;
  showSkeleton: boolean;
  noFriends: boolean;
  onRetry: () => void;
  onMore: () => void;
  renderVote: (comment: SubjectComment) => ComponentChildren;
  onReset: () => void;
};

const commentDatePattern = /^\d{4}-\d{2}-\d{2}/u;
const commentMonth = (comment: SubjectComment | undefined) =>
  comment?.time?.label.match(commentDatePattern)?.[0].slice(0, 7);

const CommentMetadata = ({
  rating,
  time,
}: Pick<SubjectComment, "rating" | "time">) => {
  if (rating === null && !time) {
    return null;
  }
  return (
    <span class="atv-comments-drawer-row-meta">
      {typeof rating === "number" ? (
        <>
          <span class="atv-sr-only">{rating} 星</span>
          <span aria-hidden="true">
            <Stars
              className="atv-comments-drawer-stars"
              outOfFive
              score={rating}
            />
          </span>
        </>
      ) : null}
      {rating !== null && time ? (
        <span aria-hidden="true" class="atv-comments-drawer-row-sep">
          ·
        </span>
      ) : null}
      {time ? (
        <time dateTime={time.label.match(commentDatePattern)?.[0]}>
          {time.label}
        </time>
      ) : null}
    </span>
  );
};

const CommentRow = ({
  comment,
  renderVote,
}: {
  comment: SubjectComment;
  renderVote: CommentsDrawerProps["renderVote"];
}) => {
  const { author, rating, time } = comment;
  const [initial] = author.name;
  const avatarColor = (initial?.codePointAt(0) ?? 0) % 8;
  return (
    <article class="atv-comments-drawer-row">
      <div class="atv-comments-drawer-row-top">
        <span
          aria-hidden="true"
          class="atv-comments-drawer-avatar"
          data-color={avatarColor}
        >
          <SafeImage alt="" fallback={initial} src={author.avatar} />
        </span>
        <div class="atv-comments-drawer-row-ident">
          {author.href ? (
            <a class="atv-comments-drawer-row-author" href={author.href}>
              {author.name}
            </a>
          ) : (
            <span class="atv-comments-drawer-row-author">{author.name}</span>
          )}
          <CommentMetadata rating={rating} time={time} />
        </div>
        <div class="atv-comments-drawer-vote-control">
          {renderVote(comment)}
        </div>
      </div>
      <p class="atv-comments-drawer-row-body">{comment.content}</p>
    </article>
  );
};

const CommentsDrawer = (props: CommentsDrawerProps) => {
  const {
    comments,
    distribution,
    doc,
    query,
    renderVote,
    score,
    sort,
    status,
  } = props;
  return (
    <FeedbackDrawer
      {...props}
      canAutoLoad={
        Boolean(doc.defaultView?.IntersectionObserver) &&
        (comments.length > 0 || (!query.trim() && score === "all"))
      }
      distribution={status === "ready" ? distribution : []}
      drawerId="atv-comments-drawer"
      emptyFollowsTitle="友邻还没有人评价"
      emptySearchDetail="试试其他关键词，或者换一个评价筛选。"
      getMonth={commentMonth}
      items={comments}
      kind="comment"
      label={getSubjectSectionCopy("comments")}
      manualMoreLabel="继续查看短评"
      overlayClassName="atv-modal-overlay atv-comments-drawer-overlay"
      renderRow={(comment) => (
        <CommentRow comment={comment} renderVote={renderVote} />
      )}
      showMonthDividers={sort === "new"}
      surfaceClassName="atv-comments-drawer"
      unit="条"
      writeLabel="我要写短评"
    />
  );
};

export { CommentsDrawer };
