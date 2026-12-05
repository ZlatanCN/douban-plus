import { Fragment } from "preact";
import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useId, useLayoutEffect, useRef } from "preact/hooks";

import type {
  CommentSortKey,
  ScoreFilterKey,
  SubjectComment,
} from "@/domains/subject-comments/domain";
import { IconPencil, IconSearch } from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";
import { Stars } from "@/shared/components/common/stars";
import { ModalShell } from "@/shared/components/modal";

import {
  FeedbackDrawerHeader,
  numberFormatter,
} from "../navigation/feedback-drawer-header";
import type { DistributionSegment } from "../navigation/feedback-drawer-header";

type CommentsDrawerProps = {
  doc: Document;
  onClose: () => void;
  onWrite?: (trigger: HTMLButtonElement) => void;
  overlayContent?: ComponentChildren;
  surfaceInert?: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  score: ScoreFilterKey;
  onScoreChange: (score: ScoreFilterKey) => void;
  sort: CommentSortKey;
  onSortChange: (sort: CommentSortKey) => void;
  counts: Readonly<Partial<Record<ScoreFilterKey, number>>>;
  distribution: readonly DistributionSegment[];
  comments: readonly SubjectComment[];
  status: "loading" | "error" | "ready";
  tail: "loading" | "error" | "more" | "done";
  total: number | undefined;
  totalShown: number;
  showSkeleton: boolean;
  noFriends: boolean;
  onRetry: () => void;
  onMore: () => void;
  renderVote: (comment: SubjectComment) => ComponentChildren;
  onReset: () => void;
};

const skeletonRows = [0, 1, 2, 3, 4];
const commentDatePattern = /^\d{4}-\d{2}-\d{2}/u;
const commentMonth = (comment: SubjectComment | undefined) =>
  comment?.time?.label.match(commentDatePattern)?.[0].slice(0, 7);

const CommentMetadata = ({
  rating,
  time,
}: Pick<SubjectComment, "rating" | "time">) => {
  if (rating === null && !time) {
    return null;
  }
  return (
    <span class="atv-comments-drawer-row-meta">
      {typeof rating === "number" ? (
        <>
          <span class="atv-sr-only">{rating} 星</span>
          <span aria-hidden="true">
            <Stars
              className="atv-comments-drawer-stars"
              outOfFive
              score={rating}
            />
          </span>
        </>
      ) : null}
      {rating !== null && time ? (
        <span aria-hidden="true" class="atv-comments-drawer-row-sep">
          ·
        </span>
      ) : null}
      {time ? (
        <time dateTime={time.label.match(commentDatePattern)?.[0]}>
          {time.label}
        </time>
      ) : null}
    </span>
  );
};

const CommentRow = ({
  comment,
  renderVote,
}: {
  comment: SubjectComment;
  renderVote: CommentsDrawerProps["renderVote"];
}) => {
  const { author, rating, time } = comment;
  const [initial] = author.name;
  const avatarColor = (initial?.codePointAt(0) ?? 0) % 8;
  return (
    <article class="atv-comments-drawer-row">
      <div class="atv-comments-drawer-row-top">
        <span
          aria-hidden="true"
          class="atv-comments-drawer-avatar"
          data-color={avatarColor}
        >
          <SafeImage alt="" fallback={initial} src={author.avatar} />
        </span>
        <div class="atv-comments-drawer-row-ident">
          {author.href ? (
            <a class="atv-comments-drawer-row-author" href={author.href}>
              {author.name}
            </a>
          ) : (
            <span class="atv-comments-drawer-row-author">{author.name}</span>
          )}
          <CommentMetadata rating={rating} time={time} />
        </div>
        <div class="atv-comments-drawer-vote-control">
          {renderVote(comment)}
        </div>
      </div>
      <p class="atv-comments-drawer-row-body">{comment.content}</p>
    </article>
  );
};

const DrawerSkeleton = () => (
  <div aria-hidden="true">
    {skeletonRows.map((row) => (
      <div class="atv-comments-drawer-skeleton-row" key={row}>
        <div class="atv-comments-drawer-skeleton-top">
          <span class="atv-comments-drawer-skeleton-avatar atv-skeleton-block" />
          <span class="atv-comments-drawer-skeleton-ident">
            <span class="atv-comments-drawer-skeleton-line atv-skeleton-block" />
            <span class="atv-comments-drawer-skeleton-line atv-skeleton-block" />
          </span>
        </div>
        <div class="atv-comments-drawer-skeleton-body">
          <span class="atv-comments-drawer-skeleton-line atv-skeleton-block" />
          <span class="atv-comments-drawer-skeleton-line atv-skeleton-block" />
          <span class="atv-comments-drawer-skeleton-line atv-skeleton-block" />
        </div>
      </div>
    ))}
  </div>
);

const emptyStates = {
  error: {
    action: "重新加载",
    detail: "豆瓣那边没有响应，稍等一下再试。",
    icon: (
      <svg aria-hidden="true" fill="none" viewBox="0 0 16 16">
        <circle
          cx="8"
          cy="8"
          r="6.6"
          stroke="currentColor"
          stroke-width="1.3"
        />
        <path
          d="M8 4.7v4"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-width="1.5"
        />
        <circle cx="8" cy="11.4" fill="currentColor" r=".85" />
      </svg>
    ),
    title: "短评没有加载出来",
  },
  follows: {
    action: "看全部短评",
    detail: "切回「热门」或「最新」，能看到所有豆瓣用户的短评。",
    icon: (
      <svg
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        stroke-width="1.3"
        viewBox="0 0 16 16"
      >
        <circle cx="6" cy="5.4" r="2.5" />
        <path
          d="M1.4 13.2c0-2.3 2-3.8 4.6-3.8s4.6 1.5 4.6 3.8"
          stroke-linecap="round"
        />
        <circle cx="11.8" cy="5.8" r="1.9" />
        <path d="M11 9.6c2 .3 3.5 1.6 3.5 3.4" stroke-linecap="round" />
      </svg>
    ),
    title: "友邻还没有人评价",
  },
  search: {
    action: "清除筛选",
    detail: "试试其他关键词，或者换一个评价筛选。",
    icon: <IconSearch />,
    title: "没有匹配的短评",
  },
};

const DrawerEmpty = ({
  kind,
  onAction,
}: {
  kind: keyof typeof emptyStates;
  onAction: () => void;
}) => {
  const { action, detail, icon, title } = emptyStates[kind];
  return (
    <div class="atv-comments-drawer-empty">
      {icon}
      <strong>{title}</strong>
      <p>{detail}</p>
      <button onClick={onAction} type="button">
        {action}
      </button>
    </div>
  );
};

const syncFade = (scroller: HTMLElement, fade: HTMLElement) => {
  fade.toggleAttribute(
    "data-hidden",
    scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 12
  );
};

const announcement = ({
  status,
  tail,
  sort,
  score,
  query,
  totalShown,
}: CommentsDrawerProps) => {
  if (status === "loading") {
    return "正在读取短评";
  }
  if (status === "error") {
    return "短评加载失败";
  }
  if (tail === "loading") {
    return "正在加载更多短评";
  }
  if (tail === "error") {
    return "更多短评加载失败";
  }
  if (!totalShown && tail === "done") {
    return emptyStates[sort === "follows" ? "follows" : "search"].title;
  }
  return `${query.trim() || score !== "all" ? "找到" : "已显示"} ${numberFormatter.format(totalShown)} 条短评`;
};

const DrawerRows = ({
  canAutoLoad,
  comments,
  isEmpty,
  noFriends,
  onManualPage,
  onReset,
  onRetry,
  renderVote,
  sentinelRef,
  showSkeleton,
  sort,
  status,
  tail,
  totalShown,
}: CommentsDrawerProps & {
  canAutoLoad: boolean;
  isEmpty: boolean;
  onManualPage: () => void;
  sentinelRef: RefObject<HTMLSpanElement | null>;
}) => (
  <>
    {status === "loading" && showSkeleton ? <DrawerSkeleton /> : null}
    {status === "loading" && !showSkeleton ? (
      <div class="atv-comments-drawer-tail">
        <LoadingSpinner />
      </div>
    ) : null}
    {status === "error" ? (
      <DrawerEmpty kind="error" onAction={onRetry} />
    ) : null}
    {isEmpty ? (
      <DrawerEmpty kind={noFriends ? "follows" : "search"} onAction={onReset} />
    ) : null}
    {status === "ready"
      ? comments.map((comment, index) => {
          const month = sort === "new" ? commentMonth(comment) : undefined;
          return (
            <Fragment key={comment.id}>
              {month && month !== commentMonth(comments[index - 1]) ? (
                <h3 class="atv-comments-drawer-month">
                  {month.slice(0, 4)}年{Number(month.slice(5))}月
                </h3>
              ) : null}
              <CommentRow comment={comment} renderVote={renderVote} />
            </Fragment>
          );
        })
      : null}
    {status === "ready" && !isEmpty ? (
      <div class="atv-comments-drawer-tail">
        {tail === "loading" ? <LoadingSpinner size="inline" /> : null}
        {tail === "more" && canAutoLoad ? (
          <span
            aria-hidden="true"
            class="atv-comments-drawer-sentinel"
            ref={sentinelRef}
          />
        ) : null}
        {tail === "more" && !canAutoLoad ? (
          <button
            class="atv-comments-drawer-retry"
            onClick={onManualPage}
            type="button"
          >
            继续查看短评
          </button>
        ) : null}
        {tail === "error" ? (
          <button
            class="atv-comments-drawer-retry"
            onClick={onRetry}
            type="button"
          >
            重新加载
          </button>
        ) : null}
        {tail === "done" ? (
          <span class="atv-comments-drawer-end">
            已显示全部 {numberFormatter.format(totalShown)} 条短评
          </span>
        ) : null}
      </div>
    ) : null}
  </>
);

const CommentsDrawer = (props: CommentsDrawerProps) => {
  const {
    comments,
    counts,
    distribution,
    doc,
    onClose,
    onMore,
    onQueryChange,
    onScoreChange,
    onSortChange,
    onWrite,
    overlayContent,
    query,
    score,
    sort,
    status,
    surfaceInert,
    tail,
    total,
    totalShown,
  } = props;
  const titleId = useId();
  const scrollRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLSpanElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef(onMore);
  const canAutoLoad =
    Boolean(doc.defaultView?.IntersectionObserver) &&
    (comments.length > 0 || (!query.trim() && score === "all"));
  const watchNextPage = status === "ready" && tail === "more" && canAutoLoad;
  const isEmpty = status === "ready" && tail === "done" && !comments.length;

  useLayoutEffect(() => {
    moreRef.current = onMore;
  }, [onMore]);

  useLayoutEffect(() => {
    const target = scrollRef.current;
    if (target) {
      target.scrollTop = 0;
    }
  }, [query, score, sort]);

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    const list = listRef.current;
    const fade = fadeRef.current;
    if (!(scroller && list && fade)) {
      return;
    }
    const update = () => syncFade(scroller, fade);
    const observer =
      doc.defaultView?.ResizeObserver &&
      new doc.defaultView.ResizeObserver(update);
    observer?.observe(scroller);
    observer?.observe(list);
    scroller.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer?.disconnect();
      scroller.removeEventListener("scroll", update);
    };
  }, [doc]);

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    const fade = fadeRef.current;
    if (scroller && fade) {
      syncFade(scroller, fade);
    }
  }, [comments, query, score, sort, status, tail]);

  useEffect(() => {
    const scroller = scrollRef.current;
    const sentinel = sentinelRef.current;
    const Observer = doc.defaultView?.IntersectionObserver;
    if (!watchNextPage || surfaceInert || !(scroller && sentinel && Observer)) {
      return;
    }
    const observer = new Observer(
      (entries) => {
        if (
          !entries.some(({ isIntersecting }) => isIntersecting) ||
          scroller.closest('[data-phase="closing"]')
        ) {
          return;
        }
        observer.disconnect();
        moreRef.current();
      },
      { root: scroller, rootMargin: "0px 0px 280px 0px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    comments.length,
    doc,
    query,
    score,
    sort,
    surfaceInert,
    totalShown,
    watchNextPage,
  ]);

  useLayoutEffect(() => {
    const view = doc.defaultView;
    const frame = view?.requestAnimationFrame(() => {
      const surface = scrollRef.current?.closest<HTMLElement>(
        ".atv-comments-drawer"
      );
      if (
        surface &&
        !surface.inert &&
        doc.activeElement?.classList.contains("atv-comments-drawer-close")
      ) {
        surface.focus({ preventScroll: true });
      }
    });
    return () => {
      if (frame !== undefined) {
        view?.cancelAnimationFrame(frame);
      }
    };
  }, [doc]);

  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className="atv-modal-overlay atv-comments-drawer-overlay"
      id="atv-comments-drawer"
      onClose={onClose}
      overlayContent={overlayContent}
      surfaceClassName="atv-comments-drawer"
      surfaceMotion="drawer"
      {...(typeof surfaceInert === "boolean" ? { surfaceInert } : {})}
    >
      <FeedbackDrawerHeader
        action={
          onWrite ? (
            <button
              aria-haspopup="dialog"
              aria-label="我要写短评"
              class="atv-modal-icon-button atv-comments-drawer-write"
              onClick={(event) => onWrite(event.currentTarget)}
              title="我要写短评"
              type="button"
            >
              <IconPencil />
            </button>
          ) : null
        }
        kind="comment"
        counts={counts}
        distribution={status === "ready" ? distribution : []}
        onQueryChange={onQueryChange}
        onScoreChange={onScoreChange}
        onSortChange={onSortChange}
        query={query}
        score={score}
        sort={sort}
        titleId={titleId}
        total={total}
      />
      <div class="atv-comments-drawer-body">
        <section
          aria-label="短评列表"
          class="atv-comments-drawer-scroll"
          ref={scrollRef}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users need to focus the scrolling region.
          tabIndex={0}
        >
          <output class="atv-sr-only">{announcement(props)}</output>
          <div class="atv-comments-drawer-list" ref={listRef}>
            <DrawerRows
              {...props}
              canAutoLoad={canAutoLoad}
              isEmpty={isEmpty}
              onManualPage={() => {
                scrollRef.current?.focus({ preventScroll: true });
                onMore();
              }}
              sentinelRef={sentinelRef}
            />
          </div>
        </section>
        <div
          aria-hidden="true"
          class="atv-comments-drawer-fade"
          data-hidden=""
          ref={fadeRef}
        />
      </div>
    </ModalShell>
  );
};

export { CommentsDrawer };
