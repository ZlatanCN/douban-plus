import { Section } from "@/shared/components/layout/section";

import type { PersonageAwards } from "../domain";

type PersonageAwardsSectionProps = {
  awards: PersonageAwards;
  id: string;
  title: string;
};

const AwardLink = ({
  children,
  href,
}: {
  children: string;
  href: string | null;
}) =>
  href ? (
    <a href={href} rel="noreferrer" target="_blank">
      {children}
    </a>
  ) : (
    <span>{children}</span>
  );

const PersonageAwardsSection = ({
  awards,
  id,
  title,
}: PersonageAwardsSectionProps) => (
  <Section
    id={id}
    {...(awards.allAwardsHref
      ? {
          moreLink: {
            href: awards.allAwardsHref,
            text: "查看全部 →",
          },
        }
      : {})}
    title={title}
  >
    <ul class="atv-personage-awards-list">
      {awards.awards.map((award) => (
        <li key={`${award.year}-${award.ceremony}-${award.award}`}>
          <time class="atv-personage-award-year">{award.year}</time>
          <div class="atv-personage-award-detail">
            <span class="atv-personage-award-ceremony">
              <AwardLink href={award.ceremonyHref}>{award.ceremony}</AwardLink>
            </span>
            <p class="atv-personage-award-name">{award.award}</p>
            {award.work ? (
              <p class="atv-personage-award-work">
                <AwardLink href={award.workHref}>{award.work}</AwardLink>
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  </Section>
);

export { PersonageAwardsSection };
