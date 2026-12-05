import { useCallback, useLayoutEffect, useRef, useState } from "preact/hooks";

import {
  CommentEntry,
  CommentPanelHeading,
} from "@/shared/components/media-responses/comment-panel-controls";
import {
  MediaResponseLoginRequiredError,
  mergeLegacyResponsePagination,
} from "@/shared/components/media-responses/legacy-responses";
import {
  MediaResponsesList,
  MediaResponseComposer,
} from "@/shared/components/media-responses/response-panel";
import type {
  MediaComment,
  MediaCommentReplyTarget,
} from "@/shared/components/media-responses/types";

import { personagePhotoTopic } from "./personage-photo-responses";
import {
  ckFromDocument,
  PhotoActionLoginRequiredError,
  recommendPhoto,
  togglePhotoFavorite,
} from "./photo-actions";
import {
  fetchPhotoCommentsPage,
  fetchPhotoDetail,
  submitPhotoComment,
} from "./photo-detail";
import {
  PhotoRecommendationComposer,
  PhotoSocialActions,
} from "./photo-social-actions";
import { PhotoViewer } from "./photo-viewer";
import type { PhotoViewerSource } from "./photo-viewer";
import type { PhotoDetail } from "./types";

type PhotoCommentsModalProps = {
  authRevision: number;
  offerOriginalPage?: boolean;
  category: string;
  doc: Document;
  onLoginRequired: (action: string) => void;
  onClose: () => void;
  photo: PhotoViewerSource;
  title: string;
};

const PhotoCommentsModal = ({
  authRevision,
  offerOriginalPage = true,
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
  const responseSession = useRef<AbortController | null>(null);
  const responsePending = useRef(false);
  const [draft, setDraft] = useState("");
  const [replyTarget, setReplyTarget] =
    useState<MediaCommentReplyTarget | null>(null);
  const [syncToBroadcast, setSyncToBroadcast] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState("");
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
    !(
      ckFromDocument(doc) ||
      doc.querySelector("#db-global-nav .nav-user-account")
    );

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

  useLayoutEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react/immutability -- Invalidate response work on auth or photo changes.
    responseSession.current = controller;
    // eslint-disable-next-line react/immutability -- Reset the request guard for the new photo session.
    responsePending.current = false;
    setIsNavigating(false);
    setIsSubmitting(false);
    setDetail(null);
    setLoadError("");
    setPageError("");
    void (async (): Promise<void> => {
      try {
        const nextDetail = await fetchPhotoDetail(
          doc,
          photo.href,
          controller.signal
        );
        if (!controller.signal.aborted) {
          setDetail(nextDetail);
          setRecommendationBroadcast(
            nextDetail.recommendationForm?.broadcastDefault ?? false
          );
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(
            error instanceof Error ? error.message : "暂时无法加载照片回应"
          );
        }
      }
    })();

    return () => controller.abort();
  }, [authRevision, doc, photo.href]);

  const handleLoadMore = useCallback(
    async (pageHref: string): Promise<void> => {
      const signal = responseSession.current?.signal;
      if (!detail || !pageHref || !signal || responsePending.current) {
        return;
      }
      // eslint-disable-next-line react/immutability -- Acquire the guard before another event can load or submit.
      responsePending.current = true;
      setIsNavigating(true);
      setPageError("");
      try {
        const page = await fetchPhotoCommentsPage(doc, pageHref, signal);
        signal.throwIfAborted();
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

          const combined = [...current.comments, ...comments];
          const pagination = personagePhotoTopic(new URL(current.pageHref))
            ? {
                ...page.pagination,
                totalComments:
                  page.pagination.totalComments ??
                  current.pagination.totalComments,
              }
            : mergeLegacyResponsePagination(
                current.pagination,
                page.pagination,
                combined.length
              );

          return {
            ...current,
            comments: combined,
            commentForm: current.commentForm || page.commentForm,
            loginHref: page.loginHref || current.loginHref,
            pagination,
          };
        });
      } catch (error) {
        if (!signal.aborted) {
          setPageError(
            error instanceof Error ? error.message : "后续回应加载失败"
          );
        }
      }
      if (!signal.aborted) {
        responsePending.current = false;
        setIsNavigating(false);
      }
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
    target: MediaCommentReplyTarget | null
  ): Promise<void> => {
    const signal = responseSession.current?.signal;
    if (!detail || !signal || !content.trim() || responsePending.current) {
      return;
    }

    // eslint-disable-next-line react/immutability -- Acquire the guard synchronously to prevent a second write.
    responsePending.current = true;
    setIsSubmitting(true);
    setSubmitMessage("");
    try {
      const updated = await submitPhotoComment(
        doc,
        detail,
        content,
        shouldSyncToBroadcast,
        target,
        signal
      );
      signal.throwIfAborted();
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
      if (signal.aborted) {
        return;
      }
      if (error instanceof MediaResponseLoginRequiredError) {
        setSubmitMessage("请先登录豆瓣，再发送回应");
        onLoginRequired("回应这张照片");
      } else {
        setSubmitMessage(
          error instanceof Error ? error.message : "发送失败，请稍后重试"
        );
      }
    }
    responsePending.current = false;
    setIsSubmitting(false);
  };

  const handleReply = (comment: MediaComment): void => {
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

  const pagination = detail?.pagination;
  const responseSummary =
    pagination && pagination.totalComments === null && pagination.pageCount > 1
      ? `已加载 ${pagination.pageNumber}/${pagination.pageCount} 页`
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
        <MediaResponseComposer
          detail={detail}
          draft={draft}
          offerOriginalPage={offerOriginalPage}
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
          <CommentEntry label="写下回应" onClick={handleOpenCommentComposer} />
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
    <PhotoViewer
      count={detail?.pagination.totalComments ?? null}
      detailPreviewSrc={detail?.previewSrc ?? ""}
      fullImageSrc={detail?.fullImageSrc ?? ""}
      label={`${title} ${category}`}
      onClose={onClose}
      photo={photo}
      previewSrc={photo.src || detail?.previewSrc || ""}
      renderResponses={(active) => (
        <>
          <CommentPanelHeading summary={responseSummary} title={title} />
          <MediaResponsesList
            active={active}
            detail={detail}
            error={loadError}
            isNavigating={isNavigating}
            onLoadMore={handleLoadMore}
            onReply={handleReply}
            pageError={pageError}
            {...(offerOriginalPage ? { photoHref: photo.href } : {})}
          />
          {detail ? (
            <footer class="atv-photo-comments-dock">
              {renderDockContent()}
            </footer>
          ) : null}
        </>
      )}
    />
  );
};

export { PhotoCommentsModal };
