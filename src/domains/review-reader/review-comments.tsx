import type { TargetedSubmitEvent } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import { ModalCloseButton } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";
import type { VotePersistOptions } from "@/shared/voting/vote-state";

import type { AccountActionGuard, Review, ReviewVoteCallback } from "./domain";
import type {
  ReviewComment,
  ReviewCommentReplyTarget,
} from "./review-comments-api";
import { reviewDisplayName } from "./review-identity";
import { ReviewModalHeader } from "./review-modal-header";
import { ReviewVoteButtons } from "./review-vote-buttons";
import type { ReviewVoteDirection, ReviewVoteState } from "./review-vote-state";
import type { ReviewCommentsController } from "./use-review-comments";

type ReviewCommentsProps = {
  canVote?: AccountActionGuard;
  comments: ReviewCommentsController;
  isAuthenticated: boolean;
  onLoginRequired?: (action: string) => void;
  onVote?: ReviewVoteCallback;
  onVoteAuthenticationRequired?: (
    review: Review,
    direction: ReviewVoteDirection
  ) => void;
  onVoteStateChange?: (
    review: Review,
    state: ReviewVoteState,
    options?: VotePersistOptions
  ) => void;
  review: Review;
  showVotes?: boolean;
  voteState?: ReviewVoteState;
};

const ReviewCommentRepliesPagination = ({
  comment,
  onLoadReplies,
}: Pick<ReviewCommentItemProps, "comment" | "onLoadReplies">) => {
  if (comment.nextReplyStart >= comment.totalReplies) {
    return null;
  }
  if (comment.repliesLoading) {
    return (
      <div class="atv-photo-comments-load-more">
        <output aria-live="polite" class="atv-photo-comments-loading-row">
          <span aria-hidden="true" class="atv-spinner" />
          <span>正在载入更多回复…</span>
        </output>
      </div>
    );
  }
  if (comment.repliesError) {
    return (
      <div class="atv-photo-comments-load-more">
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
  return (
    <div class="atv-photo-comments-load-more">
      <button
        class="atv-photo-comments-load-fallback"
        onClick={() => onLoadReplies(comment.id)}
        type="button"
      >
        加载更多回复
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

  if (isReply) {
    return (
      <div class="atv-photo-comment-reply">
        {comment.author.url ? (
          <a
            href={comment.author.url}
            rel="noopener noreferrer"
            target="_blank"
          >
            {name}
          </a>
        ) : (
          <strong>{name}</strong>
        )}
        <span>{comment.text}</span>
        {comment.createdAt ? (
          <time class="atv-photo-comment-time">{comment.createdAt}</time>
        ) : null}
        <button
          aria-label={`回应${name}`}
          class="atv-photo-comment-reply-action"
          onClick={() => onReply(comment, rootCommentId)}
          type="button"
        >
          回应
        </button>
        {replies.length > 0 ? (
          <div class="atv-photo-comment-replies">
            {replies.map((reply) => (
              <ReviewCommentItem
                comment={reply}
                isReply
                key={reply.id}
                onLoadReplies={onLoadReplies}
                onReply={onReply}
                rootCommentId={rootCommentId}
              />
            ))}
          </div>
        ) : null}
        <ReviewCommentRepliesPagination
          comment={comment}
          onLoadReplies={onLoadReplies}
        />
      </div>
    );
  }

  return (
    <article class="atv-photo-comment">
      <div class="atv-photo-comment-author-row">
        {comment.author.avatar ? (
          <img
            alt=""
            class="atv-photo-comment-avatar"
            src={comment.author.avatar}
          />
        ) : (
          <span aria-hidden="true" class="atv-photo-comment-avatar is-fallback">
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div class="atv-photo-comment-author-meta">
          {comment.author.url ? (
            <a
              class="atv-photo-comment-author"
              href={comment.author.url}
              rel="noopener noreferrer"
              target="_blank"
            >
              {name}
            </a>
          ) : (
            <span class="atv-photo-comment-author">{name}</span>
          )}
          {comment.createdAt ? (
            <time class="atv-photo-comment-time">{comment.createdAt}</time>
          ) : null}
        </div>
      </div>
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
      <div class="atv-photo-comment-actions">
        <button
          aria-label={`回应${name}`}
          class="atv-photo-comment-reply-action"
          onClick={() => onReply(comment, comment.id)}
          type="button"
        >
          回应
        </button>
      </div>
    </article>
  );
};

const ReviewComments = ({
  canVote,
  comments,
  isAuthenticated,
  onLoginRequired,
  onVote,
  onVoteAuthenticationRequired,
  onVoteStateChange,
  review,
  showVotes = true,
  voteState,
}: ReviewCommentsProps) => {
  const close = useModalClose();
  const listRef = useRef<HTMLElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [replyTarget, setReplyTarget] =
    useState<ReviewCommentReplyTarget | null>(null);
  const [syncToStatus, setSyncToStatus] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState("");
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
    if (!image) {
      setImagePreview("");
      return;
    }
    const preview = URL.createObjectURL(image);
    setImagePreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [image]);

  useEffect(() => {
    const list = listRef.current;
    const sentinel = sentinelRef.current;
    if (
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

  const handleRemoveImage = (): void => {
    setImage(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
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

  const handleSubmit = async (
    event: TargetedSubmitEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault();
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

  const renderVoteControls = () => {
    if (!showVotes) {
      return null;
    }
    return (
      <fieldset aria-label="影评投票" class="atv-review-comment-votes">
        <ReviewVoteButtons
          {...(canVote ? { canVote } : {})}
          {...(onVoteAuthenticationRequired
            ? { onAuthenticationRequired: onVoteAuthenticationRequired }
            : {})}
          {...(onVote ? { onVote } : {})}
          {...(onVoteStateChange ? { onStateChange: onVoteStateChange } : {})}
          review={review}
          {...(voteState ? { state: voteState } : {})}
        />
      </fieldset>
    );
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
          <span aria-hidden="true" class="atv-spinner" />
          <span>正在载入更多评论…</span>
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
    return (
      <button
        aria-label="写下你对这篇影评的评论"
        class="atv-photo-comment-entry"
        onClick={() => openComposer()}
        type="button"
      >
        <span>写下你对这篇影评的评论…</span>
        <span aria-hidden="true">↗</span>
      </button>
    );
  };

  const renderComposer = () => {
    if (!composerOpen) {
      return (
        <div class="atv-review-comment-dock-row">
          <div class="atv-review-comment-dock-entry">
            {renderCommentEntry()}
          </div>
          {renderVoteControls()}
        </div>
      );
    }

    const draftId = "atv-review-comment-draft";
    const imageInputId = "atv-review-comment-image";
    return (
      <form class="atv-photo-comment-composer" onSubmit={handleSubmit}>
        <div class="atv-photo-comment-composer-heading">
          <span>{replyTarget ? `回复 ${replyTarget.author}` : "写下评论"}</span>
          <button onClick={handleCloseComposer} type="button">
            收起
          </button>
        </div>
        {replyTarget ? (
          <div class="atv-photo-comment-reply-context">
            <div>
              <span>回复</span>
              <strong>{replyTarget.author}</strong>
            </div>
            <p>{replyTarget.text}</p>
            <button onClick={() => setReplyTarget(null)} type="button">
              取消回复
            </button>
          </div>
        ) : null}
        <label class="atv-screen-reader-only" htmlFor={draftId}>
          {replyTarget ? "写下你的回复" : "写下你的评论"}
        </label>
        <div class="atv-review-comment-input-row">
          <textarea
            disabled={isSubmitting}
            id={draftId}
            onInput={(event) => setDraft(event.currentTarget.value)}
            placeholder={replyTarget ? "写下你的回复…" : "写下你的评论…"}
            ref={textareaRef}
            rows={3}
            value={draft}
          />
          {renderVoteControls()}
        </div>
        {imagePreview && image ? (
          <div class="atv-review-comment-image-preview">
            <img alt="" src={imagePreview} />
            <span>{image.name}</span>
            <button
              disabled={isSubmitting}
              onClick={handleRemoveImage}
              type="button"
            >
              移除图片
            </button>
          </div>
        ) : null}
        <div class="atv-photo-comment-composer-footer">
          <div class="atv-review-comment-composer-options">
            <label class="atv-photo-comment-share">
              <input
                checked={syncToStatus}
                disabled={isSubmitting}
                onChange={(event) =>
                  setSyncToStatus(event.currentTarget.checked)
                }
                type="checkbox"
              />
              转发到广播
            </label>
            <button
              class="atv-review-comment-image-button"
              disabled={isSubmitting || Boolean(image)}
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              添加图片
            </button>
            <input
              accept="image/jpg,image/jpeg,image/bmp,image/gif,image/png"
              aria-hidden="true"
              class="atv-screen-reader-only"
              disabled={isSubmitting || Boolean(image)}
              id={imageInputId}
              onChange={(event) =>
                setImage(event.currentTarget.files?.[0] ?? null)
              }
              ref={fileInputRef}
              tabIndex={-1}
              type="file"
            />
          </div>
          <div class="atv-photo-comment-composer-actions">
            <button
              class="is-secondary"
              disabled={isSubmitting}
              onClick={handleCloseComposer}
              type="button"
            >
              取消
            </button>
            <button
              disabled={isSubmitting || (!draft.trim() && !image)}
              type="submit"
            >
              {isSubmitting ? "发送中…" : "发送评论"}
            </button>
          </div>
        </div>
        {submitMessage ? (
          <output
            aria-live={submitFailed ? "assertive" : "polite"}
            class={`atv-photo-comment-status${submitFailed ? " is-error" : ""}`}
          >
            {submitMessage}
          </output>
        ) : null}
      </form>
    );
  };

  const renderCommentCount = () => {
    if (comments.status === "loaded") {
      return `${comments.total} 条评论`;
    }
    if (comments.status === "loading") {
      return "正在加载评论";
    }
    return "评论暂不可用";
  };

  const renderCommentList = () => {
    if (comments.status === "loading") {
      return (
        <output aria-live="polite" class="atv-photo-comments-state">
          <span aria-hidden="true" class="atv-spinner" />
          <span>正在加载评论…</span>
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
    <aside
      aria-labelledby="atv-review-modal-title"
      class="atv-photo-comments-panel"
    >
      <header class="atv-photo-comments-header atv-review-comments-panel-header">
        <div class="atv-review-comments-panel-header-content">
          <ReviewModalHeader review={review} />
          <span aria-live="polite" class="atv-review-comments-count">
            {renderCommentCount()}
          </span>
        </div>
        <ModalCloseButton
          ariaLabel="关闭影评"
          className="atv-photo-comments-close"
          onClick={close}
          size={18}
        />
      </header>
      <section
        aria-busy={
          comments.status === "loading" || comments.isLoadingMore
            ? "true"
            : "false"
        }
        aria-label="影评评论列表"
        class="atv-photo-comments-list"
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
    </aside>
  );
};

export { ReviewComments };
