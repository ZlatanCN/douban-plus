import {
  IconArrow,
  IconFilmPlaceholder,
} from "@/shared/components/common/icons";
import { PosterImage } from "@/shared/components/common/poster-image";
import { formatDoubanRating } from "@/shared/utils/format-douban-rating";

import { splitMovieTitle } from "./stage-title";

type MoviePosterCardProps = {
  episodesInfo?: string | null;
  href: string;
  isNew?: boolean;
  poster: string | null;
  rating: string | null;
  spotlight?: boolean;
  title: string;
};

const MoviePosterCard = ({
  episodesInfo,
  href,
  isNew,
  poster,
  rating,
  spotlight = false,
  title,
}: MoviePosterCardProps) => {
  const parts = splitMovieTitle(title);
  const score = formatDoubanRating(rating);
  return (
    <a
      href={href}
      class={
        spotlight ? "atv-movie-home-broadcast" : "atv-movie-home-wall-card"
      }
      data-sheen={spotlight ? "" : undefined}
    >
      <div
        class="atv-movie-home-poster atv-poster-frame"
        aria-label={score ? `评分 ${score}` : undefined}
      >
        {poster ? (
          <PosterImage alt={title} poster={poster} />
        ) : (
          <div aria-hidden="true" class="atv-movie-home-sleeve">
            <IconFilmPlaceholder />
            <span>{parts.title}</span>
          </div>
        )}
        {score ? (
          <span class="atv-poster-rating-badge" aria-hidden="true">
            {score}
          </span>
        ) : null}
        {isNew ? <span class="atv-movie-home-new-badge">新</span> : null}
        {!spotlight && episodesInfo ? (
          <span class="atv-movie-home-episodes-badge">{episodesInfo}</span>
        ) : null}
      </div>
      <div
        class={
          spotlight ? "atv-movie-home-broadcast-meta" : "atv-poster-title-card"
        }
      >
        <h3
          class={
            spotlight
              ? "atv-movie-home-broadcast-title"
              : "atv-poster-title atv-poster-title-interactive"
          }
        >
          {parts.title}
        </h3>
        {parts.originalTitle ? (
          <span
            class={
              spotlight
                ? "atv-movie-home-original"
                : "atv-poster-title atv-poster-title-original atv-poster-title-interactive"
            }
            dir="auto"
          >
            {parts.originalTitle}
          </span>
        ) : null}
        {spotlight && episodesInfo ? <span>{episodesInfo}</span> : null}
      </div>
      {spotlight ? <IconArrow class="atv-movie-home-broadcast-arrow" /> : null}
    </a>
  );
};
export { MoviePosterCard };
