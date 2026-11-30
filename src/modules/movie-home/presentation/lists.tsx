import type { MovieHomeData } from "@/modules/movie-home/domain";
import { IconArrow } from "@/shared/components/common/icons";
import { Section } from "@/shared/components/layout/section";

type ListsProps = {
  lists: NonNullable<MovieHomeData["lists"]>;
};

const Lists = ({ lists }: ListsProps) => {
  if (lists.items.length === 0) {
    return null;
  }

  return (
    <Section id="atv-movie-home-lists" title="热门片单">
      <ul class="atv-movie-home-lists">
        {lists.items.map((item) => (
          <li key={item.href}>
            <a class="atv-movie-home-list-entry" href={item.href}>
              <span class="atv-movie-home-list-title">{item.title}</span>
              <span class="atv-movie-home-list-recommendations">
                {item.recommendations}
              </span>
              <IconArrow class="atv-movie-home-list-arrow" />
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
};

export { Lists };
