import { Fragment } from "preact";
import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useId, useLayoutEffect, useRef } from "preact/hooks";

import { IconPencil, IconSearch } from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import { ModalShell } from "@/shared/components/modal";
import type { ScoreFilterKey } from "@/shared/utils/rating-bands";

import {
  observeDrawerFade,
  observeDrawerPagination,
  syncDrawerFade,
} from "./drawer-observers";
import {
  FeedbackDrawerHeader,
  numberFormatter,
} from "./feedback-drawer-header";
import type { DistributionSegment } from "./feedback-drawer-header";

type FeedbackDrawerSort = "hot" | "new" | "follows";

type FeedbackDrawerProps<TItem extends { id: string }> = {
  alwaysShowManualMore?: boolean;
  canAutoLoad: boolean;
  counts: Readonly<Partial<Record<ScoreFilterKey, number>>>;
  distribution: readonly DistributionSegment[];
  doc: Document;
  drawerId: string;
  emptyFollowsTitle: string;
  emptySearchDetail: string;
  focusSurface?: boolean;
  getMonth: (item: TItem | undefined) => string | undefined;
  items: readonly TItem[];
  kind: "comment" | "review";
  label: string;
  loaded?: number;
  manualMoreLabel: string;
  noFriends: boolean;
  onClose: () => void;
  onMore: () => void;
  onQueryChange: (query: string) => void;
  onReset: () => void;
  onRetry: () => void;
  onScoreChange: (score: ScoreFilterKey) => void;
  onSortChange: (sort: FeedbackDrawerSort) => void;
  onWrite?: (trigger: HTMLButtonElement) => void;
  overlayClassName: string;
  overlayContent?: ComponentChildren;
  query: string;
  renderRow: (item: TItem) => ComponentChildren;
  score: ScoreFilterKey;
  showMonthDividers: boolean;
  showSkeleton: boolean;
  skeletonExtraLine?: boolean;
  sort: FeedbackDrawerSort;
  spinnerSize?: "inline";
  status: "loading" | "error" | "ready";
  surfaceClassName: string;
  surfaceInert?: boolean;
  tail: "loading" | "error" | "more" | "done";
  total: number | undefined;
  totalShown: number;
  unit: string;
  unmatchedMoreHint?: string;
  writeLabel: string;
};

const skeletonRows = [0, 1, 2, 3, 4];

const iconError = (
  <svg aria-hidden="true" fill="none" viewBox="0 0 16 16">
    <circle cx="8" cy="8" r="6.6" stroke="currentColor" stroke-width="1.3" />
    <path
      d="M8 4.7v4"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-width="1.5"
    />
    <circle cx="8" cy="11.4" fill="currentColor" r=".85" />
  </svg>
);

const iconFollows = (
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
);

const DrawerSkeleton = ({ extraLine }: { extraLine?: boolean }) => (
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
        {extraLine ? (
          <div class="atv-comments-drawer-skeleton-line atv-skeleton-block" />
        ) : null}
        <div class="atv-comments-drawer-skeleton-body">
          <span class="atv-comments-drawer-skeleton-line atv-skeleton-block" />
          <span class="atv-comments-drawer-skeleton-line atv-skeleton-block" />
          <span class="atv-comments-drawer-skeleton-line atv-skeleton-block" />
        </div>
      </div>
    ))}
  </div>
);

const DrawerEmpty = ({
  action,
  detail,
  icon,
  onAction,
  title,
}: {
  action: string;
  detail: string;
  icon: ComponentChildren;
  onAction: () => void;
  title: string;
}) => (
  <div class="atv-comments-drawer-empty">
    {icon}
    <strong>{title}</strong>
    <p>{detail}</p>
    <button onClick={onAction} type="button">
      {action}
    </button>
  </div>
);

const announcementOf = <TItem extends { id: string }>(
  props: FeedbackDrawerProps<TItem>
) => {
  const {
    emptyFollowsTitle,
    label,
    noFriends,
    query,
    score,
    status,
    tail,
    totalShown,
    unit,
  } = props;
  if (status === "loading") {
    return `正在读取${label}`;
  }
  if (status === "error") {
    return `${label}加载失败`;
  }
  if (tail === "loading") {
    return `正在加载更多${label}`;
  }
  if (tail === "error") {
    return `更多${label}加载失败`;
  }
  if (!totalShown && tail === "done") {
    return noFriends ? emptyFollowsTitle : `没有匹配的${label}`;
  }
  return `${query.trim() || score !== "all" ? "找到" : "已显示"} ${numberFormatter.format(totalShown)} ${unit}${label}`;
};

const DrawerTail = ({
  alwaysShowManualMore,
  canAutoLoad,
  label,
  manualMoreLabel,
  moreButtonRef,
  onManualPage,
  onRetry,
  sentinelRef,
  tail,
  totalShown,
  unit,
}: {
  alwaysShowManualMore?: boolean;
  canAutoLoad: boolean;
  label: string;
  manualMoreLabel: string;
  moreButtonRef: RefObject<HTMLButtonElement | null>;
  onManualPage: () => void;
  onRetry: () => void;
  sentinelRef: RefObject<HTMLSpanElement | null>;
  tail: "loading" | "error" | "more" | "done";
  totalShown: number;
  unit: string;
}) => (
  <div class="atv-comments-drawer-tail">
    {tail === "loading" ? <LoadingSpinner size="inline" /> : null}
    {!alwaysShowManualMore && tail === "more" && canAutoLoad ? (
      <span
        aria-hidden="true"
        class="atv-comments-drawer-sentinel"
        ref={sentinelRef}
      />
    ) : null}
    {tail === "more" && (alwaysShowManualMore || !canAutoLoad) ? (
      <button
        class="atv-comments-drawer-retry"
        onClick={onManualPage}
        ref={moreButtonRef}
        type="button"
      >
        {manualMoreLabel}
      </button>
    ) : null}
    {tail === "error" ? (
      <button class="atv-comments-drawer-retry" onClick={onRetry} type="button">
        重新加载
      </button>
    ) : null}
    {tail === "done" ? (
      <span class="atv-comments-drawer-end">
        已显示全部 {numberFormatter.format(totalShown)} {unit}
        {label}
      </span>
    ) : null}
  </div>
);

const DrawerRows = <TItem extends { id: string }>(
  props: FeedbackDrawerProps<TItem> & {
    isEmpty: boolean;
    moreButtonRef: RefObject<HTMLButtonElement | null>;
    onManualPage: () => void;
    sentinelRef: RefObject<HTMLSpanElement | null>;
    watchNextPage: boolean;
  }
) => {
  const {
    alwaysShowManualMore,
    emptyFollowsTitle,
    emptySearchDetail,
    getMonth,
    isEmpty,
    items,
    label,
    noFriends,
    onReset,
    onRetry,
    renderRow,
    sentinelRef,
    showMonthDividers,
    showSkeleton,
    skeletonExtraLine,
    spinnerSize,
    status,
    tail,
    unmatchedMoreHint,
    watchNextPage,
  } = props;
  if (status === "loading") {
    return showSkeleton ? (
      <DrawerSkeleton extraLine={Boolean(skeletonExtraLine)} />
    ) : (
      <div class="atv-comments-drawer-tail">
        <LoadingSpinner {...(spinnerSize ? { size: spinnerSize } : {})} />
      </div>
    );
  }
  if (status === "error") {
    return (
      <DrawerEmpty
        action="重新加载"
        detail="豆瓣那边没有响应，稍等一下再试。"
        icon={iconError}
        onAction={onRetry}
        title={`${label}没有加载出来`}
      />
    );
  }
  if (isEmpty) {
    return (
      <DrawerEmpty
        action={noFriends ? `看全部${label}` : "清除筛选"}
        detail={
          noFriends
            ? `切回「热门」或「最新」，能看到所有豆瓣用户的${label}。`
            : emptySearchDetail
        }
        icon={noFriends ? iconFollows : <IconSearch />}
        onAction={onReset}
        title={noFriends ? emptyFollowsTitle : `没有匹配的${label}`}
      />
    );
  }
  return (
    <>
      {items.map((item, index) => {
        const month = showMonthDividers ? getMonth(item) : undefined;
        return (
          <Fragment key={item.id}>
            {month && month !== getMonth(items[index - 1]) ? (
              <h3 class="atv-comments-drawer-month">
                {month.slice(0, 4)}年{Number(month.slice(5))}月
              </h3>
            ) : null}
            {renderRow(item)}
          </Fragment>
        );
      })}
      {unmatchedMoreHint &&
      tail === "more" &&
      !watchNextPage &&
      !items.length ? (
        <p class="atv-comments-drawer-tail">{unmatchedMoreHint}</p>
      ) : null}
      {alwaysShowManualMore && watchNextPage ? (
        <span
          aria-hidden="true"
          class="atv-comments-drawer-sentinel"
          ref={sentinelRef}
        />
      ) : null}
      <DrawerTail {...props} />
    </>
  );
};

const FeedbackDrawer = <TItem extends { id: string }>(
  props: FeedbackDrawerProps<TItem>
) => {
  const {
    alwaysShowManualMore,
    canAutoLoad,
    counts,
    distribution,
    doc,
    drawerId,
    focusSurface,
    items,
    kind,
    label,
    loaded,
    onClose,
    onMore,
    onQueryChange,
    onReset,
    onRetry,
    onScoreChange,
    onSortChange,
    onWrite,
    overlayClassName,
    overlayContent,
    query,
    score,
    sort,
    status,
    surfaceClassName,
    surfaceInert,
    tail,
    total,
    totalShown,
    writeLabel,
  } = props;
  const titleId = useId();
  const scrollRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLSpanElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef(onMore);
  const watchNextPage = status === "ready" && tail === "more" && canAutoLoad;
  const isEmpty = status === "ready" && tail === "done" && !items.length;

  useLayoutEffect(() => {
    moreRef.current = onMore;
  }, [onMore]);

  useLayoutEffect(() => {
    const target = scrollRef.current;
    if (target) {
      target.scrollTop = 0;
    }
  }, [query, score, sort]);

  useLayoutEffect(
    () =>
      observeDrawerFade(scrollRef.current, listRef.current, fadeRef.current),
    []
  );

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    const fade = fadeRef.current;
    if (scroller && fade) {
      syncDrawerFade(scroller, fade);
    }
  }, [items, query, score, sort, status, tail]);

  useEffect(() => {
    if (!(watchNextPage && !surfaceInert)) {
      return;
    }
    return observeDrawerPagination(
      scrollRef.current,
      sentinelRef.current,
      () => moreRef.current(),
      alwaysShowManualMore ? moreButtonRef : undefined
    );
  }, [
    alwaysShowManualMore,
    doc,
    items.length,
    query,
    score,
    sort,
    surfaceInert,
    totalShown,
    watchNextPage,
  ]);

  useLayoutEffect(() => {
    if (focusSurface) {
      return;
    }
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
  }, [doc, focusSurface]);

  const focusScrollerAnd = (action: () => void) => () => {
    scrollRef.current?.focus({ preventScroll: true });
    action();
  };

  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className={overlayClassName}
      {...(focusSurface ? { focusSurface: true } : {})}
      id={drawerId}
      onClose={onClose}
      overlayContent={overlayContent}
      surfaceClassName={surfaceClassName}
      surfaceMotion="drawer"
      {...(typeof surfaceInert === "boolean" ? { surfaceInert } : {})}
    >
      <FeedbackDrawerHeader
        action={
          onWrite ? (
            <button
              aria-haspopup="dialog"
              aria-label={writeLabel}
              class="atv-modal-icon-button atv-comments-drawer-write"
              onClick={(event) => onWrite(event.currentTarget)}
              title={writeLabel}
              type="button"
            >
              <IconPencil />
            </button>
          ) : null
        }
        counts={counts}
        distribution={distribution}
        kind={kind}
        label={label}
        {...(loaded === undefined ? {} : { loaded })}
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
          aria-label={`${label}列表`}
          class="atv-comments-drawer-scroll"
          ref={scrollRef}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users need to focus the scrolling region.
          tabIndex={0}
        >
          <output class="atv-sr-only">{announcementOf(props)}</output>
          <div class="atv-comments-drawer-list" ref={listRef}>
            <DrawerRows
              {...props}
              isEmpty={isEmpty}
              moreButtonRef={moreButtonRef}
              onManualPage={focusScrollerAnd(onMore)}
              onReset={focusSurface ? focusScrollerAnd(onReset) : onReset}
              onRetry={focusSurface ? focusScrollerAnd(onRetry) : onRetry}
              sentinelRef={sentinelRef}
              watchNextPage={watchNextPage}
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

export { FeedbackDrawer };
export type { FeedbackDrawerProps };
