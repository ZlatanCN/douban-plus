import type { ComponentChildren, RefObject } from "preact";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";

import type { Trailer } from "@/modules/subject/domain";
import { IconImage, IconPlay } from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalCloseButton } from "@/shared/components/modal/modal-close-button";
import { useModalClose } from "@/shared/components/modal/modal-close-context";
import { ModalShell } from "@/shared/components/modal/modal-shell";

import {
  fetchMediaCounts,
  fetchMediaPage,
  mediaPageHref,
  MEDIA_TABS,
} from "./media-drawer-data";
import type { MediaKind, MediaPage, MediaPhoto } from "./media-drawer-data";

type MediaDrawerSession = {
  overview: Map<string, Partial<Record<MediaKind, number>>>;
  pages: Map<MediaKind, MediaPage>;
  scroll: Map<MediaKind, number>;
};

const createMediaDrawerSession = (): MediaDrawerSession => ({
  overview: new Map(),
  pages: new Map(),
  scroll: new Map(),
});

type MediaDrawerProps = {
  session: MediaDrawerSession;
  subjectId: string;
  onClose: () => void;
  onOpenPhoto: (
    photo: MediaPhoto,
    category: string,
    trigger: HTMLElement
  ) => void;
  onOpenTrailer: (
    trailer: Trailer,
    trailers: Trailer[],
    trigger: HTMLElement
  ) => void;
  onUpload: (trigger: HTMLButtonElement) => void;
  suspended: boolean;
};

type TabState = {
  page?: MediaPage;
  status: "loading" | "ready" | "error";
};

type MasonrySize = { width: number; columns: number; gap: number };

const formatter = new Intl.NumberFormat("zh-CN");
const skeletonTiles = Array.from({ length: 9 }, (_, index) => index);
const noPhotos: MediaPhoto[] = [];
const noTrailers: Trailer[] = [];
const initialSize = { columns: 3, gap: 10, width: 0 };

const masonryLayout = (
  photos: MediaPhoto[],
  skeleton: boolean,
  size: MasonrySize,
  measured: Record<string, number>
) => {
  const { columns, gap, width } = size;
  const columnWidth = Math.max(0, (width - gap * (columns - 1)) / columns);
  const heights = Array.from({ length: columns }, () => 0);
  const ratios = skeleton
    ? skeletonTiles.map(() => 1.5)
    : photos.map((photo) => photo.aspectRatio || measured[photo.href] || 1);
  const positions = ratios.map((ratio) => {
    const top = Math.min(...heights);
    const column = heights.indexOf(top);
    heights[column] = top + columnWidth / ratio + gap;
    return {
      aspectRatio: ratio,
      insetInlineStart: `${column * (columnWidth + gap)}px`,
      top: `${top}px`,
      width: `${columnWidth}px`,
    };
  });
  return { height: Math.max(0, Math.max(...heights) - gap), positions };
};

const mergePage = (
  previous: MediaPage | undefined,
  page: MediaPage
): MediaPage => {
  if (!previous || previous.kind === "video" || page.kind === "video") {
    return page;
  }
  const seen = new Set(previous.photos.map((photo) => photo.href));
  const photos = [
    ...previous.photos,
    ...page.photos.filter((photo) => !seen.has(photo.href)),
  ];
  return { ...page, count: page.next ? null : photos.length, photos };
};

const useMediaTabs = (
  subjectId: string,
  kind: MediaKind,
  session: MediaDrawerSession,
  suspended: boolean
) => {
  const [tabs, setTabs] = useState<Partial<Record<MediaKind, TabState>>>(() =>
    Object.fromEntries(
      [...session.pages].map(([key, page]) => [key, { page, status: "ready" }])
    )
  );
  const [counts, setCounts] = useState<Partial<Record<MediaKind, number>>>(
    () => session.overview.get(subjectId) ?? {}
  );
  const requests = useRef(new Map<MediaKind, AbortController>());
  const tab = tabs[kind];
  const href = tab?.page ? tab.page.next : mediaPageHref(subjectId, kind);

  useLayoutEffect(() => {
    const pending = requests.current;
    return () => {
      for (const request of pending.values()) {
        request.abort();
      }
      pending.clear();
    };
  }, []);

  useEffect(() => {
    if (session.overview.has(subjectId)) {
      return;
    }
    const request = new AbortController();
    const readCounts = async () => {
      try {
        const result = await fetchMediaCounts(subjectId, request.signal);
        if (!request.signal.aborted) {
          session.overview.set(subjectId, result);
          setCounts(result);
        }
      } catch {
        // Individual pages can still supply counts.
      }
    };
    void readCounts();
    return () => request.abort();
  }, [kind, session, subjectId]);

  const load = useCallback(
    async (tabKind: MediaKind, url: string) => {
      const pending = requests.current;
      if (pending.has(tabKind)) {
        return;
      }
      const request = new AbortController();
      pending.set(tabKind, request);
      setTabs((current) => ({
        ...current,
        [tabKind]: { ...current[tabKind], status: "loading" },
      }));
      const result = await fetchMediaPage(url, request.signal).catch(
        () => null
      );
      if (request.signal.aborted) {
        return;
      }
      pending.delete(tabKind);
      if (!result || result.kind !== tabKind || result.next === url) {
        setTabs((current) => ({
          ...current,
          [tabKind]: { ...current[tabKind], status: "error" },
        }));
        return;
      }
      const page = mergePage(session.pages.get(tabKind), result);
      session.pages.set(tabKind, page);
      setTabs((current) => ({
        ...current,
        [tabKind]: { page, status: "ready" },
      }));
    },
    [session]
  );

  useEffect(() => {
    if (!session.pages.has("video")) {
      void load("video", mediaPageHref(subjectId, "video"));
    }
  }, [load, session, subjectId]);

  useEffect(() => {
    if (!suspended && !tab && href) {
      void load(kind, href);
    }
  }, [href, kind, load, suspended, tab]);

  return { counts, href, load, tabs };
};

const MediaGrid = ({
  initialLoading,
  kind,
  label,
  onOpenPhoto,
  onOpenTrailer,
  page,
}: Pick<MediaDrawerProps, "onOpenPhoto" | "onOpenTrailer"> & {
  initialLoading: boolean;
  kind: MediaKind;
  label: string;
  page: MediaPage | undefined;
}) => {
  const gridRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(initialSize);
  const [measured, setMeasured] = useState<Record<string, number>>({});
  const scrollAnchor = useRef(new Map<HTMLElement, number>());
  const video = kind === "video";
  const photos = page && page.kind !== "video" ? page.photos : noPhotos;
  const trailers = page?.kind === "video" ? page.trailers : noTrailers;
  const columnLayout = useMemo(
    () => masonryLayout(photos, initialLoading && !video, size, measured),
    [photos, initialLoading, video, size, measured]
  );

  useLayoutEffect(() => {
    const panel = gridRef.current?.parentElement;
    const anchors = scrollAnchor.current;
    const [anchor] = anchors;
    anchors.clear();
    if (panel && anchor && panel.contains(anchor[0])) {
      panel.scrollBy({
        behavior: "instant",
        top: anchor[0].offsetTop - anchor[1],
      });
    }
  }, [columnLayout]);

  const recordNaturalRatio = (
    photo: MediaPhoto,
    { width, height }: { width: number; height: number }
  ) => {
    if (photo.aspectRatio) {
      return;
    }
    const grid = gridRef.current;
    const panel = grid?.parentElement;
    const anchors = scrollAnchor.current;
    if (grid && panel && !anchors.size && panel.scrollTop > 0) {
      const { top } = panel.getBoundingClientRect();
      const anchor = [
        ...grid.querySelectorAll<HTMLButtonElement>("button"),
      ].find((tile) => tile.getBoundingClientRect().bottom > top);
      if (anchor) {
        anchors.set(anchor, anchor.offsetTop);
      }
    }
    const ratio = width / height;
    setMeasured((current) =>
      current[photo.href] === ratio
        ? current
        : { ...current, [photo.href]: ratio }
    );
  };

  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!grid) {
      return;
    }
    const measure = () => {
      const width = grid.clientWidth;
      const style = getComputedStyle(grid);
      const columns =
        Number(style.getPropertyValue("--atv-media-drawer-columns")) ||
        initialSize.columns;
      const gap = Number(style.columnGap.replace("px", "")) || initialSize.gap;
      setSize((current) =>
        current.width === width &&
        current.columns === columns &&
        current.gap === gap
          ? current
          : { columns, gap, width }
      );
    };
    measure();
    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(grid);
      return () => observer.disconnect();
    }
  }, []);

  return (
    <div
      aria-hidden={initialLoading || undefined}
      class={
        video
          ? "atv-media-drawer-grid atv-media-drawer-videos"
          : "atv-media-drawer-grid atv-media-drawer-masonry"
      }
      ref={gridRef}
      style={video ? undefined : { height: `${columnLayout.height}px` }}
    >
      {initialLoading
        ? skeletonTiles.map((index) => (
            <div
              class="atv-media-drawer-tile atv-media-drawer-placeholder atv-skeleton-block"
              key={index}
              style={video ? undefined : columnLayout.positions[index]}
            />
          ))
        : null}
      {photos.map((photo, index) => (
        <button
          aria-label={`查看${label}第 ${index + 1} 张`}
          class="atv-media-drawer-tile"
          key={photo.href}
          onClick={(event) => onOpenPhoto(photo, label, event.currentTarget)}
          style={columnLayout.positions[index]}
          type="button"
        >
          <SafeImage
            alt=""
            onLoad={(dimensions) => recordNaturalRatio(photo, dimensions)}
            src={photo.src}
          />
          <span aria-hidden="true" class="atv-media-drawer-zoom">
            <svg
              fill="none"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="1.65"
              viewBox="0 0 24 24"
            >
              <path d="M8 4H4v4m12-4h4v4m0 8v4h-4M4 16v4h4" />
            </svg>
          </span>
        </button>
      ))}
      {trailers.map((trailer) => (
        <div key={trailer.trailerPageUrl}>
          <button
            aria-label={`播放${trailer.title}`}
            class="atv-media-drawer-tile"
            onClick={(event) =>
              onOpenTrailer(trailer, trailers, event.currentTarget)
            }
            type="button"
          >
            <SafeImage alt="" src={trailer.thumbUrl} />
            <span class="atv-media-drawer-play">
              <IconPlay />
            </span>
            {trailer.duration ? (
              <span aria-hidden="true" class="atv-media-drawer-duration">
                {trailer.duration}
              </span>
            ) : null}
          </button>
          <p class="atv-media-drawer-video-title">{trailer.title}</p>
        </div>
      ))}
    </div>
  );
};

const MediaTail = ({
  failed,
  kind,
  load,
  loading,
  next,
  onRetry,
  scrollRef,
  suspended,
}: {
  failed: boolean;
  kind: MediaKind;
  load: (kind: MediaKind, href: string) => Promise<void>;
  loading: boolean;
  next: string;
  onRetry: () => void;
  scrollRef: RefObject<HTMLDivElement | null>;
  suspended: boolean;
}) => {
  const tailRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = scrollRef.current;
    const tail = tailRef.current;
    if (
      suspended ||
      loading ||
      failed ||
      !root ||
      !tail ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }
    let observing = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (observing && entry?.isIntersecting) {
          observer.disconnect();
          void load(kind, next);
        }
      },
      { root, rootMargin: "0px 0px 220px" }
    );
    observer.observe(tail);
    return () => {
      observing = false;
      observer.disconnect();
    };
  }, [failed, kind, load, loading, next, scrollRef, suspended]);

  return (
    <div
      class="atv-media-drawer-tail"
      data-loading={loading || undefined}
      ref={tailRef}
    >
      {loading ? <LoadingSpinner /> : null}
      {failed || typeof IntersectionObserver === "undefined" ? (
        <button
          class="atv-media-drawer-action"
          disabled={loading || suspended}
          onClick={onRetry}
          type="button"
        >
          {failed ? "重新加载影像" : "加载更多"}
        </button>
      ) : null}
    </div>
  );
};

const mediaStatus = (tab: TabState | undefined) => {
  if (!tab || tab.status === "loading") {
    return tab?.page ? "正在读取更多影像" : "正在读取影像";
  }
  if (tab.status === "error") {
    return tab.page ? "影像加载失败" : "";
  }
  const count =
    tab.page?.kind === "video"
      ? tab.page.trailers.length
      : tab.page?.photos.length;
  return count ? `已显示 ${count} 项` : "";
};

const MediaDrawerHeading = ({
  onUpload,
  tabTotals,
  titleId,
}: Pick<MediaDrawerProps, "onUpload"> & {
  tabTotals: readonly (number | null | undefined)[];
  titleId: string;
}) => {
  const close = useModalClose();
  const knownTotals = tabTotals.filter((total) => typeof total === "number");
  const total =
    knownTotals.length === MEDIA_TABS.length
      ? knownTotals.reduce((sum, count) => sum + count, 0)
      : null;
  return (
    <div class="atv-media-drawer-context">
      <h2 class="atv-media-drawer-title" id={titleId}>
        全部影像
        {total === null ? null : (
          <span class="atv-drawer-total">{formatter.format(total)}</span>
        )}
      </h2>
      <div class="atv-media-drawer-actions">
        <button
          aria-haspopup="dialog"
          aria-label="上传图片"
          class="atv-modal-icon-button atv-media-drawer-upload"
          onClick={(event) => onUpload(event.currentTarget)}
          title="上传图片"
          type="button"
        >
          <IconImage />
        </button>
        <ModalCloseButton
          ariaLabel="关闭影像抽屉"
          autoFocus
          className="atv-media-drawer-close"
          onClick={close}
          size={18}
        />
      </div>
    </div>
  );
};

const MediaDrawerContent = ({
  onOpenPhoto,
  onOpenTrailer,
  onUpload,
  session,
  subjectId,
  suspended,
  titleId,
}: Omit<MediaDrawerProps, "onClose"> & { titleId: string }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const scrollRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const manualPages = useRef(new Map<MediaKind, number>());
  const panelId = useId();
  const { kind, label } = MEDIA_TABS[activeIndex] ?? MEDIA_TABS[0];
  const { counts, href, load, tabs } = useMediaTabs(
    subjectId,
    kind,
    session,
    suspended
  );
  const tabTotals = MEDIA_TABS.map(
    ({ kind: tabKind }) => counts[tabKind] ?? tabs[tabKind]?.page?.count
  );
  const tab = tabs[kind];
  const page = tab?.page;
  const initialLoading = !page && tab?.status !== "error";
  const loading = initialLoading || tab?.status === "loading";
  const failed = tab?.status === "error";
  const count =
    page?.kind === "video" ? page.trailers.length : (page?.photos.length ?? 0);
  const next = page?.next;
  useLayoutEffect(() => {
    const panel = scrollRef.current;
    const saved = session.scroll.get(kind) ?? 0;
    if (!panel) {
      return;
    }
    panel.scrollTop = 0;
    const frame = requestAnimationFrame(() => {
      panel.scrollTop = saved;
    });
    return () => cancelAnimationFrame(frame);
  }, [kind, session]);

  useLayoutEffect(() => {
    const previousCount = manualPages.current.get(kind);
    const panel = scrollRef.current;
    if (previousCount === undefined || loading || !panel) {
      return;
    }
    manualPages.current.delete(kind);
    if (panel.ownerDocument.activeElement !== panel) {
      return;
    }
    const tiles = [
      ...panel.querySelectorAll<HTMLButtonElement>(
        ".atv-media-drawer-masonry > button"
      ),
    ];
    const target = failed
      ? panel.querySelector<HTMLButtonElement>(".atv-media-drawer-tail button")
      : (tiles[previousCount] ?? tiles.at(-1));
    target?.focus();
  }, [failed, kind, loading]);

  const tabId = (tabKind: MediaKind) => `${panelId}-${tabKind}`;
  const selectTab = (index: number) => {
    if (index !== activeIndex) {
      manualPages.current.delete(kind);
      session.scroll.set(kind, scrollRef.current?.scrollTop ?? 0);
      setActiveIndex(index);
    }
  };
  const focusTab = (index: number) => {
    selectTab(index);
    const buttons =
      tabsRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    buttons?.[index]?.focus({ preventScroll: true });
  };
  const retry = () => {
    if (href && !suspended) {
      if (page) {
        manualPages.current.set(kind, count);
      }
      scrollRef.current?.focus({ preventScroll: true });
      void load(kind, href);
    }
  };

  return (
    <>
      <header class="atv-media-drawer-header">
        <MediaDrawerHeading
          onUpload={onUpload}
          tabTotals={tabTotals}
          titleId={titleId}
        />
        <div
          aria-label="影像分类"
          class="atv-media-drawer-tabs"
          ref={tabsRef}
          role="tablist"
        >
          {MEDIA_TABS.map(({ kind: tabKind, label: tabLabel }, index) => {
            const selected = index === activeIndex;
            const tabTotal = tabTotals[index] ?? undefined;
            return (
              <button
                aria-controls={panelId}
                aria-selected={selected}
                class="atv-media-drawer-tab"
                id={tabId(tabKind)}
                key={tabKind}
                onClick={() => selectTab(index)}
                onKeyDown={(event) => {
                  const last = MEDIA_TABS.length - 1;
                  const targets: Record<string, number | undefined> = {
                    ArrowLeft: index === 0 ? last : index - 1,
                    ArrowRight: index === last ? 0 : index + 1,
                    End: last,
                    Home: 0,
                  };
                  const target = targets[event.key];
                  if (target !== undefined) {
                    event.preventDefault();
                    focusTab(target);
                  }
                }}
                role="tab"
                tabIndex={selected ? 0 : -1}
                type="button"
              >
                {tabLabel}
                {tabTotal === undefined ? null : (
                  <small>{formatter.format(tabTotal)}</small>
                )}
              </button>
            );
          })}
        </div>
      </header>
      <div
        aria-busy={initialLoading}
        aria-labelledby={tabId(kind)}
        class="atv-media-drawer-scroll"
        id={panelId}
        onScroll={(event) =>
          session.scroll.set(kind, event.currentTarget.scrollTop)
        }
        ref={scrollRef}
        role="tabpanel"
        tabIndex={0}
      >
        <MediaGrid
          initialLoading={initialLoading}
          kind={kind}
          label={label}
          onOpenPhoto={onOpenPhoto}
          onOpenTrailer={onOpenTrailer}
          page={page}
        />
        {failed && !page ? (
          <div class="atv-media-drawer-empty">
            <strong role="alert">无法获取影像</strong>
            <button
              class="atv-media-drawer-action atv-media-drawer-action-primary"
              onClick={retry}
              type="button"
            >
              重试
            </button>
          </div>
        ) : null}
        {page && !count && !next ? (
          <div class="atv-media-drawer-empty">
            <strong>暂无{label}</strong>
            <button
              class="atv-media-drawer-action"
              onClick={() => focusTab(activeIndex === 0 ? 1 : 0)}
              type="button"
            >
              浏览其他分类
            </button>
          </div>
        ) : null}
        {next ? (
          <MediaTail
            failed={failed}
            kind={kind}
            load={load}
            loading={loading}
            next={next}
            onRetry={retry}
            scrollRef={scrollRef}
            suspended={suspended}
          />
        ) : null}
      </div>
      <output class="atv-sr-only">{mediaStatus(tab)}</output>
    </>
  );
};

const MediaDrawer = ({
  onClose,
  overlayContent,
  ...props
}: MediaDrawerProps & { overlayContent?: ComponentChildren }) => {
  const titleId = useId();
  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className="atv-modal-overlay atv-media-drawer-overlay"
      id="atv-media-drawer"
      onClose={onClose}
      overlayContent={overlayContent}
      surfaceClassName="atv-media-drawer"
      surfaceInert={props.suspended}
      surfaceMotion="drawer"
    >
      <MediaDrawerContent {...props} key={props.subjectId} titleId={titleId} />
    </ModalShell>
  );
};

export { createMediaDrawerSession, MediaDrawer };
