import { useEffect, useState } from "preact/hooks";

import { fetchRecentHotItems } from "@/modules/movie-home/api/recent-hot";
import type {
  MovieHomeRecentHotSection as RecentHotSectionData,
  MovieHomeRecentHotTag,
} from "@/modules/movie-home/domain";
import { Section } from "@/shared/components/layout/section";

import { MovieHomePagination } from "./movie-home-pagination";
import { MoviePosterCard } from "./movie-poster-card";

const RECENT_HOT_PAGE_SIZE = 10;
const recentHotSkeletonCards = Array.from(
  { length: RECENT_HOT_PAGE_SIZE },
  (_, index) => index
);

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
  const [loading, setLoading] = useState(section.items.length < 50);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!requestTag) {
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    fetchRecentHotItems(section.kind, requestTag, controller.signal)
      .then((nextItems) => {
        if (controller.signal.aborted) {
          return nextItems;
        }
        setActiveTag(requestTag);
        setItems(nextItems);
        setPage(1);
        setLoading(false);
        return nextItems;
      })
      .catch(() => {
        if (controller.signal.aborted) {
          return;
        }
        setFailed(true);
        setLoading(false);
        setRequestTag(null);
      });

    return () => controller.abort();
  }, [requestTag, section.kind]);

  const pageCount = Math.max(1, Math.ceil(items.length / RECENT_HOT_PAGE_SIZE));
  const visibleItems = items.slice(
    (page - 1) * RECENT_HOT_PAGE_SIZE,
    page * RECENT_HOT_PAGE_SIZE
  );
  const emptyMessage = failed ? "这个分类暂时无法加载" : "这个分类暂时没有内容";
  const selectTag = (tag: MovieHomeRecentHotTag): void => {
    if (
      tag.category === activeTag.category &&
      tag.type === activeTag.type &&
      !failed
    ) {
      setRequestTag(null);
      setLoading(false);
      setFailed(false);
      return;
    }
    setRequestTag(tag);
  };

  const controls = (
    <div class="atv-movie-home-recent-hot-controls">
      <fieldset
        aria-label={`${section.title}分类`}
        class="atv-movie-home-recent-hot-tabs"
      >
        {section.tags.map((tag) => (
          <button
            aria-pressed={
              tag.category === activeTag.category && tag.type === activeTag.type
            }
            class="atv-movie-home-recent-hot-tab"
            key={`${tag.category}:${tag.type}`}
            onClick={() => selectTag(tag)}
            type="button"
          >
            {tag.label}
          </button>
        ))}
      </fieldset>
    </div>
  );

  return (
    <Section
      id={`atv-movie-home-recent-hot-${section.kind}`}
      moreLink={{
        href: exploreHref(section, activeTag),
        text: "更多 →",
      }}
      title={section.title}
    >
      {controls}
      <div
        aria-busy={loading}
        class={`atv-movie-home-recent-hot-panel atv-progress-rail${loading ? " is-loading" : ""}`}
      >
        {loading ? (
          <span aria-live="polite" class="atv-sr-only">
            正在更新分类
          </span>
        ) : null}
        {failed ? (
          <div aria-live="polite" class="atv-movie-home-recent-hot-status">
            <span>分类暂时无法加载</span>
            <button onClick={() => selectTag(activeTag)} type="button">
              重试
            </button>
          </div>
        ) : null}
        {items.length > 0 ? (
          <div class="atv-movie-home-recent-hot-grid">
            {visibleItems.map((item) => (
              <MoviePosterCard
                episodesInfo={item.episodesInfo}
                href={item.href}
                isNew={item.isNew}
                key={item.href}
                poster={item.poster}
                rating={item.rating}
                title={item.title}
              />
            ))}
          </div>
        ) : null}
        {items.length === 0 && loading ? (
          <div aria-hidden="true" class="atv-movie-home-recent-hot-skeleton">
            {recentHotSkeletonCards.map((index) => (
              <div class="atv-movie-home-recent-hot-skeleton-card" key={index}>
                <div class="atv-movie-home-recent-hot-skeleton-poster atv-skeleton-block" />
                <div class="atv-movie-home-recent-hot-skeleton-title atv-skeleton-block" />
              </div>
            ))}
          </div>
        ) : null}
        {items.length === 0 && !loading ? (
          <p class="atv-movie-home-recent-hot-empty">{emptyMessage}</p>
        ) : null}
        {pageCount > 1 ? (
          <MovieHomePagination
            className="atv-movie-home-recent-hot-pagination"
            label={`${section.title}分页`}
            onPageChange={setPage}
            page={page}
            pageCount={pageCount}
          />
        ) : null}
      </div>
    </Section>
  );
};

export { RecentHotSection };
