import { useLayoutEffect, useRef, useState } from "preact/hooks";

import {
  DoulistBookmark,
  DoulistCollections,
  setRexxarReaction,
} from "@/domains/doulist";
import type { DiscussionTopic } from "@/modules/subject/domain";
import { HtmlContent } from "@/shared/components/common/html-content";
import { IconThumb } from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";
import { CommentComposer } from "@/shared/components/media-responses/comment-composer";
import { CommentEntry } from "@/shared/components/media-responses/comment-panel-controls";
import {
  applyConfirmedLegacyResponse,
  confirmLegacyResponse,
  MediaResponseLoginRequiredError,
  mergeLegacyResponsePagination,
} from "@/shared/components/media-responses/legacy-responses";
import { MediaResponsesList } from "@/shared/components/media-responses/response-panel";
import type {
  MediaComment,
  MediaCommentReplyTarget,
  MediaResponseData,
} from "@/shared/components/media-responses/types";
import { ReaderArticleSkeleton } from "@/shared/components/modal/reader-article-skeleton";
import { ReaderModal } from "@/shared/components/modal/reader-modal";
import { submitRexxarComment } from "@/shared/utils/rexxar-comments";

import { DiscussionCommentVote } from "./discussion-comment-vote";
import {
  readDiscussionPage,
  setDiscussionCommentLike,
} from "./discussion-detail";
import type { DiscussionDetail } from "./discussion-detail";
import {
  modernDiscussionTopic,
  toMediaComment,
} from "./discussion-modern-responses";

const DiscussionByline = ({ detail }: { detail: DiscussionDetail }) => (
  <div class="atv-discussion-byline">
    <SafeImage alt="" fallback={null} src={detail.avatar} />
    {detail.authorHref ? (
      <a href={detail.authorHref} rel="noopener noreferrer" target="_blank">
        {detail.author}
      </a>
    ) : (
      <span>{detail.author}</span>
    )}
    {detail.time ? <time>{detail.time}</time> : null}
  </div>
);

const byResponsePosition = (left: MediaComment, right: MediaComment) =>
  left.start - right.start || Number(left.id) - Number(right.id);

const mergeDiscussionComments = (
  current: MediaResponseData,
  incoming: MediaResponseData
): MediaComment[] => {
  const rows = new Map(
    [...current.comments, ...incoming.comments].map((row) => [row.id, row])
  );
  return [...rows.values()].toSorted(byResponsePosition);
};

const submitModernDiscussionComment = async (
  form: NonNullable<MediaResponseData["commentForm"]>,
  content: string,
  broadcast: boolean | null,
  image: File | null,
  reply: MediaCommentReplyTarget | null
) => {
  if (form.kind !== "rexxar") {
    return null;
  }
  const topic = modernDiscussionTopic(new URL(form.pageHref));
  const posted =
    topic &&
    (await submitRexxarComment(
      topic,
      content,
      broadcast ?? false,
      image,
      reply
        ? { author: reply.author, commentId: reply.cid, text: reply.content }
        : null
    ));
  if (!posted) {
    throw new Error("豆瓣尚未确认这条回应，请先检查回应列表");
  }
  return posted;
};

const DiscussionModal = ({
  authRevision,
  loggedIn,
  onClose,
  onLoginRequired,
  topic,
}: {
  authRevision: number;
  loggedIn: boolean;
  onClose: () => void;
  onLoginRequired: (action: string) => void;
  topic: DiscussionTopic;
}) => {
  const [detail, setDetail] = useState<DiscussionDetail | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loadingPage, setLoadingPage] = useState(false);
  const [pageError, setPageError] = useState("");
  const [composerOpen, setComposerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [broadcast, setBroadcast] = useState<boolean | null>(null);
  const [reply, setReply] = useState<MediaCommentReplyTarget | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [commentMessage, setCommentMessage] = useState("");
  const [submitFailed, setSubmitFailed] = useState(false);
  const [liking, setLiking] = useState(false);
  const [likeError, setLikeError] = useState("");
  const composer = useRef<HTMLDivElement>(null);
  const responseSession = useRef<AbortController | null>(null);
  const responsePending = useRef(false);

  useLayoutEffect(() => {
    const request = new AbortController();
    // eslint-disable-next-line react/immutability -- Invalidate requests for the previous discussion session.
    responseSession.current = request;
    // eslint-disable-next-line react/immutability -- Hold requests until the refreshed discussion form is ready.
    responsePending.current = true;
    setLoadingPage(false);
    setSubmitting(false);
    setError(false);
    const loadDetail = async () => {
      try {
        const result = await readDiscussionPage(topic.href, request.signal);
        if (!request.signal.aborted) {
          setDetail((current) => {
            if (!current || current.apiPath !== result.apiPath) {
              return result;
            }
            const comments = mergeDiscussionComments(
              current.responses,
              result.responses
            );
            const previousPage = current.responses.pagination;
            const refreshedPage = result.responses.pagination;
            const keepCursor =
              Number(
                new URL(current.responses.pageHref).searchParams.get("start")
              ) >
              Number(
                new URL(result.responses.pageHref).searchParams.get("start")
              );
            return {
              ...result,
              responses: {
                ...result.responses,
                comments,
                pageHref: keepCursor
                  ? current.responses.pageHref
                  : result.responses.pageHref,
                pagination: mergeLegacyResponsePagination(
                  keepCursor ? refreshedPage : previousPage,
                  keepCursor ? previousPage : refreshedPage,
                  comments.length
                ),
              },
            };
          });
        }
      } catch {
        if (!request.signal.aborted) {
          setError(true);
        }
      }
      if (!request.signal.aborted) {
        responsePending.current = false;
      }
    };
    void loadDetail();
    return () => request.abort();
  }, [authRevision, retry, topic.href]);

  useLayoutEffect(() => {
    if (composerOpen) {
      composer.current?.querySelector("textarea")?.focus();
    }
  }, [composerOpen, reply]);

  const closeComposer = () => {
    setComposerOpen(false);
    setReply(null);
    requestAnimationFrame(() =>
      composer.current
        ?.querySelector<HTMLButtonElement>(".atv-photo-comment-entry")
        ?.focus()
    );
  };

  const openComposer = () => {
    if (!loggedIn) {
      onLoginRequired("回应讨论");
      return;
    }
    setComposerOpen(true);
  };

  const loadResponses = async (href: string) => {
    const signal = responseSession.current?.signal;
    if (!signal || responsePending.current) {
      return;
    }
    // eslint-disable-next-line react/immutability -- Acquire the guard before another event can load or submit.
    responsePending.current = true;
    setLoadingPage(true);
    setPageError("");
    try {
      const { responses } = await readDiscussionPage(href, signal);
      signal.throwIfAborted();
      setDetail((current) => {
        if (!current) {
          return current;
        }
        const comments = mergeDiscussionComments(current.responses, responses);
        return {
          ...current,
          responses: {
            ...current.responses,
            comments,
            pageHref: responses.pageHref,
            pagination: mergeLegacyResponsePagination(
              current.responses.pagination,
              responses.pagination,
              comments.length
            ),
          },
        };
      });
    } catch {
      if (!signal.aborted) {
        setPageError("回应加载失败");
      }
    }
    if (!signal.aborted) {
      responsePending.current = false;
      setLoadingPage(false);
    }
  };

  const applyLike = (liked: boolean) => {
    setDetail(
      (current) =>
        current && {
          ...current,
          liked,
          likes: Math.max(
            0,
            current.likes + Number(liked) - Number(current.liked)
          ),
        }
    );
  };

  const toggleLike = async () => {
    if (!detail || liking) {
      return;
    }
    if (!loggedIn) {
      onLoginRequired("给讨论点赞");
      return;
    }
    setLiking(true);
    setLikeError("");
    applyLike(!detail.liked);
    try {
      applyLike(await setRexxarReaction(detail.apiPath, !detail.liked));
    } catch {
      applyLike(detail.liked);
      setLikeError("点赞状态更新失败，请重试");
    }
    setLiking(false);
  };

  const startReply = (comment: MediaComment) => {
    if (!loggedIn) {
      onLoginRequired("回应讨论");
      return;
    }
    if (!detail?.responses.commentForm || submitting) {
      return;
    }
    setReply({
      author: comment.author,
      cid: comment.id,
      content: comment.content,
      start: comment.start,
    });
    openComposer();
  };

  const submitComment = async () => {
    const form = detail?.responses.commentForm;
    const content = draft.trim();
    const signal = responseSession.current?.signal;
    if (
      !detail ||
      (!content && !image) ||
      !form ||
      !signal ||
      responsePending.current
    ) {
      return;
    }
    // eslint-disable-next-line react/immutability -- Acquire the guard synchronously to prevent a second write.
    responsePending.current = true;
    setSubmitting(true);
    setCommentMessage("");
    setSubmitFailed(false);
    try {
      const confirmed =
        form.kind === "legacy"
          ? await confirmLegacyResponse(
              document,
              detail.responses,
              form,
              content,
              form.syncToBroadcast !== undefined &&
                (broadcast ?? form.syncToBroadcast),
              reply,
              async (href) => {
                const { responses } = await readDiscussionPage(href, signal);
                return responses;
              },
              { image, multipart: true, signal }
            )
          : null;
      const posted = await submitModernDiscussionComment(
        form,
        content,
        broadcast,
        image,
        reply
      );
      signal.throwIfAborted();
      setDetail((current) => {
        if (!current) {
          return current;
        }
        const responses = confirmed
          ? applyConfirmedLegacyResponse(current.responses, confirmed)
          : current.responses;
        const comments =
          posted && !responses.comments.some((row) => row.id === posted.id)
            ? [
                ...responses.comments,
                toMediaComment(posted, Number.MAX_SAFE_INTEGER),
              ]
            : responses.comments;
        return {
          ...current,
          responses: {
            ...responses,
            comments: comments.toSorted(byResponsePosition),
            pagination:
              posted && comments !== responses.comments
                ? {
                    ...responses.pagination,
                    totalComments:
                      (responses.pagination.totalComments ??
                        responses.comments.length) + 1,
                  }
                : responses.pagination,
          },
        };
      });
      setDraft("");
      setImage(null);
      setBroadcast(null);
      closeComposer();
      setCommentMessage("回应已发送");
    } catch (error_) {
      if (signal.aborted) {
        return;
      }
      setSubmitFailed(true);
      if (error_ instanceof MediaResponseLoginRequiredError) {
        onLoginRequired("回应讨论");
      }
      setCommentMessage(
        error_ instanceof Error ? error_.message : "回应发送失败，请重试"
      );
    }
    responsePending.current = false;
    setSubmitting(false);
  };

  const renderDock = (post: DiscussionDetail) => {
    const form = post.responses.commentForm;
    if (composerOpen && loggedIn && form) {
      const imageAccept =
        form.kind === "legacy"
          ? form.imageAccept
          : "image/jpeg,image/png,image/gif,image/bmp";
      const syncToBroadcast =
        form.kind === "legacy" ? form.syncToBroadcast : false;
      return (
        <CommentComposer
          attachment={
            imageAccept
              ? { accept: imageAccept, file: image, onChange: setImage }
              : null
          }
          broadcast={
            syncToBroadcast === undefined
              ? null
              : {
                  checked: broadcast ?? syncToBroadcast,
                  onChange: setBroadcast,
                }
          }
          draft={draft}
          isSubmitting={submitting}
          label="回应"
          message={commentMessage}
          onCancel={closeComposer}
          onCancelReply={() => setReply(null)}
          onDraftChange={setDraft}
          onSubmit={submitComment}
          placeholder="写下你对这篇讨论的回应…"
          reply={reply}
          submitFailed={submitFailed}
        />
      );
    }

    const likeLabel = `${post.liked ? "取消点赞" : "点赞"}（${post.likes}）`;
    return (
      <>
        <div class="atv-photo-comments-dock-compact atv-discussion-dock-row">
          {post.responses.commentForm || !loggedIn ? (
            <CommentEntry label="写下回应" onClick={openComposer} />
          ) : (
            <p class="atv-discussion-dock-unavailable">这篇讨论暂未开放回应</p>
          )}
          {post.canLike ? (
            <button
              aria-label={likeLabel}
              aria-pressed={post.liked}
              class={`atv-social-action atv-discussion-like${post.liked ? " is-liked" : ""}`}
              disabled={liking}
              onClick={toggleLike}
              title={likeLabel}
              type="button"
            >
              <IconThumb height="16" width="16" />
              <span aria-hidden="true" class="atv-social-action-count">
                {post.likes}
              </span>
            </button>
          ) : null}
          {post.canCollect && loggedIn ? (
            <DoulistCollections
              apiPath={post.apiPath}
              collected={post.collected}
              key={authRevision}
              onChange={(collected) =>
                setDetail((current) => current && { ...current, collected })
              }
            />
          ) : null}
          {post.canCollect && !loggedIn ? (
            <button
              aria-label="收藏讨论"
              class="atv-social-action"
              onClick={() => onLoginRequired("收藏讨论")}
              title="收藏讨论"
              type="button"
            >
              <DoulistBookmark collected={false} />
            </button>
          ) : null}
        </div>
        {likeError ? (
          <output class="atv-photo-social-message is-error">{likeError}</output>
        ) : null}
        {commentMessage ? (
          <output class="atv-photo-comment-status">{commentMessage}</output>
        ) : null}
      </>
    );
  };

  const commentCount =
    detail?.responses.pagination.totalComments ?? topic.replies ?? null;
  return (
    <ReaderModal
      articleLabel="讨论正文"
      closeLabel="关闭讨论"
      commentCount={commentCount}
      commentLabel="回应"
      header={
        <div class="atv-discussion-heading">
          <h2 class="atv-reader-title" id="atv-discussion-modal-title">
            {detail?.title ?? topic.title}
          </h2>
          {detail ? <DiscussionByline detail={detail} /> : null}
        </div>
      }
      id="atv-discussion-modal"
      onClose={onClose}
      renderComments={(open) => (
        <>
          <MediaResponsesList
            active={open}
            detail={detail?.responses ?? null}
            error={error && !detail ? "回应加载失败" : ""}
            isNavigating={loadingPage}
            listLabel="讨论回应列表"
            onLoadMore={loadResponses}
            onReply={startReply}
            pageError={pageError}
            renderCommentAction={(comment) =>
              detail && comment.vote ? (
                <DiscussionCommentVote
                  author={comment.author}
                  canUnlike={detail.apiPath.startsWith("group/topic/")}
                  initial={comment.vote}
                  key={authRevision}
                  onLoginRequired={() => onLoginRequired("给回应点赞")}
                  onVote={
                    loggedIn
                      ? (liked) =>
                          setDiscussionCommentLike(
                            detail.apiPath,
                            comment.id,
                            liked,
                            topic.href
                          )
                      : undefined
                  }
                />
              ) : null
            }
          />
          {detail ? (
            <div class="atv-photo-comments-dock" ref={composer}>
              {renderDock(detail)}
            </div>
          ) : null}
        </>
      )}
      titleId="atv-discussion-modal-title"
    >
      {detail ? (
        <HtmlContent className="atv-discussion-post-body" html={detail.body} />
      ) : null}
      {error ? (
        <div class="atv-discussion-status" role="alert">
          讨论加载失败{" "}
          <button
            class="atv-discussion-action"
            onClick={() => setRetry((count) => count + 1)}
            type="button"
          >
            重试
          </button>
        </div>
      ) : null}
      {!detail && !error ? (
        <ReaderArticleSkeleton label="正在加载讨论" />
      ) : null}
    </ReaderModal>
  );
};

export { DiscussionModal };
