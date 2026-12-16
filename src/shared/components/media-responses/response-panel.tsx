import type { ComponentChildren } from "preact";
import { useEffect, useRef } from "preact/hooks";

import { LoadingSpinner } from "@/shared/components/common/loading-spinner";

import { CommentAttachments } from "./comment-attachments";
import { CommentComposer } from "./comment-composer";
import {
  CommentByline,
  CommentQuote,
  CommentReplyButton,
} from "./comment-item";
import type {
  MediaComment,
  MediaCommentReplyTarget,
  MediaResponseData,
} from "./types";

type RenderCommentAction = (comment: MediaComment) => ComponentChildren;

const MediaCommentItem = ({
  comment,
  onReply,
  renderCommentAction,
}: {
  comment: MediaComment;
  onReply: (comment: MediaComment) => void;
  renderCommentAction: RenderCommentAction | undefined;
}) => {
  const { images = [] } = comment;
  return (
    <article class="atv-photo-comment">
      <CommentByline
        actions={
          comment.id ? (
            <>
              {renderCommentAction?.(comment)}
              <CommentReplyButton
                name={comment.author}
                onClick={() => onReply(comment)}
              />
            </>
          ) : null
        }
        avatar={comment.avatarSrc}
        date={comment.time}
        href={comment.authorHref}
        name={comment.author}
      />
      {comment.content ? (
        <p class="atv-photo-comment-copy">{comment.content}</p>
      ) : null}
      {images.length ? <CommentAttachments images={images} /> : null}
      {comment.replies.length ? (
        <div aria-label="引用的回应" class="atv-photo-comment-quotes">
          {comment.replies.map((reply, index) => (
            <CommentQuote
              author={reply.author}
              href={reply.authorHref}
              images={reply.images}
              key={`${comment.id}-${index}`}
              text={reply.content}
            />
          ))}
        </div>
      ) : null}
    </article>
  );
};

const MediaCommentsLoadMore = ({
  href,
  isLoading,
  onLoadMore,
  pageError,
}: {
  href: string;
  isLoading: boolean;
  onLoadMore: (href: string) => void;
  pageError: string;
}) => {
  if (pageError) {
    return (
      <div
        aria-live="assertive"
        class="atv-photo-comments-load-error"
        role="alert"
      >
        <span>{pageError}</span>
        <button onClick={() => onLoadMore(href)} type="button">
          重试
        </button>
      </div>
    );
  }

  if (isLoading) {
    return (
      <output aria-live="polite" class="atv-photo-comments-loading-row">
        <LoadingSpinner size="inline" />
        <span class="atv-sr-only">正在载入更多回应…</span>
      </output>
    );
  }

  if (typeof IntersectionObserver === "undefined") {
    return (
      <button
        class="atv-photo-comments-load-fallback"
        onClick={() => onLoadMore(href)}
        type="button"
      >
        加载更多回应
      </button>
    );
  }

  return (
    <span aria-hidden="true" class="atv-photo-comments-load-hint">
      继续下滑查看更早回应
    </span>
  );
};

const MediaResponsesList = ({
  active,
  detail,
  error,
  isNavigating,
  onLoadMore,
  onReply,
  pageError,
  photoHref,
  renderCommentAction,
  subjectLabel = "这张照片",
  listLabel,
}: {
  active: boolean;
  detail: MediaResponseData | null;
  error: string;
  isNavigating: boolean;
  onLoadMore: (href: string) => void;
  onReply: (comment: MediaComment) => void;
  pageError: string;
  photoHref?: string;
  listLabel?: string;
  renderCommentAction?: RenderCommentAction;
  subjectLabel?: string;
}) => {
  const accessibleName =
    listLabel ??
    (subjectLabel === "这张照片" ? "照片回应列表" : "预告片回应列表");
  const listRef = useRef<HTMLElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const nextPageHref = detail?.pagination.nextPageHref || "";

  useEffect(() => {
    const list = listRef.current;
    const sentinel = loadMoreRef.current;
    if (
      !active ||
      !list ||
      !sentinel ||
      !nextPageHref ||
      isNavigating ||
      pageError ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onLoadMore(nextPageHref);
        }
      },
      { root: list, rootMargin: "0px 0px 240px 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [active, isNavigating, nextPageHref, onLoadMore, pageError]);

  if (error) {
    return (
      <section aria-label={accessibleName} class="atv-photo-comments-list">
        <output aria-live="assertive" class="atv-photo-comments-state is-error">
          <span>{error}</span>
          {photoHref ? (
            <a href={photoHref} rel="noopener noreferrer" target="_blank">
              在豆瓣打开 <span aria-hidden="true">↗</span>
            </a>
          ) : null}
        </output>
      </section>
    );
  }

  if (!detail) {
    return (
      <section
        aria-busy="true"
        aria-label={accessibleName}
        class="atv-photo-comments-list"
      >
        <output aria-live="polite" class="atv-photo-comments-state">
          <LoadingSpinner />
          <span class="atv-sr-only">正在载入回应…</span>
        </output>
      </section>
    );
  }

  return (
    <section
      aria-busy={isNavigating ? "true" : "false"}
      aria-label={accessibleName}
      class="atv-photo-comments-list"
      ref={listRef}
    >
      {detail.comments.length === 0 ? (
        <p class="atv-photo-comments-state">还没有回应，留下第一条吧。</p>
      ) : (
        detail.comments.map((comment, index) => (
          <MediaCommentItem
            comment={comment}
            key={comment.id || `${comment.author}-${index}`}
            onReply={onReply}
            renderCommentAction={renderCommentAction}
          />
        ))
      )}
      {nextPageHref ? (
        <div class="atv-photo-comments-load-more" ref={loadMoreRef}>
          <MediaCommentsLoadMore
            href={nextPageHref}
            isLoading={isNavigating}
            onLoadMore={onLoadMore}
            pageError={pageError}
          />
        </div>
      ) : null}
    </section>
  );
};

const MediaResponseComposer = ({
  detail,
  draft,
  offerOriginalPage = true,
  isLoginRequired,
  isSubmitting,
  message,
  onCancelComposer,
  onCancelReply,
  onDraftChange,
  onLoginRequired,
  onSubmit,
  onSyncToBroadcastChange,
  replyTarget,
  syncToBroadcast,
  subjectLabel = "这张照片",
}: {
  detail: MediaResponseData;
  draft: string;
  offerOriginalPage?: boolean;
  isLoginRequired: boolean;
  isSubmitting: boolean;
  message: string;
  onCancelComposer: () => void;
  onCancelReply: () => void;
  onDraftChange: (value: string) => void;
  onSubmit: (
    content: string,
    syncToBroadcast: boolean,
    replyTarget: MediaCommentReplyTarget | null
  ) => Promise<void>;
  onSyncToBroadcastChange?: (checked: boolean) => void;
  onLoginRequired: (action: string) => void;
  replyTarget: MediaCommentReplyTarget | null;
  syncToBroadcast: boolean;
  subjectLabel?: string;
}) => {
  if (!detail.commentForm) {
    return (
      <div class="atv-photo-comment-composer">
        {isLoginRequired ? (
          <div class="atv-photo-comment-login">
            <span>登录后可以留下回应</span>
            <button
              onClick={() => onLoginRequired(`回应${subjectLabel}`)}
              type="button"
            >
              登录豆瓣 <span aria-hidden="true">↗</span>
            </button>
          </div>
        ) : (
          <div class="atv-photo-comment-login">
            <span>{subjectLabel}暂未开放回应</span>
            {offerOriginalPage ? (
              <a
                href={detail.pageHref}
                rel="noopener noreferrer"
                target="_blank"
              >
                打开豆瓣查看回应 <span aria-hidden="true">↗</span>
              </a>
            ) : null}
          </div>
        )}
      </div>
    );
  }

  return (
    <CommentComposer
      broadcast={
        onSyncToBroadcastChange
          ? { checked: syncToBroadcast, onChange: onSyncToBroadcastChange }
          : null
      }
      draft={draft}
      isSubmitting={isSubmitting}
      label="回应"
      message={message}
      onCancel={onCancelComposer}
      onCancelReply={onCancelReply}
      onDraftChange={onDraftChange}
      onSubmit={() => onSubmit(draft, syncToBroadcast, replyTarget)}
      placeholder={`写下你对${subjectLabel}的感受…`}
      reply={replyTarget}
    />
  );
};

export { MediaResponsesList, MediaResponseComposer };
