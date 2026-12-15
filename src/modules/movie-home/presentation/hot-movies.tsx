import { useState, useLayoutEffect } from "preact/hooks";

import type {
  MovieHomeData,
  MovieHomeMovie,
} from "@/modules/movie-home/domain";
import { createMovieHomePaging } from "@/modules/movie-home/paging";
import { IconArrow, IconTicket } from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";
import { SectionMore } from "@/shared/components/layout/section";
import { formatDoubanRating } from "@/shared/utils/format-douban-rating";

import { MovieHomePagination } from "./movie-home-pagination";
import { ScreeningStrip } from "./screening-strip";
import { splitMovieTitle } from "./stage-title";

type HotMoviesProps = {
  data: MovieHomeData["hotMovies"];
  initialPage: number;
  onPageChange: (page: number) => void;
};

const Backdrop = ({ poster }: { poster: string | null }) => {
  // Keep the outgoing layer visible until the new poster is ready. The two
  // wrapper nodes survive source changes so opacity can interpolate.
  const [buffers, setBuffers] = useState({
    urls: [poster, null],
    front: 0,
    loaded: [null, null] as (string | null)[],
  });
  useLayoutEffect(() => {
    setBuffers((current) => {
      if (!poster || poster === current.urls[current.front]) {
        return current;
      }
      const back = 1 - current.front;
      if (current.urls[back] === poster) {
        return current.loaded[back] === poster
          ? { ...current, front: back }
          : current;
      }
      return {
        ...current,
        loaded: current.loaded.map((url, i) => (i === back ? null : url)),
        urls: current.urls.map((url, i) =>
          i === current.front ? url : poster
        ),
      };
    });
  }, [poster]);
  return (
    <div aria-hidden="true" class="atv-movie-home-stage-backdrop">
      {buffers.urls.map((url, index) => (
        <div
          key={index === 0 ? "first" : "second"}
          class={`atv-movie-home-stage-bg-layer${poster && buffers.front === index ? " is-active" : ""}`}
        >
          <SafeImage
            src={url}
            loading="eager"
            alt=""
            fallback={
              <span
                class="atv-movie-home-backdrop-empty"
                data-failed={url && url === poster ? true : undefined}
              />
            }
            onLoad={() => {
              setBuffers((current) => ({
                ...current,
                front: poster === url ? index : current.front,
                loaded: current.loaded.map((value, i) =>
                  i === index ? url : value
                ),
              }));
            }}
          />
        </div>
      ))}
    </div>
  );
};

const Spotlight = ({ movie }: { movie: MovieHomeMovie }) => {
  const { title, originalTitle } = splitMovieTitle(movie.title);
  const rating = formatDoubanRating(movie.rating);
  return (
    <div class="atv-movie-home-stage-copy">
      <div aria-live="polite" aria-atomic="true">
        <div key={movie.subjectHref} class="atv-movie-home-stage-text">
          <div class="atv-movie-home-stage-title-row">
            <h1>{title}</h1>
            {rating && <span aria-label={`评分 ${rating}`}>{rating}</span>}
          </div>
          <p dir="auto">{originalTitle}</p>
        </div>
      </div>
      <div class="atv-movie-home-stage-actions">
        <a class="atv-movie-home-stage-detail" href={movie.subjectHref}>
          查看影片详情
          <IconArrow />
        </a>
        {movie.ticketHref && (
          <a
            class="atv-movie-home-stage-ticket"
            href={movie.ticketHref}
            aria-label="选座购票"
            title="选座购票"
          >
            <IconTicket />
          </a>
        )}
      </div>
    </div>
  );
};

const HotMovies = ({ data, initialPage, onPageChange }: HotMoviesProps) => {
  const paging = createMovieHomePaging(data.movies.length);
  const [page, setPage] = useState(paging.clampPage(initialPage));
  const [activeIndex, setActiveIndex] = useState(0);
  const [direction, setDirection] = useState<"next" | "prev">("next");
  const visibleMovies = paging.moviesOnPage(data.movies, page);
  const movie = visibleMovies[activeIndex] ?? visibleMovies[0];
  const changePage = (nextPage: number): void => {
    if (nextPage === page || nextPage !== paging.clampPage(nextPage)) {
      return;
    }
    setDirection(nextPage > page ? "next" : "prev");
    setActiveIndex(0);
    setPage(nextPage);
    onPageChange(nextPage);
  };
  return (
    <section
      aria-labelledby="atv-movie-home-program"
      class="atv-movie-home-stage"
      id="atv-movie-home-now-playing"
    >
      <Backdrop poster={movie?.poster ?? null} />
      <div class="atv-movie-home-section atv-movie-home-stage-body">
        <div class="atv-movie-home-stage-spotlight">
          {movie && <Spotlight movie={movie} />}
          <div class="atv-movie-home-stage-meta">
            <h2 id="atv-movie-home-program">正在热映</h2>
            <nav aria-label="热映作品入口" class="atv-movie-home-hot-links">
              <SectionMore href={data.nowPlaying.href} text="全部正在热映 →" />
              <SectionMore href={data.upcoming.href} text="即将上映 →" />
            </nav>
            <MovieHomePagination
              className="atv-movie-home-hot-pagination"
              label="热映分页"
              onPageChange={changePage}
              page={page}
              pageCount={paging.pageCount}
            />
          </div>
        </div>
        <ScreeningStrip
          key={page}
          movies={visibleMovies}
          activeIndex={activeIndex}
          onActivate={setActiveIndex}
          direction={direction}
        />
      </div>
    </section>
  );
};
export { HotMovies };
