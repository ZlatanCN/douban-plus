import { PosterImage } from "@/shared/components/common/poster-image";
import { Section } from "@/shared/components/layout/section";
import { formatDoubanRating } from "@/shared/utils/format-douban-rating";

import type { PersonageWorkRail as PersonageWorkRailData } from "../domain";

type PersonageWorkRailProps = {
  id: string;
  rail: PersonageWorkRailData | null;
  title: string;
};

const PersonageWorkRail = ({ id, rail, title }: PersonageWorkRailProps) => {
  if (!rail?.works.length) {
    return null;
  }

  return (
    <Section
      id={id}
      {...(rail.allWorksHref
        ? {
            moreLink: {
              href: rail.allWorksHref,
              text: "查看全部 →",
            },
          }
        : {})}
      title={title}
    >
      <div class="atv-carousel atv-personage-work-rail">
        {rail.works.map((work, index) => {
          const rating = formatDoubanRating(work.rating);
          return (
            <a
              class="atv-personage-work-card atv-poster-title-card"
              href={work.href}
              key={work.href}
              rel="noopener"
              target="_blank"
            >
              <div class="atv-personage-work-poster atv-poster-frame">
                <span class="atv-work-index">{index + 1}</span>
                {rating ? (
                  <span class="atv-poster-rating-badge">{rating}</span>
                ) : null}
                <PosterImage alt={work.title} poster={work.poster} />
              </div>
              <span class="atv-personage-work-title atv-poster-title atv-poster-title-interactive">
                {work.title}
              </span>
              {work.year ? (
                <span class="atv-personage-work-year">{work.year}</span>
              ) : null}
            </a>
          );
        })}
      </div>
    </Section>
  );
};

export { PersonageWorkRail };
