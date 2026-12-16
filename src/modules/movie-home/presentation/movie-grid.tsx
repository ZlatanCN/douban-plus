import type { MovieHomeRecentHotItem } from "@/modules/movie-home/domain";

import { MoviePosterCard } from "./movie-poster-card";

type Props = {
  items: MovieHomeRecentHotItem[];
  rankOffset?: number;
  switchingTag?: boolean;
  direction?: "next" | "prev" | undefined;
  skeletonCount: number;
};
const MovieGrid = ({
  items,
  rankOffset,
  switchingTag = false,
  direction,
  skeletonCount,
}: Props) => (
  <div
    class={`atv-movie-home-wave ${rankOffset === undefined ? "atv-movie-home-wall" : "atv-movie-home-broadcast-row"}`}
    data-direction={direction}
  >
    {skeletonCount
      ? Array.from({ length: skeletonCount }, (_, index) => (
          <div class="atv-skeleton-block" aria-hidden="true" key={index} />
        ))
      : items.map((item, index) => (
          <MoviePosterCard
            key={item.href}
            {...item}
            switchingTag={switchingTag}
            rank={rankOffset === undefined ? undefined : rankOffset + index + 1}
          />
        ))}
  </div>
);
export { MovieGrid };
