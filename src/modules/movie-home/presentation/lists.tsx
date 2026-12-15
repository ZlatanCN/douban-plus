import type { MovieHomeData } from "@/modules/movie-home/domain";
import { IconArrow } from "@/shared/components/common/icons";

import { useSheen } from "./motion";

const listSpan = (count: number, index: number) => {
  if (count === 1) {
    return 12;
  }
  if (count === 2) {
    return 6;
  }
  if (count % 3 === 0) {
    return 4;
  }
  if (index === 0) {
    return 7;
  }
  if (index === 1) {
    return 5;
  }
  if (count % 3 === 1 && index < 4) {
    return index === 2 ? 5 : 7;
  }
  return 4;
};
const Lists = ({ lists }: { lists: NonNullable<MovieHomeData["lists"]> }) => {
  const ref = useSheen();
  const count = lists.items.length;
  if (!count) {
    return null;
  }
  return (
    <section
      id="atv-movie-home-lists"
      class="atv-movie-home-section"
      aria-labelledby="atv-movie-home-lists-heading"
      tabIndex={-1}
    >
      <div class="atv-movie-home-section-heading">
        <h2 id="atv-movie-home-lists-heading">热门片单</h2>
      </div>
      <div ref={ref}>
        <ul class="atv-movie-home-lists">
          {lists.items.map((item, index) => {
            const match = /^(?<total>\d+)\s*推荐$/u.exec(item.recommendations);
            return (
              <li key={item.href} style={{ "--span": listSpan(count, index) }}>
                <a
                  class="atv-movie-home-list-slab"
                  data-sheen=""
                  href={item.href}
                >
                  <span class="atv-movie-home-list-slab-title">
                    {item.title}
                  </span>
                  <span class="atv-movie-home-list-slab-foot">
                    <span class="atv-movie-home-list-slab-stat">
                      {match ? (
                        <>
                          <strong>{match.groups?.total}</strong>推荐
                        </>
                      ) : (
                        item.recommendations
                      )}
                    </span>
                    <IconArrow class="atv-movie-home-list-slab-arrow" />
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
};
export { Lists };
