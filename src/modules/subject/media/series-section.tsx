import type { ResolvedSeriesItem } from "@/modules/subject/runtime/types";
import { PosterImage } from "@/shared/components/common/poster-image";
import { Section } from "@/shared/components/layout/section";
import { formatDoubanRating } from "@/shared/utils/format-douban-rating";

import { getSubjectSectionCopy } from "../navigation/section-copy";

type SeriesSectionProps = {
  items: ResolvedSeriesItem[];
  moreLink?: { href: string; text: string };
};

const SeriesSection = ({ items, moreLink }: SeriesSectionProps) =>
  items.length ? (
    <Section
      id="atv-series"
      {...(moreLink ? { moreLink } : {})}
      title={getSubjectSectionCopy("series")}
    >
      <div class="atv-carousel atv-series-carousel">
        {items.map((item) => {
          const rating = formatDoubanRating(item.rating);
          const className = `atv-series-card${item.isCurrent ? " is-active" : ""}${item.link ? " atv-poster-title-card" : ""}`;
          const titleClassName = `atv-poster-title${item.link ? " atv-poster-title-interactive" : ""}`;
          const key = item.link || item.title;
          const content = (
            <>
              <div class="atv-series-poster atv-poster-frame">
                <PosterImage alt={item.title} poster={item.poster} />
                {rating ? (
                  <span class="atv-poster-rating-badge">{rating}</span>
                ) : null}
              </div>
              <div class="atv-series-info">
                <span class={titleClassName}>{item.title}</span>
              </div>
            </>
          );

          return item.link ? (
            <a
              class={className}
              href={item.link}
              key={key}
              rel="noopener"
              target="_blank"
            >
              {content}
            </a>
          ) : (
            <div class={className} key={key}>
              {content}
            </div>
          );
        })}
      </div>
    </Section>
  ) : null;

export { SeriesSection };
