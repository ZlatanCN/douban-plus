import type { MovieHomeMovie } from "@/modules/movie-home/domain";

import { MoviePosterCard } from "./movie-poster-card";

type MovieGridProps = {
  movies: MovieHomeMovie[];
};

const MovieGrid = ({ movies }: MovieGridProps) => (
  <div class="atv-movie-home-grid">
    {movies.map((movie) => (
      <MoviePosterCard
        href={movie.subjectHref}
        key={movie.subjectHref}
        poster={movie.poster}
        rating={movie.rating}
        ticketHref={movie.ticketHref}
        title={movie.title}
      />
    ))}
  </div>
);

export { MovieGrid };
