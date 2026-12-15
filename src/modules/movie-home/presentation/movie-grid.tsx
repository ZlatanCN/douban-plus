import type { MovieHomeRecentHotItem } from "@/modules/movie-home/domain";

import { MoviePosterCard } from "./movie-poster-card";

type Props = {
  items: MovieHomeRecentHotItem[];
  spotlight?: boolean;
  direction?: "next" | "prev" | undefined;
  skeletonCount: number;
};
const MovieGrid = ({
  items,
  spotlight = false,
  direction,
  skeletonCount,
}: Props) => (
  <div
    class={`atv-movie-home-wave ${spotlight ? "atv-movie-home-broadcast-row" : "atv-movie-home-wall"}`}
    data-direction={direction}
  >
    {skeletonCount
      ? Array.from({ length: skeletonCount }, (_, index) => (
          <div class="atv-skeleton-block" aria-hidden="true" key={index} />
        ))
      : items.map((item) => (
          <MoviePosterCard key={item.href} {...item} spotlight={spotlight} />
        ))}
  </div>
);
export { MovieGrid };
