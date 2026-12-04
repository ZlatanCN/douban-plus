import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";

import {
  DoulistBookmark,
  DoulistCollections,
  setRexxarReaction,
} from "@/domains/doulist";
import { HtmlContent } from "@/shared/components/common/html-content";
import { IconReshareArrows, IconThumb } from "@/shared/components/common/icons";
import { RexxarComments } from "@/shared/components/media-responses/rexxar-comments";
import { useRexxarComments } from "@/shared/components/media-responses/use-rexxar-comments";
import { PosterModal } from "@/shared/components/modal/poster-modal";
import type { ImageModalSource } from "@/shared/components/modal/poster-modal";
import { ReaderArticleSkeleton } from "@/shared/components/modal/reader-article-skeleton";
import { ReaderModal } from "@/shared/components/modal/reader-modal";
import { playEntrance, springConfigs } from "@/shared/utils/springs";

import { readNotePage, reshareNote } from "./note-api";
import type { NoteDetail, NoteSeed, NoteTag } from "./note-api";
import { canonicalNoteUrl } from "./note-identity";
import { NoteReshare } from "./note-reshare";

const EMPTY_TAGS: NoteTag[] = [];

type NoteContentModalProps = {
  authRevision?: number;
  isAuthenticated: boolean;
  note: NoteSeed;
  onClose: () => void;
  onLoginRequired?: (action: string, onAuthenticated?: () => void) => void;
};

const resolveNoteHeader = (detail: NoteDetail | null, seed: NoteSeed) => ({
  avatar: detail?.avatar || seed.avatar || "",
  edited: Boolean(detail?.edited),
  name: detail?.author || seed.author || "豆瓣用户",
  profileUrl: (detail?.authorHref || seed.authorHref || "").trim(),
  timeText: [detail?.date || seed.date || "", detail?.ipLocation || ""]
    .filter(Boolean)
    .join(" · "),
  title: detail?.title || seed.title,
});

const NoteModalHeader = ({
  detail,
  seed,
}: {
  detail: NoteDetail | null;
  seed: NoteSeed;
}) => {
  const { avatar, edited, name, profileUrl, timeText, title } =
    resolveNoteHeader(detail, seed);

  return (
    <div class="atv-review-modal-header">
      <div
        class="atv-review-modal-title atv-reader-title"
        id="atv-note-modal-title"
        tabindex={-1}
      >
        {title}
      </div>
      <div class="atv-review-modal-byline">
        <div
          class="atv-review-modal-avatar"
          style={avatar ? { backgroundImage: `url("${avatar}")` } : undefined}
        >
          {avatar ? null : name.slice(0, 1).toUpperCase()}
        </div>
        <div class="atv-review-modal-byline-text">
          <div class="atv-review-modal-byline-primary">
            {profileUrl ? (
              <a
                class="atv-review-modal-byline-name"
                href={profileUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                {name}
              </a>
            ) : (
              <span class="atv-review-modal-byline-name">{name}</span>
            )}
            {edited ? <span class="atv-note-meta-pill">已编辑</span> : null}
          </div>
          {timeText ? (
            <span class="atv-review-modal-byline-time">{timeText}</span>
          ) : null}
        </div>
      </div>
    </div>
  );
};

const NoteFooterMeta = ({
  copyright,
  tags,
}: {
  copyright: string;
  tags: NoteTag[];
}) => {
  if (tags.length === 0 && !copyright) {
    return null;
  }
  return (
    <footer class="atv-note-footer-meta">
      {tags.length > 0 ? (
        <ul aria-label="日记标签" class="atv-note-tags">
          {tags.map((tag) => (
            <li key={tag.href}>
              <a
                class="atv-note-tag"
                href={tag.href}
                rel="noopener noreferrer"
                target="_blank"
              >
                #{tag.label}
              </a>
            </li>
          ))}
        </ul>
      ) : null}
      {copyright ? <p class="atv-note-copyright">{copyright}</p> : null}
    </footer>
  );
};

const NoteSocialControls = ({
  authRevision,
  detail,
  isAuthenticated,
  liking,
  onCollectedChange,
  onLoginRequired,
  onReshare,
  onToggleLike,
}: {
  authRevision: number;
  detail: NoteDetail;
  isAuthenticated: boolean;
  liking: boolean;
  onCollectedChange: (collected: boolean) => void;
  onLoginRequired?: (action: string, onAuthenticated?: () => void) => void;
  onReshare: (text: string) => Promise<void>;
  onToggleLike: () => void;
}) => {
  const likeLabel = `${detail.liked ? "取消点赞" : "点赞"}（${detail.likes}）`;
  const collectLabel = `收藏日记（${detail.collects}）`;
  const reshareLabel = `转发日记（${detail.reshares}）`;

  return (
    <div class="atv-photo-social-actions">
      {detail.canLike ? (
        <button
          aria-label={likeLabel}
          aria-pressed={detail.liked}
          class={`atv-social-action atv-discussion-like${detail.liked ? " is-liked" : ""}`}
          disabled={liking}
          onClick={onToggleLike}
          title={likeLabel}
          type="button"
        >
          <IconThumb height="15" width="15" />
          <span aria-hidden="true" class="atv-social-action-count">
            {detail.likes}
          </span>
        </button>
      ) : null}
      {detail.canCollect && isAuthenticated ? (
        <DoulistCollections
          apiPath={detail.apiPath}
          collected={detail.collected}
          count={detail.collects}
          key={authRevision}
          onChange={onCollectedChange}
        />
      ) : null}
      {detail.canCollect && !isAuthenticated ? (
        <button
          aria-label={collectLabel}
          class="atv-social-action atv-discussion-like"
          onClick={() => onLoginRequired?.("收藏日记")}
          title={collectLabel}
          type="button"
        >
          <DoulistBookmark collected={false} />
          <span aria-hidden="true" class="atv-social-action-count">
            {detail.collects}
          </span>
        </button>
      ) : null}
      {detail.canReshare && isAuthenticated ? (
        <NoteReshare count={detail.reshares} onReshare={onReshare} />
      ) : null}
      {detail.canReshare && !isAuthenticated ? (
        <button
          aria-label={reshareLabel}
          class="atv-social-action atv-discussion-like"
          onClick={() => onLoginRequired?.("转发日记")}
          title={reshareLabel}
          type="button"
        >
          <IconReshareArrows height="15" width="15" />
          <span aria-hidden="true" class="atv-social-action-count">
            {detail.reshares}
          </span>
        </button>
      ) : null}
    </div>
  );
};

const NoteArticleBody = ({
  bodyHtml,
  copyright,
  error,
  noteId,
  onOpenImage,
  onRetry,
  tags,
  title,
}: {
  bodyHtml: string | null;
  copyright: string;
  error: boolean;
  noteId: string | null;
  onOpenImage: (image: ImageModalSource) => void;
  onRetry: () => void;
  tags: NoteTag[];
  title: string;
}) => {
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (noteId && bodyRef.current) {
      playEntrance(bodyRef.current, springConfigs.reviewBodyEntrance);
    }
  }, [noteId]);

  const handleBodyClick = (event: MouseEvent): void => {
    const { target } = event;
    if (!(target instanceof HTMLImageElement)) {
      return;
    }
    const src = target.currentSrc || target.src;
    if (!src) {
      return;
    }
    event.preventDefault();
    onOpenImage({ alt: target.alt || title || "日记配图", src });
  };

  if (error && !noteId) {
    return (
      <div class="atv-discussion-status" role="alert">
        日记加载失败{" "}
        <button class="atv-discussion-action" onClick={onRetry} type="button">
          重试
        </button>
      </div>
    );
  }

  if (!noteId || bodyHtml === null) {
    return <ReaderArticleSkeleton label="正在加载日记" />;
  }

  return (
    /* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Delegated click preview for inline note images. */
    <div onClick={handleBodyClick} ref={bodyRef}>
      <HtmlContent
        aria-live="polite"
        class="atv-review-modal-body atv-note-modal-body is-loaded"
        html={bodyHtml}
      />
      <NoteFooterMeta copyright={copyright} tags={tags} />
    </div>
  );
};

const NoteContentModal = ({
  authRevision = 0,
  isAuthenticated,
  note,
  onClose,
  onLoginRequired,
}: NoteContentModalProps) => {
  const [detail, setDetail] = useState<NoteDetail | null>(null);
  const [error, setError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [liking, setLiking] = useState(false);
  const [dockStatus, setDockStatus] = useState<{
    error?: boolean;
    text: string;
  } | null>(null);
  const [lightbox, setLightbox] = useState<ImageModalSource | null>(null);

  const pageHref = canonicalNoteUrl(note.id);
  const topic = useMemo(
    () => ({ id: note.id, kind: "note" as const, pageHref }),
    [note.id, pageHref]
  );
  const comments = useRexxarComments(topic, isAuthenticated, {
    noun: "回应",
    subjectNoun: "日记",
  });

  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    const load = async (): Promise<void> => {
      try {
        const result = await readNotePage(note.href, controller.signal);
        if (!controller.signal.aborted) {
          setDetail(result);
        }
      } catch {
        if (!controller.signal.aborted) {
          setError(true);
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [authRevision, note.href, retryCount]);

  const applyLike = (liked: boolean): void => {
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

  const handleToggleLike = (): void => {
    if (!detail || liking) {
      return;
    }
    if (!isAuthenticated) {
      onLoginRequired?.("给日记点赞");
      return;
    }
    const previous = detail.liked;
    const next = !previous;
    setLiking(true);
    setDockStatus(null);
    applyLike(next);
    const run = async (): Promise<void> => {
      try {
        const confirmed = await setRexxarReaction(detail.apiPath, next);
        applyLike(confirmed);
      } catch {
        applyLike(previous);
        setDockStatus({ error: true, text: "点赞状态更新失败，请重试" });
      }
      setLiking(false);
    };
    void run();
  };

  const handleCollectedChange = (collected: boolean): void => {
    setDetail(
      (current) =>
        current && {
          ...current,
          collected,
          collects: Math.max(
            0,
            current.collects + Number(collected) - Number(current.collected)
          ),
        }
    );
  };

  const handleReshare = async (text: string): Promise<void> => {
    if (!detail) {
      return;
    }
    setDockStatus(null);
    await reshareNote(detail, text);
    setDetail(
      (current) => current && { ...current, reshares: current.reshares + 1 }
    );
    setDockStatus({ text: "已转发到广播" });
  };

  const handleRetry = useCallback(() => {
    setRetryCount((count) => count + 1);
  }, []);

  const bodyHtml = detail?.bodyHtml ?? null;
  const copyright = detail?.copyright ?? "";
  const loadedNoteId = detail?.id ?? null;
  const tags = detail?.tags ?? EMPTY_TAGS;
  const articleTitle = detail?.title ?? note.title;
  const articleBody = useMemo(
    () => (
      <NoteArticleBody
        bodyHtml={bodyHtml}
        copyright={copyright}
        error={error}
        noteId={loadedNoteId}
        onOpenImage={setLightbox}
        onRetry={handleRetry}
        tags={tags}
        title={articleTitle}
      />
    ),
    [articleTitle, bodyHtml, copyright, error, handleRetry, loadedNoteId, tags]
  );

  const commentCount =
    comments.status === "loaded" ? comments.total : (note.replyCount ?? null);

  return (
    <>
      <ReaderModal
        articleLabel="日记正文"
        closeLabel="关闭日记"
        commentCount={commentCount}
        commentLabel="回应"
        header={<NoteModalHeader detail={detail} seed={note} />}
        id="atv-note-modal"
        onClose={onClose}
        renderComments={(open) => (
          <RexxarComments
            active={open}
            comments={comments}
            currentUserId={detail?.currentUserId ?? null}
            dockStatus={dockStatus}
            draftId="atv-note-comment-draft"
            enableDelete
            enableLike
            isAuthenticated={isAuthenticated}
            listLabel="日记回应列表"
            noun="回应"
            {...(onLoginRequired
              ? { onLoginRequired: (action) => onLoginRequired(action) }
              : {})}
            showAuthorBadge
            showIpLocation
            subjectNoun="日记"
            voteControls={
              open && detail ? (
                <NoteSocialControls
                  authRevision={authRevision}
                  detail={detail}
                  isAuthenticated={isAuthenticated}
                  liking={liking}
                  onCollectedChange={handleCollectedChange}
                  {...(onLoginRequired ? { onLoginRequired } : {})}
                  onReshare={handleReshare}
                  onToggleLike={handleToggleLike}
                />
              ) : null
            }
          />
        )}
        titleId="atv-note-modal-title"
      >
        {articleBody}
      </ReaderModal>
      {lightbox ? (
        <PosterModal
          alt={lightbox.alt}
          onClose={() => setLightbox(null)}
          src={lightbox.src}
        />
      ) : null}
    </>
  );
};

export { NoteContentModal };
export type { NoteContentModalProps };
