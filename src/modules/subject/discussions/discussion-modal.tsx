import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import type { DiscussionTopic } from "@/modules/subject/domain";
import { HtmlContent } from "@/shared/components/common/html-content";
import { IconThumb } from "@/shared/components/common/icons";
import { CommentComposer } from "@/shared/components/media-responses/comment-composer";
import { CommentEntry } from "@/shared/components/media-responses/comment-panel-controls";
import {
  extractLegacyResponses,
  MediaResponseLoginRequiredError,
  postLegacyResponse,
} from "@/shared/components/media-responses/legacy-responses";
import { MediaResponsesList } from "@/shared/components/media-responses/response-panel";
import type {
  MediaComment,
  MediaCommentReplyTarget,
} from "@/shared/components/media-responses/types";
import { ReaderArticleSkeleton } from "@/shared/components/modal/reader-article-skeleton";
import { ReaderModal } from "@/shared/components/modal/reader-modal";

import {
  DiscussionBookmark,
  DiscussionCollections,
} from "./discussion-collections";
import { DiscussionCommentVote } from "./discussion-comment-vote";
import {
  readDiscussionPage,
  setDiscussionCommentLike,
  setDiscussionLike,
} from "./discussion-detail";
import type { DiscussionDetail } from "./discussion-detail";

const mergeComments = (current: MediaComment[], incoming: MediaComment[]) => {
  const comments = new Map(current.map((comment) => [comment.id, comment]));
  for (const comment of incoming) {
    comments.set(comment.id, comment);
  }
  return [...comments.values()].toSorted(
    (left, right) =>
      left.start - right.start || Number(left.id) - Number(right.id)
  );
};

const DiscussionByline = ({ detail }: { detail: DiscussionDetail }) => (
  <div class="atv-discussion-byline">
    {detail.avatar ? <img alt="" src={detail.avatar} /> : null}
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
  const pageRequest = useRef<AbortController | null>(null);

  useEffect(() => {
    const request = new AbortController();
    setError(false);
    const loadDetail = async () => {
      try {
        const result = await readDiscussionPage(topic.href, request.signal);
        if (!request.signal.aborted) {
          setDetail(result);
        }
      } catch {
        if (!request.signal.aborted) {
          setError(true);
        }
      }
    };
    void loadDetail();
    return () => {
      request.abort();
      pageRequest.current?.abort();
    };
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

  const loadResponses = async (href: string, request: AbortController) => {
    if (loadingPage || submitting) {
      return;
    }
    setLoadingPage(true);
    setPageError("");
    try {
      const { responses } = await readDiscussionPage(href, request.signal);
      if (!request.signal.aborted) {
        setDetail(
          (current) =>
            current && {
              ...current,
              responses: {
                ...current.responses,
                comments: mergeComments(
                  current.responses.comments,
                  responses.comments
                ),
                pagination: responses.pagination,
              },
            }
        );
      }
    } catch {
      if (!request.signal.aborted) {
        setPageError("回应加载失败");
      }
    }
    setLoadingPage(false);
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
      applyLike(await setDiscussionLike(detail.apiPath, !detail.liked));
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
    if (
      !detail ||
      (!content && !image) ||
      form?.kind !== "legacy" ||
      submitting ||
      loadingPage
    ) {
      return;
    }
    setSubmitting(true);
    setCommentMessage("");
    setSubmitFailed(false);
    try {
      const { html, url } = await postLegacyResponse(
        document,
        form,
        content,
        form.syncToBroadcast !== undefined &&
          (broadcast ?? form.syncToBroadcast),
        reply,
        { image, multipart: true }
      );
      const page = new DOMParser().parseFromString(html, "text/html");
      let responses = extractLegacyResponses(page, url);
      const postedId = url.hash.match(/^#c?(?<id>\d+)$/u)?.groups?.id;
      const findPosted = (comments: MediaComment[]) =>
        comments.findLast(
          (comment) =>
            (postedId
              ? comment.id === postedId
              : comment.content.replaceAll(/\s+/gu, " ") ===
                  content.replaceAll(/\s+/gu, " ") &&
                (!image || Boolean(comment.images?.length))) &&
            !detail.responses.comments.some(
              (existing) => existing.id === comment.id
            )
        );
      let posted = findPosted(responses.comments);
      const lastPage = new URL(responses.pagination.lastPageHref);
      if (!posted && lastPage.search !== url.search) {
        try {
          ({ responses } = await readDiscussionPage(lastPage.href));
          posted = findPosted(responses.comments);
        } catch {
          // The write already completed. Leave confirmation to the original page.
        }
      }
      if (!posted) {
        setSubmitFailed(true);
        setCommentMessage("未能确认回应是否发送成功。");
        setSubmitting(false);
        return;
      }
      setDetail(
        (current) =>
          current && {
            ...current,
            responses: {
              ...current.responses,
              comments: mergeComments(current.responses.comments, [posted]),
              pagination: {
                ...current.responses.pagination,
                totalComments:
                  responses.pagination.totalComments ??
                  current.responses.pagination.totalComments,
              },
            },
          }
      );
      setDraft("");
      setImage(null);
      setBroadcast(null);
      closeComposer();
      setCommentMessage("回应已发送");
    } catch (error_) {
      setSubmitFailed(true);
      if (error_ instanceof MediaResponseLoginRequiredError) {
        onLoginRequired("回应讨论");
      }
      setCommentMessage(
        error_ instanceof Error ? error_.message : "回应发送失败，请重试"
      );
    }
    setSubmitting(false);
  };

  const renderDock = (post: DiscussionDetail) => {
    const form = post.responses.commentForm;
    if (composerOpen && loggedIn && form?.kind === "legacy") {
      return (
        <CommentComposer
          attachment={
            form.imageAccept
              ? { accept: form.imageAccept, file: image, onChange: setImage }
              : null
          }
          broadcast={
            form.syncToBroadcast === undefined
              ? null
              : {
                  checked: broadcast ?? form.syncToBroadcast,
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
              class={`atv-photo-social-action atv-discussion-like${post.liked ? " is-liked" : ""}`}
              disabled={liking}
              onClick={toggleLike}
              title={likeLabel}
              type="button"
            >
              <IconThumb height="16" width="16" />
              <span aria-hidden="true" class="atv-photo-social-action-count">
                {post.likes}
              </span>
            </button>
          ) : null}
          {post.canCollect && loggedIn ? (
            <DiscussionCollections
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
              class="atv-photo-social-action"
              onClick={() => onLoginRequired("收藏讨论")}
              title="收藏讨论"
              type="button"
            >
              <DiscussionBookmark collected={false} />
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
            onLoadMore={(href) => {
              const request = new AbortController();
              pageRequest.current = request;
              return loadResponses(href, request);
            }}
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
