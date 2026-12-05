import { Fragment } from "preact";
import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useId, useLayoutEffect, useRef } from "preact/hooks";

import type { ReviewSortKey, SubjectReview } from "@/domains/subject-reviews";
import { IconSearch } from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";
import { Stars } from "@/shared/components/common/stars";
import { ModalShell } from "@/shared/components/modal";
import type { ScoreFilterKey } from "@/shared/utils/rating-bands";

import {
  FeedbackDrawerHeader,
  numberFormatter,
} from "../navigation/feedback-drawer-header";
import type { DistributionSegment } from "../navigation/feedback-drawer-header";

type ReviewsDrawerProps = {
  doc: Document;
  onClose: () => void;
  overlayContent?: ComponentChildren;
  surfaceInert?: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  score: ScoreFilterKey;
  onScoreChange: (score: ScoreFilterKey) => void;
  sort: ReviewSortKey;
  onSortChange: (sort: ReviewSortKey) => void;
  counts: Readonly<Partial<Record<ScoreFilterKey, number>>>;
  distribution: readonly DistributionSegment[];
  reviews: readonly SubjectReview[];
  status: "loading" | "error" | "ready";
  tail: "loading" | "error" | "more" | "done";
  total: number | undefined;
  totalLoaded: number;
  totalShown: number;
  showSkeleton: boolean;
  noFriends: boolean;
  onRetry: () => void;
  onMore: () => void;
  onOpenReview: (review: SubjectReview, trigger: HTMLButtonElement) => void;
  renderVote: (review: SubjectReview) => ComponentChildren;
  onReset: () => void;
};

const skeletonRows = [0, 1, 2, 3, 4];
const reviewDatePattern = /^\d{4}-\d{2}-\d{2}/u;
const replyCountPattern = /^(?<count>[\d,]+)\s*回应$/u;
const reviewMonth = (review: SubjectReview | undefined) =>
  review?.time.match(reviewDatePattern)?.[0].slice(0, 7);

const ReviewRow = ({
  onOpenReview,
  renderVote,
  review,
}: Pick<ReviewsDrawerProps, "onOpenReview" | "renderVote"> & {
  review: SubjectReview;
}) => {
  const { author, reply, stars, time, title } = review;
  const [initial] = author.name;
  const avatarColor = (initial?.codePointAt(0) ?? 0) % 8;
  const replyCount = reply?.label.match(replyCountPattern)?.groups?.count;
  return (
    <article class="atv-comments-drawer-row atv-reviews-drawer-row">
      <button
        aria-haspopup="dialog"
        aria-label={`展开阅读：${title}`}
        class="atv-review-open-button"
        onClick={(event) => onOpenReview(review, event.currentTarget)}
        type="button"
      />
      <div class="atv-comments-drawer-row-top atv-reviews-drawer-byline">
        <span
          aria-hidden="true"
          class="atv-comments-drawer-avatar"
          data-color={avatarColor}
        >
          <SafeImage alt="" fallback={initial} src={author.avatar} />
        </span>
        {author.href ? (
          <a class="atv-comments-drawer-row-author" href={author.href}>
            {author.name}
          </a>
        ) : (
          <span class="atv-comments-drawer-row-author">{author.name}</span>
        )}
        {stars > 0 || time ? (
          <span class="atv-comments-drawer-row-meta">
            <span aria-hidden="true" class="atv-comments-drawer-row-sep">
              ·
            </span>
            {stars > 0 ? (
              <>
                <span class="atv-sr-only">{stars} 星</span>
                <span aria-hidden="true">
                  <Stars
                    className="atv-comments-drawer-stars"
                    outOfFive
                    score={stars}
                  />
                </span>
              </>
            ) : null}
            {stars > 0 && time ? (
              <span aria-hidden="true" class="atv-comments-drawer-row-sep">
                ·
              </span>
            ) : null}
            {time ? (
              <time dateTime={time.match(reviewDatePattern)?.[0]}>{time}</time>
            ) : null}
          </span>
        ) : null}
      </div>
      <h3 class="atv-review-title">
        {title}
        {review.spoiler ? (
          <span class="atv-reviews-drawer-spoiler">剧透</span>
        ) : null}
      </h3>
      <p class="atv-review-excerpt">{review.content}</p>
      <div class="atv-reviews-drawer-foot">
        {reply ? (
          <span class="atv-review-reply">
            {replyCount ? `回应 ${replyCount}` : reply.label}
          </span>
        ) : null}
        <span aria-hidden="true" class="atv-review-readmore">
          展开阅读
        </span>
        <div class="atv-review-actions">{renderVote(review)}</div>
      </div>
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
        <div class="atv-comments-drawer-skeleton-line atv-skeleton-block" />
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
    title: "影评没有加载出来",
  },
  follows: {
    action: "看全部影评",
    detail: "切回「热门」或「最新」，能看到所有豆瓣用户的影评。",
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
    title: "友邻还没有人写影评",
  },
  search: {
    action: "清除筛选",
    detail: "换个关键词，或者清除筛选看看全部影评。",
    icon: <IconSearch />,
    title: "没有匹配的影评",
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
  noFriends,
  score,
  query,
  totalShown,
}: ReviewsDrawerProps) => {
  if (status === "loading") {
    return "正在读取影评";
  }
  if (status === "error") {
    return "影评加载失败";
  }
  if (tail === "loading") {
    return "正在加载更多影评";
  }
  if (tail === "error") {
    return "更多影评加载失败";
  }
  if (!totalShown && tail === "done") {
    return emptyStates[noFriends ? "follows" : "search"].title;
  }
  return `${query.trim() || score !== "all" ? "找到" : "已显示"} ${numberFormatter.format(totalShown)} 篇影评`;
};

const DrawerRows = ({
  canAutoLoad,
  reviews,
  isEmpty,
  noFriends,
  onManualPage,
  onOpenReview,
  onReset,
  onRetry,
  renderVote,
  moreButtonRef,
  sentinelRef,
  showSkeleton,
  sort,
  status,
  tail,
  totalShown,
}: ReviewsDrawerProps & {
  canAutoLoad: boolean;
  isEmpty: boolean;
  onManualPage: () => void;
  moreButtonRef: RefObject<HTMLButtonElement | null>;
  sentinelRef: RefObject<HTMLSpanElement | null>;
}) => (
  <>
    {status === "loading" && showSkeleton ? <DrawerSkeleton /> : null}
    {status === "loading" && !showSkeleton ? (
      <div class="atv-comments-drawer-tail">
        <LoadingSpinner size="inline" />
      </div>
    ) : null}
    {status === "error" ? (
      <DrawerEmpty kind="error" onAction={onRetry} />
    ) : null}
    {isEmpty ? (
      <DrawerEmpty kind={noFriends ? "follows" : "search"} onAction={onReset} />
    ) : null}
    {status === "ready"
      ? reviews.map((review, index) => {
          const month = sort === "hot" ? undefined : reviewMonth(review);
          return (
            <Fragment key={review.id}>
              {month && month !== reviewMonth(reviews[index - 1]) ? (
                <h3 class="atv-comments-drawer-month">
                  {month.slice(0, 4)}年{Number(month.slice(5))}月
                </h3>
              ) : null}
              <ReviewRow
                onOpenReview={onOpenReview}
                renderVote={renderVote}
                review={review}
              />
            </Fragment>
          );
        })
      : null}
    {status === "ready" &&
    tail === "more" &&
    !canAutoLoad &&
    !reviews.length ? (
      <p class="atv-comments-drawer-tail">已加载的影评中没有匹配结果</p>
    ) : null}
    {canAutoLoad ? (
      <span
        aria-hidden="true"
        class="atv-comments-drawer-sentinel"
        ref={sentinelRef}
      />
    ) : null}
    {status === "ready" && !isEmpty ? (
      <div class="atv-comments-drawer-tail">
        {tail === "loading" ? <LoadingSpinner size="inline" /> : null}
        {tail === "more" ? (
          <button
            class="atv-comments-drawer-retry"
            onClick={onManualPage}
            ref={moreButtonRef}
            type="button"
          >
            加载更多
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
            已显示全部 {numberFormatter.format(totalShown)} 篇影评
          </span>
        ) : null}
      </div>
    ) : null}
  </>
);

const ReviewsDrawer = (props: ReviewsDrawerProps) => {
  const {
    reviews,
    counts,
    distribution,
    doc,
    onClose,
    onMore,
    onQueryChange,
    onScoreChange,
    onSortChange,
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
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef(onMore);
  const canAutoLoad =
    Boolean(doc.defaultView?.IntersectionObserver) &&
    (reviews.length > 0 || !query.trim());
  const watchNextPage = status === "ready" && tail === "more" && canAutoLoad;
  const isEmpty = status === "ready" && tail === "done" && !reviews.length;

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
  }, [reviews, query, score, sort, status, tail]);

  useEffect(() => {
    const scroller = scrollRef.current;
    const sentinel = sentinelRef.current;
    const Observer = doc.defaultView?.IntersectionObserver;
    if (!watchNextPage || surfaceInert || !(scroller && sentinel && Observer)) {
      return;
    }
    let watching = true;
    const observer = new Observer(
      (entries) => {
        if (
          !watching ||
          doc.activeElement === moreButtonRef.current ||
          !entries.some(({ isIntersecting }) => isIntersecting) ||
          scroller.closest('[data-phase="closing"]')
        ) {
          return;
        }
        watching = false;
        observer.disconnect();
        moreRef.current();
      },
      { root: scroller, rootMargin: "0px 0px 280px 0px" }
    );
    observer.observe(sentinel);
    return () => {
      watching = false;
      observer.disconnect();
    };
  }, [
    reviews.length,
    doc,
    query,
    score,
    sort,
    surfaceInert,
    totalShown,
    watchNextPage,
  ]);

  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className="atv-modal-overlay atv-comments-drawer-overlay atv-reviews-drawer-overlay"
      focusSurface
      id="atv-reviews-drawer"
      onClose={onClose}
      overlayContent={overlayContent}
      surfaceClassName="atv-comments-drawer atv-reviews-drawer"
      surfaceMotion="drawer"
      {...(typeof surfaceInert === "boolean" ? { surfaceInert } : {})}
    >
      <FeedbackDrawerHeader
        kind="review"
        counts={counts}
        distribution={
          status === "ready" && reviews.length > 0 && !query.trim()
            ? distribution
            : []
        }
        loaded={status === "ready" ? props.totalLoaded : undefined}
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
          aria-label="影评列表"
          class="atv-comments-drawer-scroll"
          ref={scrollRef}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users need to focus the scrolling region.
          tabIndex={0}
        >
          <output class="atv-sr-only">{announcement(props)}</output>
          <div class="atv-comments-drawer-list" ref={listRef}>
            <DrawerRows
              {...props}
              canAutoLoad={watchNextPage}
              isEmpty={isEmpty}
              moreButtonRef={moreButtonRef}
              onManualPage={() => {
                scrollRef.current?.focus({ preventScroll: true });
                onMore();
              }}
              onReset={() => {
                scrollRef.current?.focus({ preventScroll: true });
                props.onReset();
              }}
              onRetry={() => {
                scrollRef.current?.focus({ preventScroll: true });
                props.onRetry();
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

export { ReviewsDrawer };
export type { ReviewsDrawerProps };
