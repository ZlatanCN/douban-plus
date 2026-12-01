import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import { CommentComposer } from "@/shared/components/media-responses/comment-composer";
import {
  CommentByline,
  CommentQuote,
  CommentReplyButton,
} from "@/shared/components/media-responses/comment-item";
import { CommentEntry } from "@/shared/components/media-responses/comment-panel-controls";

import type {
  ReviewComment,
  ReviewCommentReplyTarget,
} from "./review-comments-api";
import { reviewDisplayName } from "./review-identity";
import type { ReviewCommentsController } from "./use-review-comments";

type ReviewCommentsProps = {
  active: boolean;
  comments: ReviewCommentsController;
  isAuthenticated: boolean;
  onLoginRequired?: (action: string) => void;
  voteControls: ComponentChildren;
};

const ReviewCommentRepliesPagination = ({
  comment,
  onLoadReplies,
}: Pick<ReviewCommentItemProps, "comment" | "onLoadReplies">) => {
  if (comment.nextReplyStart >= comment.totalReplies) {
    return null;
  }
  const remaining = comment.totalReplies - comment.nextReplyStart;
  if (comment.repliesLoading) {
    return (
      <div class="atv-photo-comment-replies-more">
        <output aria-live="polite" class="atv-photo-comments-loading-row">
          <LoadingSpinner size="inline" />
          <span class="atv-screen-reader-only">正在载入更多回复…</span>
        </output>
      </div>
    );
  }
  if (comment.repliesError) {
    return (
      <div class="atv-photo-comment-replies-more">
        <div
          aria-live="assertive"
          class="atv-photo-comments-load-error"
          role="alert"
        >
          <span>{comment.repliesError}</span>
          <button onClick={() => onLoadReplies(comment.id)} type="button">
            重试
          </button>
        </div>
      </div>
    );
  }
  const label =
    comment.replies.length === 0
      ? `展开 ${remaining} 条回复`
      : `展开更多回复（剩余 ${remaining} 条）`;
  return (
    <div class="atv-photo-comment-replies-more">
      <button
        class="atv-photo-comment-replies-toggle"
        onClick={() => onLoadReplies(comment.id)}
        type="button"
      >
        {label}
      </button>
    </div>
  );
};

type ReviewCommentItemProps = {
  comment: ReviewComment;
  isReply?: boolean;
  onLoadReplies: (commentId: string) => void;
  onReply: (comment: ReviewComment, rootCommentId: string) => void;
  rootCommentId: string;
};

const ReviewCommentItem = ({
  comment,
  isReply = false,
  onLoadReplies,
  onReply,
  rootCommentId,
}: ReviewCommentItemProps) => {
  const name = reviewDisplayName(comment.author.name);
  const replies = [...comment.replies, ...comment.pendingReplies];
  const byline = (
    <CommentByline
      actions={
        <CommentReplyButton
          name={name}
          onClick={() => onReply(comment, rootCommentId)}
        />
      }
      avatar={comment.author.avatar}
      date={comment.createdAt}
      href={comment.author.url}
      name={name}
      nested={isReply}
    />
  );

  if (isReply) {
    const quote = comment.reference;
    return (
      <div class="atv-photo-comment-reply">
        {byline}
        {quote && quote.id !== rootCommentId ? (
          <CommentQuote
            author={reviewDisplayName(quote.author)}
            text={quote.text}
          />
        ) : null}
        <p class="atv-photo-comment-reply-body">{comment.text}</p>
      </div>
    );
  }

  return (
    <article class="atv-photo-comment">
      {byline}
      <p class="atv-photo-comment-copy">{comment.text}</p>
      {replies.length > 0 ? (
        <div aria-label="回复" class="atv-photo-comment-replies">
          {replies.map((reply) => (
            <ReviewCommentItem
              comment={reply}
              isReply
              key={reply.id}
              onLoadReplies={onLoadReplies}
              onReply={onReply}
              rootCommentId={comment.id}
            />
          ))}
        </div>
      ) : null}
      <ReviewCommentRepliesPagination
        comment={comment}
        onLoadReplies={onLoadReplies}
      />
    </article>
  );
};

const ReviewComments = ({
  active,
  comments,
  isAuthenticated,
  onLoginRequired,
  voteControls,
}: ReviewCommentsProps) => {
  const listRef = useRef<HTMLElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [replyTarget, setReplyTarget] =
    useState<ReviewCommentReplyTarget | null>(null);
  const [syncToStatus, setSyncToStatus] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState("");
  const [submitFailed, setSubmitFailed] = useState(false);
  const {
    hasMore: hasMoreComments,
    isLoadingMore,
    loadMore,
    loadMoreError,
    status,
  } = comments;
  const commentCount = comments.comments.length;

  useEffect(() => {
    const list = listRef.current;
    const sentinel = sentinelRef.current;
    if (
      !active ||
      !list ||
      !sentinel ||
      !hasMoreComments ||
      isLoadingMore ||
      loadMoreError ||
      status !== "loaded" ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          loadMore();
        }
      },
      { root: list, rootMargin: "0px 0px 240px 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    active,
    commentCount,
    hasMoreComments,
    isLoadingMore,
    loadMore,
    loadMoreError,
    status,
  ]);

  const openComposer = useCallback(
    (target: ReviewCommentReplyTarget | null = null): void => {
      setSubmitMessage("");
      setSubmitFailed(false);
      if (!isAuthenticated) {
        onLoginRequired?.("评论这篇影评");
        return;
      }
      if (comments.canComment === false) {
        return;
      }
      setReplyTarget(target);
      setComposerOpen(true);
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
    [comments.canComment, isAuthenticated, onLoginRequired]
  );

  const handleReply = useCallback(
    (comment: ReviewComment, rootCommentId: string): void => {
      openComposer({
        author: comment.author.name,
        commentId: comment.id,
        rootCommentId,
        text: comment.text,
      });
    },
    [openComposer]
  );

  const handleCloseComposer = (): void => {
    setComposerOpen(false);
    setReplyTarget(null);
  };

  const handleLoadMore = (): void => {
    comments.loadMore();
  };

  const handleLoadReplies = (commentId: string): void => {
    comments.loadReplies(commentId);
  };

  const handleRetry = (): void => {
    comments.retry();
  };

  const handleSubmit = async (): Promise<void> => {
    setSubmitMessage("");
    setSubmitFailed(false);
    setIsSubmitting(true);
    try {
      await comments.submit(draft, syncToStatus, image, replyTarget);
      setDraft("");
      setSyncToStatus(false);
      setImage(null);
      setReplyTarget(null);
      setComposerOpen(false);
      setSubmitMessage("评论已发送");
    } catch (error) {
      setSubmitFailed(true);
      setSubmitMessage(
        error instanceof Error ? error.message : "评论发送失败，请稍后重试"
      );
    }
    setIsSubmitting(false);
  };

  const renderLoadMore = () => {
    if (!comments.hasMore) {
      return null;
    }
    if (comments.loadMoreError) {
      return (
        <div
          aria-live="assertive"
          class="atv-photo-comments-load-error"
          role="alert"
        >
          <span>{comments.loadMoreError}</span>
          <button onClick={handleLoadMore} type="button">
            重试
          </button>
        </div>
      );
    }
    if (comments.isLoadingMore) {
      return (
        <output aria-live="polite" class="atv-photo-comments-loading-row">
          <LoadingSpinner size="inline" />
          <span class="atv-screen-reader-only">正在载入更多评论…</span>
        </output>
      );
    }
    if (typeof IntersectionObserver === "undefined") {
      return (
        <button
          class="atv-photo-comments-load-fallback"
          onClick={handleLoadMore}
          type="button"
        >
          加载更多评论
        </button>
      );
    }
    return (
      <span aria-hidden="true" class="atv-photo-comments-load-hint">
        继续下滑查看更早评论
      </span>
    );
  };

  const renderCommentEntry = () => {
    if (!isAuthenticated) {
      return (
        <div class="atv-photo-comment-login">
          <span>登录后可以评论这篇影评</span>
          <button
            onClick={() => onLoginRequired?.("评论这篇影评")}
            type="button"
          >
            登录豆瓣 <span aria-hidden="true">↗</span>
          </button>
        </div>
      );
    }
    if (comments.canComment === false) {
      return (
        <p class="atv-review-comments-composer-message">这篇影评暂时不能评论</p>
      );
    }
    return <CommentEntry label="写下评论" onClick={() => openComposer()} />;
  };

  const renderComposer = () => {
    if (!composerOpen) {
      return (
        <div class="atv-photo-comments-dock-compact atv-review-comment-dock-row">
          {renderCommentEntry()}
          {voteControls}
        </div>
      );
    }

    return (
      <CommentComposer
        attachment={{
          accept: "image/jpg,image/jpeg,image/bmp,image/gif,image/png",
          file: image,
          onChange: setImage,
        }}
        broadcast={{
          checked: syncToStatus,
          onChange: setSyncToStatus,
        }}
        draft={draft}
        draftId="atv-review-comment-draft"
        isSubmitting={isSubmitting}
        label="评论"
        message={submitMessage}
        onCancel={handleCloseComposer}
        onCancelReply={() => setReplyTarget(null)}
        onDraftChange={setDraft}
        onSubmit={handleSubmit}
        placeholder="写下你的评论…"
        reply={
          replyTarget
            ? { author: replyTarget.author, content: replyTarget.text }
            : null
        }
        submitFailed={submitFailed}
        textareaRef={textareaRef}
      />
    );
  };

  const renderCommentList = () => {
    if (comments.status === "loading") {
      return (
        <output aria-live="polite" class="atv-photo-comments-state">
          <LoadingSpinner />
          <span class="atv-screen-reader-only">正在加载评论…</span>
        </output>
      );
    }
    if (comments.status === "error") {
      return (
        <output aria-live="assertive" class="atv-photo-comments-state is-error">
          <span>{comments.error}</span>
          <button
            class="atv-photo-comments-load-fallback"
            onClick={handleRetry}
            type="button"
          >
            重试
          </button>
        </output>
      );
    }
    if (comments.comments.length === 0) {
      return <p class="atv-photo-comments-state">还没有评论，写下第一条吧。</p>;
    }
    return [...comments.comments, ...comments.pendingComments].map(
      (comment) => (
        <ReviewCommentItem
          comment={comment}
          key={comment.id}
          onLoadReplies={handleLoadReplies}
          onReply={handleReply}
          rootCommentId={comment.id}
        />
      )
    );
  };

  return (
    <>
      <section
        aria-busy={
          comments.status === "loading" || comments.isLoadingMore
            ? "true"
            : "false"
        }
        aria-label="影评评论列表"
        class="atv-photo-comments-list atv-review-comments-list"
        ref={listRef}
      >
        {renderCommentList()}
        {comments.status === "loaded" && comments.hasMore ? (
          <div class="atv-photo-comments-load-more" ref={sentinelRef}>
            {renderLoadMore()}
          </div>
        ) : null}
      </section>
      <footer class="atv-photo-comments-dock">
        {renderComposer()}
        {!composerOpen && submitMessage ? (
          <output
            aria-live={submitFailed ? "assertive" : "polite"}
            class={`atv-photo-comment-status${submitFailed ? " is-error" : ""}`}
          >
            {submitMessage}
          </output>
        ) : null}
      </footer>
    </>
  );
};

export { ReviewComments };
