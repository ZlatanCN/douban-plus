import type { Recommendation } from "@/modules/subject/domain";
import { PosterImage } from "@/shared/components/common/poster-image";
import { Section } from "@/shared/components/layout/section";
import { formatDoubanRating } from "@/shared/utils/format-douban-rating";

import { getSubjectSectionCopy } from "../navigation/section-copy";

type RecommendationsSectionProps = {
  recommendations: Recommendation[];
};

const RecommendationsSection = ({
  recommendations,
}: RecommendationsSectionProps) =>
  recommendations.length ? (
    <Section id="atv-recs" title={getSubjectSectionCopy("recommendations")}>
      <div class="atv-recs">
        {recommendations.map((item) => {
          const rating = formatDoubanRating(item.rating);
          const titleClassName = `atv-rec-title atv-poster-title${item.link ? " atv-poster-title-interactive" : ""}`;
          const content = (
            <>
              <div class="atv-rec-poster atv-poster-frame">
                <PosterImage alt={item.title} poster={item.poster} />
                {rating ? (
                  <span class="atv-poster-rating-badge">{rating}</span>
                ) : null}
              </div>
              <div class={titleClassName}>{item.title}</div>
            </>
          );

          return item.link ? (
            <a
              class="atv-rec-card atv-poster-title-card"
              href={item.link}
              key={item.link}
              rel="noopener"
              target="_blank"
            >
              {content}
            </a>
          ) : (
            <div class="atv-rec-card" key={item.title}>
              {content}
            </div>
          );
        })}
      </div>
    </Section>
  ) : null;

export { RecommendationsSection };
