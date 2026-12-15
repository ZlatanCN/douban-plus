import { useEffect, useState } from "preact/hooks";

import { fetchRecentHotItems } from "@/modules/movie-home/api/recent-hot";
import type {
  MovieHomeRecentHotSection as RecentHotSectionData,
  MovieHomeRecentHotTag,
} from "@/modules/movie-home/domain";
import { IconReset } from "@/shared/components/common/icons";
import { SectionMore } from "@/shared/components/layout/section";

import { useIndicator, useSheen } from "./motion";
import { MovieGrid } from "./movie-grid";
import { MovieHomePagination } from "./movie-home-pagination";

const RECENT_HOT_PAGE_SIZE = 10;

const exploreHref = (
  section: RecentHotSectionData,
  tag: MovieHomeRecentHotTag
): string => {
  if (tag.label === section.initialTag) {
    return section.more.href;
  }

  const path = section.kind === "movie" ? "/explore" : "/tv";
  const url = new URL(path, "https://movie.douban.com");
  url.searchParams.set("support_type", section.kind);
  url.searchParams.set("is_all", "false");
  url.searchParams.set("category", tag.category);
  url.searchParams.set("type", tag.type);
  return url.href;
};

type RecentHotSectionProps = {
  section: RecentHotSectionData;
};

const RecentHotSection = ({ section }: RecentHotSectionProps) => {
  const [firstTag] = section.tags;
  const initialTag =
    section.tags.find((tag) => tag.label === section.initialTag) ?? firstTag;
  const [activeTag, setActiveTag] = useState(initialTag);
  const [items, setItems] = useState(section.items);
  const [page, setPage] = useState(1);
  const [requestTag, setRequestTag] = useState<MovieHomeRecentHotTag | null>(
    section.items.length < 50 ? initialTag : null
  );
  const loading = requestTag !== null;
  const [failed, setFailed] = useState<MovieHomeRecentHotTag | null>(null);
  const [direction, setDirection] = useState<"next" | "prev">();
  const selected = requestTag ?? activeTag;
  const indicator = useIndicator(section.tags.indexOf(selected));
  const sheen = useSheen();

  useEffect(() => {
    if (!requestTag) {
      return;
    }

    const controller = new AbortController();
    setFailed(null);
    fetchRecentHotItems(section.kind, requestTag, controller.signal)
      .then((nextItems) => {
        if (controller.signal.aborted) {
          return nextItems;
        }
        setDirection(undefined);
        setRequestTag(null);
        setActiveTag(requestTag);
        setItems(nextItems);
        setPage(1);
        return nextItems;
      })
      .catch(() => {
        if (controller.signal.aborted) {
          return;
        }
        setFailed(requestTag);
        setRequestTag(null);
      });

    return () => controller.abort();
  }, [requestTag, section.kind]);

  const pageCount = Math.max(1, Math.ceil(items.length / RECENT_HOT_PAGE_SIZE));
  const visibleItems = items.slice(
    (page - 1) * RECENT_HOT_PAGE_SIZE,
    page * RECENT_HOT_PAGE_SIZE
  );

  const movie = section.kind === "movie";
  const id = `atv-movie-home-recent-hot-${section.kind}`;
  const title = <h2 id={`${id}-heading`}>{section.title}</h2>;
  const tabs = (
    <fieldset
      class="atv-movie-home-categories"
      aria-label={`${section.title}分类`}
    >
      <div ref={indicator} class="atv-movie-home-track">
        {section.tags.map((tag) => (
          <button
            key={tag.label}
            type="button"
            aria-pressed={tag === selected}
            data-active={String(tag === selected)}
            onClick={() => {
              if (tag === requestTag) {
                return;
              }
              setFailed(null);
              const request =
                tag === activeTag && items.length > 0 ? null : tag;
              setRequestTag(request);
            }}
          >
            {tag.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
  const actions = (
    <div class="atv-movie-home-recent-actions">
      {pageCount > 1 ? (
        <MovieHomePagination
          label={`${section.title}分页`}
          page={page}
          pageCount={pageCount}
          onPageChange={(next) => {
            setDirection(next > page ? "next" : "prev");
            setPage(next);
          }}
        />
      ) : null}
      <SectionMore
        href={exploreHref(section, activeTag)}
        text={movie ? "更多电影 →" : "更多剧集 →"}
      />
    </div>
  );
  const skeleton = loading && !items.length;
  return (
    <section
      class="atv-movie-home-section"
      id={id}
      aria-labelledby={`${id}-heading`}
      data-kind={section.kind}
    >
      {movie ? (
        <aside class="atv-movie-home-festival">
          {title}
          {tabs}
          {actions}
        </aside>
      ) : (
        <>
          <div class="atv-movie-home-section-heading">
            {title}
            {actions}
          </div>
          {tabs}
        </>
      )}
      <div
        ref={sheen}
        aria-busy={loading}
        class={`atv-movie-home-recent-panel atv-progress-rail${loading ? " is-loading" : ""}`}
      >
        {loading ? (
          <span class="atv-sr-only" aria-live="polite">
            正在更新分类
          </span>
        ) : null}
        {failed ? (
          <div role="alert" class="atv-movie-home-recent-status">
            分类暂时无法加载
            <button
              type="button"
              aria-label="重试"
              onClick={() => {
                setRequestTag(failed);
                setFailed(null);
              }}
            >
              <IconReset />
            </button>
          </div>
        ) : null}
        {items.length || loading ? (
          <RecentDeck
            key={`${activeTag.label}:${page}`}
            switchingTag={loading && requestTag !== activeTag}
            rankOffset={(page - 1) * RECENT_HOT_PAGE_SIZE}
            movie={movie}
            visibleItems={visibleItems}
            skeleton={skeleton}
            direction={direction}
          />
        ) : null}
        {!items.length && !loading && !failed ? (
          <p>这个分类暂时没有内容</p>
        ) : null}
      </div>
    </section>
  );
};
const RecentDeck = ({
  switchingTag,
  rankOffset,
  movie,
  visibleItems,
  skeleton,
  direction,
}: {
  switchingTag: boolean;
  rankOffset: number;
  movie: boolean;
  visibleItems: RecentHotSectionData["items"];
  skeleton: boolean;
  direction: "next" | "prev" | undefined;
}) => {
  const wallSize = movie ? 10 : 8;
  const gridItems = movie ? visibleItems : visibleItems.slice(2);
  return (
    <div>
      {movie ? null : (
        <MovieGrid
          items={visibleItems.slice(0, 2)}
          switchingTag={switchingTag}
          rankOffset={rankOffset}
          direction={direction}
          skeletonCount={skeleton ? 2 : 0}
        />
      )}
      {gridItems.length || skeleton ? (
        <MovieGrid
          items={gridItems}
          direction={direction}
          skeletonCount={skeleton ? wallSize : 0}
        />
      ) : null}
    </div>
  );
};
export { RecentHotSection };
