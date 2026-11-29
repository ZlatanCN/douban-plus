import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import {
  PhotoActionLoginRequiredError,
  recommendPhoto,
  togglePhotoFavorite,
} from "@/modules/subject-all-photos/api/photo-actions";
import {
  fetchPhotoCommentsPage,
  fetchPhotoDetail,
  PhotoCommentLoginRequiredError,
  submitPhotoComment,
} from "@/modules/subject-all-photos/api/photo-detail";
import type {
  PhotoComment,
  PhotoCommentReplyTarget,
  PhotoDetail,
} from "@/modules/subject-all-photos/domain/photo-detail";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

import type { ResolvedSubjectPhotoPreview } from "../domain";
import {
  PhotoRecommendationComposer,
  PhotoSocialActions,
} from "./photo-social-actions";

type PhotoCommentsModalProps = {
  authRevision: number;
  category: string;
  doc: Document;
  onLoginRequired: (action: string) => void;
  onClose: () => void;
  photo: ResolvedSubjectPhotoPreview;
  title: string;
};

const responseSummaryFor = (detail: PhotoDetail, category: string): string =>
  detail.pagination.totalComments === null
    ? `${detail.comments.length} 条回应 · 已加载 ${detail.pagination.pageNumber}/${detail.pagination.pageCount} 页`
    : `${detail.pagination.totalComments} 条回应 · ${category}`;

const PhotoCommentsModalCloseButton = () => {
  const close = useModalClose();
  return (
    <ModalCloseButton
      ariaLabel="关闭图片回应"
      className="atv-photo-comments-close"
      onClick={close}
      size={18}
    />
  );
};

const PhotoCommentItem = ({
  comment,
  onReply,
}: {
  comment: PhotoComment;
  onReply: (comment: PhotoComment) => void;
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

const PhotoCommentsLoadMore = ({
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
        <span aria-hidden="true" class="atv-spinner" />
        <span>正在载入更多回应…</span>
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

const PhotoCommentsList = ({
  detail,
  error,
  isNavigating,
  onLoadMore,
  onReply,
  pageError,
  photoHref,
}: {
  detail: PhotoDetail | null;
  error: string;
  isNavigating: boolean;
  onLoadMore: (href: string) => void;
  onReply: (comment: PhotoComment) => void;
  pageError: string;
  photoHref: string;
}) => {
  const listRef = useRef<HTMLElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const nextPageHref = detail?.pagination.nextPageHref || "";

  useEffect(() => {
    const list = listRef.current;
    const sentinel = loadMoreRef.current;
    if (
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
  }, [isNavigating, nextPageHref, onLoadMore, pageError]);

  if (error) {
    return (
      <section aria-label="照片回应列表" class="atv-photo-comments-list">
        <output aria-live="assertive" class="atv-photo-comments-state is-error">
          <span>{error}</span>
          <a href={photoHref} rel="noopener noreferrer" target="_blank">
            在豆瓣打开这张照片 <span aria-hidden="true">↗</span>
          </a>
        </output>
      </section>
    );
  }

  if (!detail) {
    return (
      <section
        aria-busy="true"
        aria-label="照片回应列表"
        class="atv-photo-comments-list"
      >
        <output aria-live="polite" class="atv-photo-comments-state">
          <span aria-hidden="true" class="atv-spinner" />
          <span>正在载入回应…</span>
        </output>
      </section>
    );
  }

  return (
    <section
      aria-busy={isNavigating ? "true" : "false"}
      aria-label="照片回应列表"
      class="atv-photo-comments-list"
      ref={listRef}
    >
      {detail.comments.length === 0 ? (
        <p class="atv-photo-comments-state">还没有回应，留下第一条吧。</p>
      ) : (
        detail.comments.map((comment, index) => (
          <PhotoCommentItem
            comment={comment}
            key={comment.id || `${comment.author}-${index}`}
            onReply={onReply}
          />
        ))
      )}
      {nextPageHref ? (
        <div class="atv-photo-comments-load-more" ref={loadMoreRef}>
          <PhotoCommentsLoadMore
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

const PhotoCommentComposer = ({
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
}: {
  detail: PhotoDetail;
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
    replyTarget: PhotoCommentReplyTarget | null
  ) => Promise<void>;
  onSyncToBroadcastChange: (checked: boolean) => void;
  onLoginRequired: (action: string) => void;
  replyTarget: PhotoCommentReplyTarget | null;
  syncToBroadcast: boolean;
}) => {
  if (!detail.commentForm) {
    return (
      <div class="atv-photo-comment-composer">
        {isLoginRequired ? (
          <div class="atv-photo-comment-login">
            <span>登录后可以留下回应</span>
            <button
              onClick={() => onLoginRequired("回应这张照片")}
              type="button"
            >
              登录豆瓣 <span aria-hidden="true">↗</span>
            </button>
          </div>
        ) : (
          <div class="atv-photo-comment-login">
            <span>这张照片暂未开放回应</span>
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
        placeholder={replyTarget ? "写下你的回应…" : "写下你对这张照片的感受…"}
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

const PhotoCommentsModal = ({
  authRevision,
  category,
  doc,
  onLoginRequired,
  onClose,
  photo,
  title,
}: PhotoCommentsModalProps) => {
  const [detail, setDetail] = useState<PhotoDetail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [pageError, setPageError] = useState("");
  const [isNavigating, setIsNavigating] = useState(false);
  const isLoadingMoreRef = useRef(false);
  const [draft, setDraft] = useState("");
  const [replyTarget, setReplyTarget] =
    useState<PhotoCommentReplyTarget | null>(null);
  const [syncToBroadcast, setSyncToBroadcast] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState("");
  const [loadedHighResolutionSrc, setLoadedHighResolutionSrc] = useState("");
  const [failedHighResolutionSrc, setFailedHighResolutionSrc] = useState("");
  const [favoritePending, setFavoritePending] = useState(false);
  const [recommendationOpen, setRecommendationOpen] = useState(false);
  const [commentComposerOpen, setCommentComposerOpen] = useState(false);
  const [recommendationDraft, setRecommendationDraft] = useState("");
  const [recommendationBroadcast, setRecommendationBroadcast] = useState(false);
  const [isRecommending, setIsRecommending] = useState(false);
  const [socialMessage, setSocialMessage] = useState("");
  const [recommendationMessage, setRecommendationMessage] = useState("");

  const isLoginRequired =
    Boolean(detail?.loginHref) ||
    !doc.querySelector("#db-global-nav .nav-user-account");

  const handleOpenCommentComposer = (): void => {
    if (isLoginRequired) {
      onLoginRequired("回应这张照片");
      return;
    }
    if (!detail?.commentForm) {
      setSocialMessage("这张照片暂未开放回应");
      return;
    }
    setRecommendationOpen(false);
    setSubmitMessage("");
    setCommentComposerOpen(true);
  };

  const handleCloseCommentComposer = (): void => {
    setCommentComposerOpen(false);
    setReplyTarget(null);
  };

  useEffect(() => {
    let active = true;
    setDetail(null);
    setLoadError("");
    void (async (): Promise<void> => {
      try {
        const nextDetail = await fetchPhotoDetail(doc, photo.href);
        if (active) {
          setDetail(nextDetail);
          setRecommendationBroadcast(
            nextDetail.recommendationForm?.broadcastDefault ?? false
          );
        }
      } catch (error) {
        if (active) {
          setLoadError(
            error instanceof Error ? error.message : "暂时无法加载照片回应"
          );
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [authRevision, doc, photo.href]);

  const handleLoadMore = useCallback(
    async (pageHref: string): Promise<void> => {
      if (!detail || !pageHref || isLoadingMoreRef.current) {
        return;
      }
      isLoadingMoreRef.current = true;
      setIsNavigating(true);
      setPageError("");
      try {
        const page = await fetchPhotoCommentsPage(doc, pageHref);
        setDetail((current) => {
          if (!current) {
            return current;
          }

          const knownIds = new Set(
            current.comments.map((comment) => comment.id).filter(Boolean)
          );
          const comments = page.comments.filter((comment) => {
            if (!comment.id) {
              return true;
            }
            if (knownIds.has(comment.id)) {
              return false;
            }
            knownIds.add(comment.id);
            return true;
          });

          return {
            ...current,
            comments: [...current.comments, ...comments],
            commentForm: current.commentForm || page.commentForm,
            loginHref: page.loginHref || current.loginHref,
            pagination: {
              ...page.pagination,
              totalComments:
                page.pagination.totalComments ??
                current.pagination.totalComments,
            },
          };
        });
      } catch (error) {
        setPageError(
          error instanceof Error ? error.message : "后续回应加载失败"
        );
      }
      isLoadingMoreRef.current = false;
      setIsNavigating(false);
    },
    [detail, doc]
  );

  const handleFavorite = async (): Promise<void> => {
    const favoriteAction = detail?.favoriteAction;
    if (!favoriteAction || favoritePending) {
      return;
    }
    if (isLoginRequired) {
      onLoginRequired("喜欢这张照片");
      return;
    }

    const shouldLike = !favoriteAction.isLiked;
    const optimisticAction = {
      ...favoriteAction,
      count: Math.max(0, favoriteAction.count + (shouldLike ? 1 : -1)),
      isLiked: shouldLike,
    };
    setFavoritePending(true);
    setSocialMessage("");
    setDetail((current) =>
      current ? { ...current, favoriteAction: optimisticAction } : current
    );
    try {
      await togglePhotoFavorite(doc, favoriteAction, shouldLike);
    } catch (error) {
      setDetail((current) =>
        current ? { ...current, favoriteAction } : current
      );
      if (error instanceof PhotoActionLoginRequiredError) {
        setSocialMessage("请先登录豆瓣，再喜欢这张照片");
        onLoginRequired("喜欢这张照片");
      } else {
        setSocialMessage(
          error instanceof Error ? error.message : "喜欢操作失败，请稍后重试"
        );
      }
    }
    setFavoritePending(false);
  };

  const handleToggleRecommendation = (): void => {
    if (isLoginRequired) {
      onLoginRequired("推荐这张照片");
      return;
    }
    if (!detail?.recommendationForm) {
      setSocialMessage("暂时无法推荐这张照片");
      return;
    }
    setSocialMessage("");
    setRecommendationMessage("");
    setCommentComposerOpen(false);
    setRecommendationOpen((open) => !open);
  };

  const handleRecommend = async (
    content: string,
    shouldSyncToBroadcast: boolean
  ): Promise<void> => {
    const recommendationForm = detail?.recommendationForm;
    if (!recommendationForm || isRecommending) {
      return;
    }
    if (isLoginRequired) {
      onLoginRequired("推荐这张照片");
      return;
    }

    setIsRecommending(true);
    setRecommendationMessage("");
    setSocialMessage("");
    setDetail((current) =>
      current
        ? {
            ...current,
            recommendationForm: {
              ...recommendationForm,
              count: recommendationForm.count + 1,
            },
          }
        : current
    );
    try {
      await recommendPhoto(
        doc,
        recommendationForm,
        content,
        shouldSyncToBroadcast
      );
      setRecommendationOpen(false);
      setRecommendationDraft("");
      setSocialMessage("");

      try {
        const refreshed = await fetchPhotoCommentsPage(doc, detail.pageHref);
        setDetail((current) =>
          current
            ? { ...current, recommendationForm: refreshed.recommendationForm }
            : current
        );
      } catch {
        // The recommendation was confirmed, so keep its optimistic count.
      }
    } catch (error) {
      setDetail((current) =>
        current ? { ...current, recommendationForm } : current
      );
      if (error instanceof PhotoActionLoginRequiredError) {
        setRecommendationMessage("请先登录豆瓣，再推荐这张照片");
        onLoginRequired("推荐这张照片");
      } else {
        setRecommendationMessage(
          error instanceof Error ? error.message : "推荐失败，请稍后重试"
        );
      }
    }
    setIsRecommending(false);
  };

  const handleSubmit = async (
    content: string,
    shouldSyncToBroadcast: boolean,
    target: PhotoCommentReplyTarget | null
  ): Promise<void> => {
    if (!detail || !content.trim() || isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setSubmitMessage("");
    try {
      const updated = await submitPhotoComment(
        doc,
        detail,
        content,
        shouldSyncToBroadcast,
        target
      );
      setDetail((current) =>
        current
          ? {
              ...current,
              commentForm: updated.commentForm,
              comments: updated.comments,
              loginHref: updated.loginHref,
              pagination: updated.pagination,
            }
          : current
      );
      setDraft("");
      setReplyTarget(null);
      setCommentComposerOpen(false);
      setSubmitMessage("回应已发送");
    } catch (error) {
      if (error instanceof PhotoCommentLoginRequiredError) {
        setSubmitMessage("请先登录豆瓣，再发送回应");
        onLoginRequired("回应这张照片");
      } else {
        setSubmitMessage(
          error instanceof Error ? error.message : "发送失败，请稍后重试"
        );
      }
    }
    setIsSubmitting(false);
  };

  const handleReply = (comment: PhotoComment): void => {
    if (!detail || !comment.id) {
      return;
    }
    setReplyTarget({
      author: comment.author,
      cid: comment.id,
      content: comment.content,
      start: comment.start,
    });
    setRecommendationOpen(false);
    setCommentComposerOpen(true);
  };

  const previewImageSrc = detail?.previewSrc || photo.src;
  const highResolutionImageSrc = detail?.fullImageSrc || "";
  const highResolutionFailed =
    highResolutionImageSrc !== "" &&
    failedHighResolutionSrc === highResolutionImageSrc;
  const imageFallback = Boolean(loadError) || highResolutionFailed;
  const imageReady =
    highResolutionImageSrc !== "" &&
    (highResolutionImageSrc === previewImageSrc ||
      loadedHighResolutionSrc === highResolutionImageSrc);
  const responseSummary = detail
    ? responseSummaryFor(detail, category)
    : category;

  const renderDockContent = () => {
    if (!detail) {
      return null;
    }
    if (recommendationOpen && detail.recommendationForm) {
      return (
        <PhotoRecommendationComposer
          draft={recommendationDraft}
          form={detail.recommendationForm}
          isSubmitting={isRecommending}
          message={recommendationMessage}
          onCancel={() => setRecommendationOpen(false)}
          onDraftChange={setRecommendationDraft}
          onSubmit={handleRecommend}
          onSyncToBroadcastChange={setRecommendationBroadcast}
          syncToBroadcast={recommendationBroadcast}
        />
      );
    }
    if (commentComposerOpen) {
      return (
        <PhotoCommentComposer
          detail={detail}
          draft={draft}
          isLoginRequired={isLoginRequired}
          isSubmitting={isSubmitting}
          message={submitMessage}
          onCancelComposer={handleCloseCommentComposer}
          onCancelReply={() => setReplyTarget(null)}
          onDraftChange={setDraft}
          onLoginRequired={onLoginRequired}
          onSubmit={handleSubmit}
          onSyncToBroadcastChange={setSyncToBroadcast}
          replyTarget={replyTarget}
          syncToBroadcast={syncToBroadcast}
        />
      );
    }
    return (
      <>
        <div class="atv-photo-comments-dock-compact">
          <button
            aria-label="写下你对这张照片的回应"
            class="atv-photo-comment-entry"
            onClick={handleOpenCommentComposer}
            type="button"
          >
            <span>写下你对这张照片的回应…</span>
            <span aria-hidden="true">↗</span>
          </button>
          <PhotoSocialActions
            favoriteAction={detail.favoriteAction}
            favoritePending={favoritePending}
            message={socialMessage}
            onFavorite={() => {
              void handleFavorite();
            }}
            onToggleRecommendation={handleToggleRecommendation}
            recommendationForm={detail.recommendationForm}
            recommendationOpen={recommendationOpen}
          />
        </div>
        {submitMessage ? (
          <output aria-live="polite" class="atv-photo-comment-status">
            {submitMessage}
          </output>
        ) : null}
      </>
    );
  };

  return (
    <ModalShell
      ariaLabel={`${title} ${category}与回应`}
      className="atv-modal-overlay atv-photo-comments-overlay"
      id="atv-photo-comments-modal"
      onClose={onClose}
      surfaceClassName="atv-photo-comments-surface"
    >
      <section class="atv-photo-comments-layout">
        <div
          class={`atv-photo-comments-visual${imageReady ? " is-image-ready" : ""}${imageFallback ? " is-image-fallback" : ""}`}
        >
          <img
            alt={detail && !imageFallback ? "" : `${title} ${category}`}
            class="atv-photo-comments-image is-preview"
            src={previewImageSrc}
          />
          {detail && !imageFallback ? (
            <img
              alt={`${title} ${category}`}
              class="atv-photo-comments-image is-high-resolution"
              onError={() => setFailedHighResolutionSrc(highResolutionImageSrc)}
              onLoad={() => setLoadedHighResolutionSrc(highResolutionImageSrc)}
              src={highResolutionImageSrc}
            />
          ) : null}
        </div>

        <aside class="atv-photo-comments-panel">
          <header class="atv-photo-comments-header">
            <div>
              <h2>{title}</h2>
              <span>{responseSummary}</span>
            </div>
            <PhotoCommentsModalCloseButton />
          </header>

          <PhotoCommentsList
            detail={detail}
            error={loadError}
            isNavigating={isNavigating}
            onLoadMore={handleLoadMore}
            onReply={handleReply}
            pageError={pageError}
            photoHref={photo.href}
          />
          {detail ? (
            <footer class="atv-photo-comments-dock">
              {renderDockContent()}
            </footer>
          ) : null}
        </aside>
      </section>
    </ModalShell>
  );
};

export { PhotoCommentsModal };
