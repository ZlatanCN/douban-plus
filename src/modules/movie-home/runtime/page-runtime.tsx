import { useMemo } from "preact/hooks";

import type { MovieHomeData } from "@/modules/movie-home/domain";
import { MovieHomePage } from "@/modules/movie-home/presentation/page";
import { useStickyNavigation } from "@/shared/hooks/use-sticky-navigation";
import type { StickyNavigationSection } from "@/shared/hooks/use-sticky-navigation";

type MovieHomePageRuntimeProps = {
  data: MovieHomeData;
  doc: Document;
  initialPage: number;
  onHotMoviePageChange: (page: number) => void;
};

const MovieHomePageRuntime = ({
  data,
  doc,
  initialPage,
  onHotMoviePageChange,
}: MovieHomePageRuntimeProps) => {
  const sections = useMemo<StickyNavigationSection[]>(() => {
    const visibleSections: StickyNavigationSection[] = [
      { id: "atv-movie-home-now-playing", label: "热映" },
    ];
    if (data.recentHot.movies) {
      visibleSections.push({
        id: "atv-movie-home-recent-hot-movie",
        label: "热门电影",
      });
    }
    if (data.recentHot.tv) {
      visibleSections.push({
        id: "atv-movie-home-recent-hot-tv",
        label: "热门剧集",
      });
    }
    if (data.ranking?.items.length) {
      visibleSections.push({
        id: "atv-movie-home-ranking",
        label: "口碑榜",
      });
    }
    if (data.lists?.items.length) {
      visibleSections.push({ id: "atv-movie-home-lists", label: "片单" });
    }
    if (data.recommendations?.items.length) {
      visibleSections.push({
        id: "atv-movie-home-recommendations",
        label: "推荐",
      });
    }
    if (data.reviews?.items.length) {
      visibleSections.push({ id: "atv-movie-home-reviews", label: "影评" });
    }
    return visibleSections;
  }, [
    data.lists,
    data.ranking,
    data.recentHot,
    data.recommendations,
    data.reviews,
  ]);
  const navigation = useStickyNavigation(doc, sections);
  const focusSearch = (): void => {
    doc.querySelector<HTMLInputElement>("#atv-movie-home-query")?.focus();
  };

  return (
    <MovieHomePage
      data={data}
      initialPage={initialPage}
      navigation={navigation}
      onFocusSearch={focusSearch}
      onHotMoviePageChange={onHotMoviePageChange}
    />
  );
};

export { MovieHomePageRuntime };
