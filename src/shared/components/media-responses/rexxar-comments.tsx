import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import { IconThumb } from "@/shared/components/common/icons";
import {
  BusyButtonContent,
  LoadingSpinner,
} from "@/shared/components/common/loading-spinner";
import type { RexxarComment } from "@/shared/utils/rexxar-comments";

import { CommentComposer } from "./comment-composer";
import {
  CommentByline,
  CommentQuote,
  CommentReplyButton,
} from "./comment-item";
import { CommentEntry } from "./comment-panel-controls";
import type {
  RexxarCommentsController,
  ThreadedRexxarReplyTarget,
} from "./use-rexxar-comments";

type RexxarCommentsProps = {
  active: boolean;
  comments: RexxarCommentsController;
  currentUserId?: string | null;
  dockStatus?: { error?: boolean; text: string } | null;
  draftId?: string;
  enableDelete?: boolean;
  enableLike?: boolean;
  isAuthenticated: boolean;
  listLabel?: string;
  noun?: "评论" | "回应";
  onLoginRequired?: (action: string) => void;
  showAuthorBadge?: boolean;
  showIpLocation?: boolean;
  subjectNoun?: "影评" | "日记" | "讨论";
  voteControls: ComponentChildren;
};

const displayName = (value: string): string => value.trim() || "匿名用户";

const IconTrash = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="13"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.75"
    viewBox="0 0 24 24"
    width="13"
  >
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
    <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
  </svg>
);

const CommentRepliesPagination = ({
  comment,
  onLoadReplies,
}: {
  comment: RexxarComment;
  onLoadReplies: (commentId: string) => void;
}) => {
  if (comment.nextReplyStart >= comment.totalReplies) {
    return null;
  }
  const remaining = comment.totalReplies - comment.nextReplyStart;
  if (comment.repliesLoading) {
    return (
      <div class="atv-photo-comment-replies-more">
        <output aria-live="polite" class="atv-photo-comments-loading-row">
          <LoadingSpinner size="inline" />
          <span class="atv-sr-only">正在载入更多回复…</span>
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

type RexxarCommentItemProps = {
  comment: RexxarComment;
  confirmDeleteId: string | null;
  currentUserId: string | null;
  deletingId: string | null;
  enableDelete: boolean;
  enableLike: boolean;
  isReply?: boolean;
  onCancelDelete: () => void;
  onConfirmDelete: (commentId: string, rootCommentId: string) => void;
  onLike: (commentId: string, rootCommentId: string) => void;
  onLoadReplies: (commentId: string) => void;
  onReply: (comment: RexxarComment, rootCommentId: string) => void;
  onRequestDelete: (commentId: string) => void;
  rootCommentId: string;
  showAuthorBadge: boolean;
  showIpLocation: boolean;
};

const RexxarCommentItem = ({
  comment,
  confirmDeleteId,
  currentUserId,
  deletingId,
  enableDelete,
  enableLike,
  isReply = false,
  onCancelDelete,
  onConfirmDelete,
  onLike,
  onLoadReplies,
  onReply,
  onRequestDelete,
  rootCommentId,
  showAuthorBadge,
  showIpLocation,
}: RexxarCommentItemProps) => {
  const name = displayName(comment.author.name);
  const replies = [...comment.replies, ...comment.pendingReplies];
  const canDelete =
    enableDelete &&
    Boolean(currentUserId && comment.author.id === currentUserId);
  const isConfirmingDelete = confirmDeleteId === comment.id;
  const isDeleting = deletingId === comment.id;
  const dateText =
    showIpLocation && comment.ipLocation
      ? [comment.createdAt, comment.ipLocation].filter(Boolean).join(" · ")
      : comment.createdAt;
  const likes = comment.likes ?? 0;

  const actions = (
    <>
      {enableLike ? (
        <div class="atv-discussion-comment-vote">
          <button
            aria-label={
              comment.liked ? `取消赞${name}的回应` : `赞${name}的回应`
            }
            aria-pressed={Boolean(comment.liked)}
            class="atv-photo-comment-reply-action atv-discussion-comment-vote-button"
            onClick={() => onLike(comment.id, rootCommentId)}
            type="button"
          >
            <IconThumb height="13" width="13" />
            {likes > 0 ? <span>{likes}</span> : null}
          </button>
        </div>
      ) : null}
      <CommentReplyButton
        name={name}
        onClick={() => onReply(comment, rootCommentId)}
      />
      {canDelete ? (
        <button
          aria-label="删除回应"
          class="atv-photo-comment-reply-action atv-comment-delete-action"
          disabled={isDeleting}
          onClick={() => onRequestDelete(comment.id)}
          title="删除"
          type="button"
        >
          <IconTrash />
        </button>
      ) : null}
    </>
  );

  const byline = (
    <CommentByline
      actions={actions}
      avatar={comment.author.avatar}
      badge={
        showAuthorBadge && comment.isAuthor ? (
          <span class="atv-comment-author-badge">作者</span>
        ) : null
      }
      date={dateText}
      href={comment.author.url}
      name={name}
      nested={isReply}
    />
  );

  const deleteConfirm = isConfirmingDelete ? (
    <div class="atv-comment-delete-confirm">
      <span>删除这条回应？</span>
      <button
        aria-busy={isDeleting}
        class="atv-comment-delete-confirm-btn atv-busy-btn"
        disabled={isDeleting}
        onClick={() => onConfirmDelete(comment.id, rootCommentId)}
        type="button"
      >
        <BusyButtonContent busy={isDeleting} busyLabel="正在删除回应">
          确认
        </BusyButtonContent>
      </button>
      <button
        class="atv-comment-delete-cancel-btn"
        disabled={isDeleting}
        onClick={onCancelDelete}
        type="button"
      >
        取消
      </button>
    </div>
  ) : null;

  if (isReply) {
    const quote = comment.reference;
    return (
      <div class="atv-photo-comment-reply">
        {byline}
        {quote && quote.id !== rootCommentId ? (
          <CommentQuote author={displayName(quote.author)} text={quote.text} />
        ) : null}
        <p class="atv-photo-comment-reply-body">{comment.text}</p>
        {deleteConfirm}
      </div>
    );
  }

  return (
    <article class="atv-photo-comment">
      {byline}
      <p class="atv-photo-comment-copy">{comment.text}</p>
      {deleteConfirm}
      {replies.length > 0 ? (
        <div aria-label="回复" class="atv-photo-comment-replies">
          {replies.map((reply) => (
            <RexxarCommentItem
              comment={reply}
              confirmDeleteId={confirmDeleteId}
              currentUserId={currentUserId}
              deletingId={deletingId}
              enableDelete={enableDelete}
              enableLike={enableLike}
              isReply
              key={reply.id}
              onCancelDelete={onCancelDelete}
              onConfirmDelete={onConfirmDelete}
              onLike={onLike}
              onLoadReplies={onLoadReplies}
              onReply={onReply}
              onRequestDelete={onRequestDelete}
              rootCommentId={comment.id}
              showAuthorBadge={showAuthorBadge}
              showIpLocation={showIpLocation}
            />
          ))}
        </div>
      ) : null}
      <CommentRepliesPagination
        comment={comment}
        onLoadReplies={onLoadReplies}
      />
    </article>
  );
};

const RexxarCommentsLoadMore = ({
  comments,
  noun,
  onLoadMore,
}: {
  comments: RexxarCommentsController;
  noun: "评论" | "回应";
  onLoadMore: () => void;
}) => {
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
        <button onClick={onLoadMore} type="button">
          重试
        </button>
      </div>
    );
  }
  if (comments.isLoadingMore) {
    return (
      <output aria-live="polite" class="atv-photo-comments-loading-row">
        <LoadingSpinner size="inline" />
        <span class="atv-sr-only">正在载入更多{noun}…</span>
      </output>
    );
  }
  if (typeof IntersectionObserver === "undefined") {
    return (
      <button
        class="atv-photo-comments-load-fallback"
        onClick={onLoadMore}
        type="button"
      >
        加载更多{noun}
      </button>
    );
  }
  return (
    <span aria-hidden="true" class="atv-photo-comments-load-hint">
      继续下滑查看更早{noun}
    </span>
  );
};

const RexxarCommentEntry = ({
  canComment,
  isAuthenticated,
  noun,
  onLoginRequired,
  onOpenComposer,
  subjectNoun,
}: {
  canComment: boolean | null;
  isAuthenticated: boolean;
  noun: "评论" | "回应";
  onLoginRequired?: (action: string) => void;
  onOpenComposer: () => void;
  subjectNoun: "影评" | "日记" | "讨论";
}) => {
  if (!isAuthenticated) {
    return (
      <div class="atv-photo-comment-login">
        <span>
          登录后可以{noun}这篇{subjectNoun}
        </span>
        <button
          onClick={() => onLoginRequired?.(`${noun}这篇${subjectNoun}`)}
          type="button"
        >
          登录豆瓣 <span aria-hidden="true">↗</span>
        </button>
      </div>
    );
  }
  if (canComment === false) {
    return (
      <p class="atv-review-comments-composer-message">
        这篇{subjectNoun}暂时不能{noun}
      </p>
    );
  }
  return <CommentEntry label={`写下${noun}`} onClick={onOpenComposer} />;
};

const resolveFooterMessage = (
  composerOpen: boolean,
  submitMessage: string,
  submitFailed: boolean,
  dockStatus: { error?: boolean; text: string } | null
): { error: boolean; text: string } | null => {
  if (composerOpen) {
    return null;
  }
  if (submitMessage) {
    return { error: submitFailed, text: submitMessage };
  }
  if (dockStatus?.text) {
    return { error: Boolean(dockStatus.error), text: dockStatus.text };
  }
  return null;
};

const RexxarCommentList = ({
  comments,
  confirmDeleteId,
  currentUserId,
  deletingId,
  enableDelete,
  enableLike,
  noun,
  onCancelDelete,
  onConfirmDelete,
  onLike,
  onLoadReplies,
  onReply,
  onRequestDelete,
  onRetry,
  showAuthorBadge,
  showIpLocation,
}: {
  comments: RexxarCommentsController;
  confirmDeleteId: string | null;
  currentUserId: string | null;
  deletingId: string | null;
  enableDelete: boolean;
  enableLike: boolean;
  noun: "评论" | "回应";
  onCancelDelete: () => void;
  onConfirmDelete: (commentId: string, rootCommentId: string) => void;
  onLike: (commentId: string, rootCommentId: string) => void;
  onLoadReplies: (commentId: string) => void;
  onReply: (comment: RexxarComment, rootCommentId: string) => void;
  onRequestDelete: (commentId: string) => void;
  onRetry: () => void;
  showAuthorBadge: boolean;
  showIpLocation: boolean;
}) => {
  if (comments.status === "loading") {
    return (
      <output aria-live="polite" class="atv-photo-comments-state">
        <LoadingSpinner />
        <span class="atv-sr-only">正在加载{noun}…</span>
      </output>
    );
  }
  if (comments.status === "error") {
    return (
      <output aria-live="assertive" class="atv-photo-comments-state is-error">
        <span>{comments.error}</span>
        <button
          class="atv-photo-comments-load-fallback"
          onClick={onRetry}
          type="button"
        >
          重试
        </button>
      </output>
    );
  }
  const items = [...comments.comments, ...comments.pendingComments];
  if (items.length === 0) {
    return <p class="atv-photo-comments-state">还没有{noun}，写下第一条吧。</p>;
  }
  return (
    <>
      {items.map((comment) => (
        <RexxarCommentItem
          comment={comment}
          confirmDeleteId={confirmDeleteId}
          currentUserId={currentUserId}
          deletingId={deletingId}
          enableDelete={enableDelete}
          enableLike={enableLike}
          key={comment.id}
          onCancelDelete={onCancelDelete}
          onConfirmDelete={onConfirmDelete}
          onLike={onLike}
          onLoadReplies={onLoadReplies}
          onReply={onReply}
          onRequestDelete={onRequestDelete}
          rootCommentId={comment.id}
          showAuthorBadge={showAuthorBadge}
          showIpLocation={showIpLocation}
        />
      ))}
    </>
  );
};

const useCommentsAutoLoad = (
  active: boolean,
  listRef: { current: HTMLElement | null },
  sentinelRef: { current: HTMLDivElement | null },
  comments: RexxarCommentsController
): void => {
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
    listRef,
    loadMore,
    loadMoreError,
    sentinelRef,
    status,
  ]);
};

const RexxarComments = (props: RexxarCommentsProps) => {
  const { active, comments, isAuthenticated, onLoginRequired, voteControls } =
    props;
  const currentUserId = props.currentUserId ?? null;
  const dockStatus = props.dockStatus ?? null;
  const draftId = props.draftId ?? "atv-review-comment-draft";
  const enableDelete = Boolean(props.enableDelete);
  const enableLike = Boolean(props.enableLike);
  const noun = props.noun ?? "评论";
  const showAuthorBadge = Boolean(props.showAuthorBadge);
  const showIpLocation = Boolean(props.showIpLocation);
  const subjectNoun = props.subjectNoun ?? "影评";

  const listRef = useRef<HTMLElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [replyTarget, setReplyTarget] =
    useState<ThreadedRexxarReplyTarget | null>(null);
  const [syncToStatus, setSyncToStatus] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState("");
  const [submitFailed, setSubmitFailed] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useCommentsAutoLoad(active, listRef, sentinelRef, comments);

  const openComposer = useCallback(
    (target: ThreadedRexxarReplyTarget | null = null): void => {
      setSubmitMessage("");
      setSubmitFailed(false);
      if (!isAuthenticated) {
        onLoginRequired?.(`${noun}这篇${subjectNoun}`);
        return;
      }
      if (comments.canComment === false) {
        return;
      }
      setReplyTarget(target);
      setComposerOpen(true);
      requestAnimationFrame(() => textareaRef.current?.focus());
    },
    [comments.canComment, isAuthenticated, noun, onLoginRequired, subjectNoun]
  );

  const handleReply = useCallback(
    (comment: RexxarComment, rootCommentId: string): void => {
      openComposer({
        author: comment.author.name,
        commentId: comment.id,
        rootCommentId,
        text: comment.text,
      });
    },
    [openComposer]
  );

  const handleLikeComment = useCallback(
    (commentId: string, rootCommentId: string): void => {
      if (!isAuthenticated) {
        onLoginRequired?.("给回应点赞");
        return;
      }
      setSubmitMessage("");
      setSubmitFailed(false);
      const run = async (): Promise<void> => {
        try {
          await comments.toggleLike(commentId, rootCommentId);
        } catch (error) {
          setSubmitFailed(true);
          setSubmitMessage(
            error instanceof Error ? error.message : "点赞失败，请重试"
          );
        }
      };
      void run();
    },
    [comments, isAuthenticated, onLoginRequired]
  );

  const handleConfirmDelete = useCallback(
    (commentId: string, rootCommentId: string): void => {
      if (deletingId) {
        return;
      }
      setDeletingId(commentId);
      setSubmitMessage("");
      setSubmitFailed(false);
      const run = async (): Promise<void> => {
        try {
          await comments.deleteComment(commentId, rootCommentId);
          setConfirmDeleteId(null);
          setSubmitMessage(`${noun}已删除`);
        } catch (error) {
          setSubmitFailed(true);
          setSubmitMessage(
            error instanceof Error ? error.message : `删除${noun}失败，请重试`
          );
        }
        setDeletingId(null);
      };
      void run();
    },
    [comments, deletingId, noun]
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
      setSubmitMessage(`${noun}已发送`);
    } catch (error) {
      setSubmitFailed(true);
      setSubmitMessage(
        error instanceof Error ? error.message : `${noun}发送失败，请稍后重试`
      );
    }
    setIsSubmitting(false);
  };

  const footerMessage = resolveFooterMessage(
    composerOpen,
    submitMessage,
    submitFailed,
    dockStatus
  );

  return (
    <>
      <section
        aria-busy={
          comments.status === "loading" || comments.isLoadingMore
            ? "true"
            : "false"
        }
        aria-label={props.listLabel ?? `${subjectNoun}${noun}列表`}
        class="atv-photo-comments-list atv-review-comments-list"
        ref={listRef}
      >
        <RexxarCommentList
          comments={comments}
          confirmDeleteId={confirmDeleteId}
          currentUserId={currentUserId}
          deletingId={deletingId}
          enableDelete={enableDelete}
          enableLike={enableLike}
          noun={noun}
          onCancelDelete={() => setConfirmDeleteId(null)}
          onConfirmDelete={handleConfirmDelete}
          onLike={handleLikeComment}
          onLoadReplies={handleLoadReplies}
          onReply={handleReply}
          onRequestDelete={setConfirmDeleteId}
          onRetry={handleRetry}
          showAuthorBadge={showAuthorBadge}
          showIpLocation={showIpLocation}
        />
        {comments.status === "loaded" && comments.hasMore ? (
          <div class="atv-photo-comments-load-more" ref={sentinelRef}>
            <RexxarCommentsLoadMore
              comments={comments}
              noun={noun}
              onLoadMore={handleLoadMore}
            />
          </div>
        ) : null}
      </section>
      <footer class="atv-photo-comments-dock">
        {composerOpen ? (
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
            draftId={draftId}
            isSubmitting={isSubmitting}
            label={noun}
            message={submitMessage}
            onCancel={handleCloseComposer}
            onCancelReply={() => setReplyTarget(null)}
            onDraftChange={setDraft}
            onSubmit={handleSubmit}
            placeholder={`写下你的${noun}…`}
            reply={
              replyTarget
                ? { author: replyTarget.author, content: replyTarget.text }
                : null
            }
            submitFailed={submitFailed}
            textareaRef={textareaRef}
          />
        ) : (
          <div class="atv-photo-comments-dock-compact atv-review-comment-dock-row">
            <RexxarCommentEntry
              canComment={comments.canComment}
              isAuthenticated={isAuthenticated}
              noun={noun}
              {...(onLoginRequired ? { onLoginRequired } : {})}
              onOpenComposer={() => openComposer()}
              subjectNoun={subjectNoun}
            />
            {voteControls}
          </div>
        )}
        {footerMessage ? (
          <output
            aria-live={footerMessage.error ? "assertive" : "polite"}
            class={`atv-photo-comment-status${footerMessage.error ? " is-error" : ""}`}
          >
            {footerMessage.text}
          </output>
        ) : null}
      </footer>
    </>
  );
};

export { RexxarComments };
export type { RexxarCommentsProps };
