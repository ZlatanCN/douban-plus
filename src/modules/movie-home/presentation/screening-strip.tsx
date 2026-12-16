import type { TargetedKeyboardEvent } from "preact";
import { useRef, useLayoutEffect } from "preact/hooks";

import type { MovieHomeMovie } from "@/modules/movie-home/domain";
import {
  IconFilmPlaceholder,
  IconTicket,
} from "@/shared/components/common/icons";
import { PosterImage } from "@/shared/components/common/poster-image";
import { formatDoubanRating } from "@/shared/utils/format-douban-rating";

import { useIndicator, useSheen } from "./motion";
import { splitMovieTitle } from "./stage-title";

type StripProps = {
  movies: MovieHomeMovie[];
  activeIndex: number;
  direction: "next" | "prev";
  onActivate: (index: number) => void;
};

const moveFocus = (event: TargetedKeyboardEvent<HTMLAnchorElement>) => {
  if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) {
    return;
  }
  const card = event.currentTarget.closest("article");
  if (!card || !["ArrowLeft", "ArrowRight"].includes(event.key)) {
    return;
  }
  const target =
    event.key === "ArrowLeft"
      ? card.previousElementSibling
      : card.nextElementSibling;
  const link = target?.querySelector("a");
  if (link) {
    event.preventDefault();
    link.focus();
  }
};

const ScreeningCard = ({ movie }: { movie: MovieHomeMovie }) => {
  const { title, originalTitle } = splitMovieTitle(movie.title);
  const rating = formatDoubanRating(movie.rating);
  return (
    <>
      <div
        data-sheen=""
        class="atv-movie-home-screening-frame atv-poster-frame"
      >
        <a
          onKeyDown={moveFocus}
          class="atv-movie-home-poster"
          href={movie.subjectHref}
          aria-label={`查看《${movie.title}》详情${rating ? `，评分 ${rating}` : ""}`}
        >
          {movie.poster ? (
            <PosterImage poster={movie.poster} alt={movie.title} />
          ) : (
            <div class="atv-movie-home-poster-fallback" aria-hidden="true">
              <IconFilmPlaceholder />
              <span>{title}</span>
            </div>
          )}
        </a>
        {rating && (
          <span aria-hidden="true" class="atv-poster-rating-badge">
            {rating}
          </span>
        )}
        {movie.ticketHref && (
          <a
            onKeyDown={moveFocus}
            class="atv-movie-home-ticket"
            href={movie.ticketHref}
            title="选座购票"
            aria-label={`选座购票：《${movie.title}》`}
          >
            <IconTicket />
          </a>
        )}
      </div>
      <h3 class="atv-movie-home-movie-title">
        <a
          onKeyDown={moveFocus}
          class="atv-poster-title-card"
          href={movie.subjectHref}
        >
          <span class="atv-poster-title atv-poster-title-interactive">
            {title}
          </span>
          {originalTitle && (
            <>
              {" "}
              <span
                class="atv-poster-title atv-poster-title-original atv-poster-title-interactive"
                dir="auto"
              >
                {originalTitle}
              </span>
            </>
          )}
        </a>
      </h3>
    </>
  );
};

const ScreeningStrip = ({
  movies,
  activeIndex,
  onActivate,
  direction,
}: StripProps) => {
  const ref = useIndicator(activeIndex);
  const sheen = useSheen();
  const timer = useRef<number>(0);
  const cancel = () => window.clearTimeout(timer.current);
  useLayoutEffect(() => () => window.clearTimeout(timer.current), []);
  const settle = () => {
    const strip = ref.current;
    if (!strip || window.innerWidth > 720) {
      return;
    }
    cancel();
    // oxlint-disable-next-line react/immutability -- Shared timeout is cancelled on focus, pointer exit and unmount.
    timer.current = window.setTimeout(() => {
      const cards = [...strip.querySelectorAll("article")];
      const [first] = cards;
      if (!first) {
        return;
      }
      const distance = (card: HTMLElement) =>
        Math.abs(card.offsetLeft - first.offsetLeft - strip.scrollLeft);
      let closest = first;
      for (const card of cards) {
        if (distance(card) < distance(closest)) {
          closest = card;
        }
      }
      onActivate(cards.indexOf(closest));
    }, 90);
  };
  return (
    <div ref={sheen}>
      <div
        ref={ref}
        onScroll={settle}
        class="atv-movie-home-grid atv-movie-home-screening atv-movie-home-wave"
        data-direction={direction}
      >
        {movies.map((movie, index) => (
          <article
            class="atv-movie-home-movie"
            key={movie.subjectHref}
            data-active={index === activeIndex ? "true" : "false"}
            onPointerEnter={(event) => {
              if (event.pointerType === "mouse") {
                cancel();
                timer.current = window.setTimeout(() => onActivate(index), 50);
              }
            }}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") {
                cancel();
              }
            }}
            onFocusIn={() => {
              cancel();
              onActivate(index);
            }}
          >
            <ScreeningCard movie={movie} />
          </article>
        ))}
      </div>
    </div>
  );
};
export { ScreeningStrip };
