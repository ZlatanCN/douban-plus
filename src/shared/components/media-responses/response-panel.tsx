import { useEffect, useRef } from "preact/hooks";

import { LoadingSpinner } from "@/shared/components/common/loading-spinner";

import type {
  MediaComment,
  MediaCommentReplyTarget,
  MediaResponseData,
} from "./types";

const MediaCommentItem = ({
  comment,
  onReply,
}: {
  comment: MediaComment;
  onReply: (comment: MediaComment) => void;
}) => (
  <article class="atv-photo-comment">
    <div class="atv-photo-comment-author-row">
      {comment.avatarSrc ? (
        <img alt="" class="atv-photo-comment-avatar" src={comment.avatarSrc} />
      ) : (
        <span aria-hidden="true" class="atv-photo-comment-avatar is-fallback">
          {comment.author.slice(0, 1)}
        </span>
      )}
      <div class="atv-photo-comment-author-meta">
        {comment.authorHref ? (
          <a
            class="atv-photo-comment-author"
            href={comment.authorHref}
            rel="noopener noreferrer"
            target="_blank"
          >
            {comment.author}
          </a>
        ) : (
          <span class="atv-photo-comment-author">{comment.author}</span>
        )}
        <time class="atv-photo-comment-time">{comment.time}</time>
      </div>
    </div>
    <p class="atv-photo-comment-copy">{comment.content}</p>
    {comment.replies.length ? (
      <div aria-label="回应" class="atv-photo-comment-replies">
        {comment.replies.map((reply, index) => (
          <p class="atv-photo-comment-reply" key={`${comment.id}-${index}`}>
            {reply.authorHref ? (
              <a
                href={reply.authorHref}
                rel="noopener noreferrer"
                target="_blank"
              >
                {reply.author}
              </a>
            ) : (
              <span>{reply.author}</span>
            )}
            <span>{reply.content}</span>
          </p>
        ))}
      </div>
    ) : null}
    {comment.id ? (
      <div class="atv-photo-comment-actions">
        <button
          aria-label={`回应${comment.author}`}
          class="atv-photo-comment-reply-action"
          onClick={() => onReply(comment)}
          type="button"
        >
          回应
        </button>
      </div>
    ) : null}
  </article>
);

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
        <span class="atv-screen-reader-only">正在载入更多回应…</span>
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
  subjectLabel = "这张照片",
}: {
  active: boolean;
  detail: MediaResponseData | null;
  error: string;
  isNavigating: boolean;
  onLoadMore: (href: string) => void;
  onReply: (comment: MediaComment) => void;
  pageError: string;
  photoHref: string;
  subjectLabel?: string;
}) => {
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
      <section
        aria-label={`${subjectLabel === "这张照片" ? "照片" : "预告片"}回应列表`}
        class="atv-photo-comments-list"
      >
        <output aria-live="assertive" class="atv-photo-comments-state is-error">
          <span>{error}</span>
          <a href={photoHref} rel="noopener noreferrer" target="_blank">
            在豆瓣打开 <span aria-hidden="true">↗</span>
          </a>
        </output>
      </section>
    );
  }

  if (!detail) {
    return (
      <section
        aria-busy="true"
        aria-label={`${subjectLabel === "这张照片" ? "照片" : "预告片"}回应列表`}
        class="atv-photo-comments-list"
      >
        <output aria-live="polite" class="atv-photo-comments-state">
          <LoadingSpinner />
          <span class="atv-screen-reader-only">正在载入回应…</span>
        </output>
      </section>
    );
  }

  return (
    <section
      aria-busy={isNavigating ? "true" : "false"}
      aria-label={`${subjectLabel === "这张照片" ? "照片" : "预告片"}回应列表`}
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
  onSyncToBroadcastChange: (checked: boolean) => void;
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
            <a href={detail.pageHref} rel="noopener noreferrer" target="_blank">
              打开豆瓣查看回应 <span aria-hidden="true">↗</span>
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <form
      class="atv-photo-comment-composer"
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit(draft, syncToBroadcast, replyTarget);
      }}
    >
      <div class="atv-photo-comment-composer-heading">
        <span>写下回应</span>
        <button onClick={onCancelComposer} type="button">
          收起
        </button>
      </div>
      {replyTarget ? (
        <div class="atv-photo-comment-reply-context">
          <div>
            <span>回应</span>
            <strong>{replyTarget.author}</strong>
          </div>
          <p>{replyTarget.content}</p>
          <button onClick={onCancelReply} type="button">
            取消回应
          </button>
        </div>
      ) : null}
      <label class="atv-screen-reader-only" htmlFor="atv-photo-comment-draft">
        写下你的回应
      </label>
      <textarea
        disabled={isSubmitting}
        id="atv-photo-comment-draft"
        onInput={(event) => onDraftChange(event.currentTarget.value)}
        placeholder={
          replyTarget ? "写下你的回应…" : `写下你对${subjectLabel}的感受…`
        }
        rows={3}
        value={draft}
      />
      <div class="atv-photo-comment-composer-footer">
        <label class="atv-photo-comment-share">
          <input
            checked={syncToBroadcast}
            disabled={isSubmitting}
            onChange={(event) =>
              onSyncToBroadcastChange(event.currentTarget.checked)
            }
            type="checkbox"
          />
          同步到广播
        </label>
        <div class="atv-photo-comment-composer-actions">
          <button
            class="is-secondary"
            disabled={isSubmitting}
            onClick={onCancelComposer}
            type="button"
          >
            取消
          </button>
          <button disabled={isSubmitting || !draft.trim()} type="submit">
            {isSubmitting ? "发送中…" : "发送回应"}
          </button>
        </div>
      </div>
      {message ? (
        <output aria-live="polite" class="atv-photo-comment-status">
          {message}
        </output>
      ) : null}
    </form>
  );
};

export { MediaResponsesList, MediaResponseComposer };
