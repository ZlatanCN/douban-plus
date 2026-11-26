import { useState } from "preact/hooks";

import type { MovieHomeData } from "@/modules/movie-home/domain";
import { createMovieHomePaging } from "@/modules/movie-home/paging";
import { Section } from "@/shared/components/layout/section";

import { MovieGrid } from "./movie-grid";
import { MovieHomePagination } from "./movie-home-pagination";

type HotMoviesProps = {
  data: MovieHomeData["hotMovies"];
  initialPage: number;
  onPageChange: (page: number) => void;
};

const HotMovies = ({ data, initialPage, onPageChange }: HotMoviesProps) => {
  const paging = createMovieHomePaging(data.movies.length);
  const [page, setPage] = useState(paging.clampPage(initialPage));
  const visibleMovies = paging.moviesOnPage(data.movies, page);

  const changePage = (nextPage: number): void => {
    const visiblePage = paging.clampPage(nextPage);
    if (visiblePage === page || nextPage < 1 || nextPage > paging.pageCount) {
      return;
    }
    setPage(visiblePage);
    onPageChange(visiblePage);
  };

  return (
    <Section
      actions={
        <nav aria-label="热映作品入口" class="atv-movie-home-hot-links">
          <a class="atv-section-more" href={data.nowPlaying.href}>
            全部正在热映 →
          </a>
          <a class="atv-section-more" href={data.upcoming.href}>
            即将上映 →
          </a>
        </nav>
      }
      id="atv-movie-home-now-playing"
      title="正在热映"
    >
      <MovieGrid movies={visibleMovies} />
      <MovieHomePagination
        className="atv-movie-home-hot-pagination"
        label="热映分页"
        onPageChange={changePage}
        page={page}
        pageCount={paging.pageCount}
      />
    </Section>
  );
};

export { HotMovies };
