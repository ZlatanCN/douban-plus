import { IconFilmPlaceholder } from "@/shared/components/common/icons";
import { PosterImage } from "@/shared/components/common/poster-image";
import { formatDoubanRating } from "@/shared/utils/format-douban-rating";

import { BroadcastCard } from "./broadcast-card";
import { splitMovieTitle } from "./stage-title";

type MoviePosterCardProps = {
  episodesInfo?: string | null;
  href: string;
  isNew?: boolean;
  poster: string | null;
  rating: string | null;
  switchingTag?: boolean;
  rank?: number | undefined;
  title: string;
};

const MoviePosterCard = ({
  episodesInfo,
  href,
  isNew,
  poster,
  rating,
  rank,
  switchingTag = false,
  title,
}: MoviePosterCardProps) => {
  const parts = splitMovieTitle(title);
  const score = formatDoubanRating(rating);
  const artwork = (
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
      {rank === undefined && episodesInfo ? (
        <span class="atv-movie-home-episodes-badge">{episodesInfo}</span>
      ) : null}
    </div>
  );
  if (rank !== undefined) {
    return (
      <BroadcastCard
        href={href}
        poster={poster}
        switchingTag={switchingTag}
        rank={rank}
        parts={parts}
        episodesInfo={episodesInfo}
        isNew={isNew}
      >
        {artwork}
      </BroadcastCard>
    );
  }
  return (
    <a href={href} class="atv-movie-home-wall-card">
      {artwork}
      <div class="atv-poster-title-card">
        <h3 class="atv-poster-title atv-poster-title-interactive">
          {parts.title}
        </h3>
        {parts.originalTitle ? (
          <span
            class="atv-poster-title atv-poster-title-original atv-poster-title-interactive"
            dir="auto"
          >
            {parts.originalTitle}
          </span>
        ) : null}
      </div>
    </a>
  );
};
export { MoviePosterCard };
