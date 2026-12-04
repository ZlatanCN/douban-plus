import type { Celebrity } from "@/modules/subject/domain";
import { Section } from "@/shared/components/layout/section";
import { handleNativeNavigationLink } from "@/shared/runtime/native-navigation";

import { getSubjectSectionCopy } from "../navigation/section-copy";

type CastSectionProps = {
  celebrities: Celebrity[];
  onOpen: (href: string, trigger: HTMLAnchorElement) => void;
  subjectId: string;
};

const CastSection = ({ celebrities, onOpen, subjectId }: CastSectionProps) =>
  celebrities.length ? (
    <Section
      actions={
        subjectId ? (
          <a
            aria-haspopup="dialog"
            class="atv-section-more"
            href={`https://movie.douban.com/subject/${subjectId}/celebrities`}
            onClick={(event) => {
              const trigger = event.currentTarget;
              handleNativeNavigationLink(event, false, () =>
                onOpen(trigger.href, trigger)
              );
            }}
            rel="noopener"
            target="_blank"
          >
            查看全部 →
          </a>
        ) : null
      }
      id="atv-cast"
      title={getSubjectSectionCopy("cast")}
    >
      <div class="atv-carousel atv-cast-carousel">
        {celebrities.map((person) => {
          const content = (
            <>
              <div
                class="atv-cast-avatar"
                style={
                  person.avatar
                    ? { backgroundImage: `url("${person.avatar}")` }
                    : undefined
                }
              />
              <div class="atv-cast-name">{person.name}</div>
              {person.role ? (
                <div class="atv-cast-role">{person.role}</div>
              ) : null}
            </>
          );

          return person.link ? (
            <a
              class="atv-cast-card"
              href={person.link}
              key={person.link}
              rel="noopener"
              target="_blank"
            >
              {content}
            </a>
          ) : (
            <div class="atv-cast-card" key={person.name}>
              {content}
            </div>
          );
        })}
      </div>
    </Section>
  ) : null;

export { CastSection };
