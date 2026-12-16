import { PosterImage } from "@/shared/components/common/poster-image";
import { Section } from "@/shared/components/layout/section";
import { formatDoubanRating } from "@/shared/utils/format-douban-rating";

import type {
  PersonageUpcomingWork,
  PersonageWork,
  PersonageWorkRail,
} from "../domain";

type PersonageTimelineProps = {
  id: string;
  rail: PersonageWorkRail | null;
  title: string;
  upcoming: PersonageUpcomingWork[];
};

type TimelineYear = {
  year: string;
  released: PersonageWork[];
  upcoming: PersonageUpcomingWork[];
};

const groupByYear = (
  released: PersonageWork[],
  upcoming: PersonageUpcomingWork[]
): TimelineYear[] => {
  const groups = new Map<string, TimelineYear>();
  const getGroup = (year: string) => {
    let group = groups.get(year);
    if (!group) {
      group = { year, released: [], upcoming: [] };
      groups.set(year, group);
    }
    return group;
  };
  for (const work of released) {
    getGroup(work.year ?? "其他").released.push(work);
  }
  for (const work of upcoming) {
    getGroup(work.year ?? "其他").upcoming.push(work);
  }
  return [...groups.values()].toSorted(
    (a, b) => (Number(b.year) || 0) - (Number(a.year) || 0)
  );
};

const WorkCard = ({ index, work }: { index: number; work: PersonageWork }) => {
  const rating = formatDoubanRating(work.rating);

  return (
    <a
      class="atv-timeline-card atv-poster-title-card"
      href={work.href}
      rel="noopener"
      style={{ "--stagger-index": String(index) } as Record<string, string>}
      target="_blank"
    >
      <div class="atv-timeline-card-poster atv-poster-frame">
        <PosterImage alt={work.title} poster={work.poster} />
        {rating ? <span class="atv-poster-rating-badge">{rating}</span> : null}
      </div>
      <span class="atv-timeline-card-title atv-poster-title atv-poster-title-interactive">
        {work.title}
      </span>
    </a>
  );
};

const UpcomingWorks = ({ works }: { works: PersonageUpcomingWork[] }) => (
  <ul aria-label="待上映作品" class="atv-timeline-upcoming">
    {works.map(({ href, title }) => (
      <li key={href}>
        <a
          class="atv-poster-title-card"
          href={href}
          rel="noreferrer"
          target="_blank"
        >
          <span class="atv-poster-title-interactive">{title}</span>
        </a>
        <span class="atv-timeline-upcoming-label">待上映</span>
      </li>
    ))}
  </ul>
);

const PersonageTimeline = ({
  id,
  rail,
  title,
  upcoming,
}: PersonageTimelineProps) => {
  const groups = groupByYear(rail?.works ?? [], upcoming);
  const firstReleased = groups.findIndex(({ released }) => released.length);

  return (
    <Section
      id={id}
      {...(rail?.allWorksHref
        ? {
            moreLink: {
              href: rail.allWorksHref,
              text: "查看全部 →",
            },
          }
        : {})}
      title={title}
    >
      <div
        class={`atv-timeline atv-timeline-rail${firstReleased === -1 ? "" : " atv-timeline-gradient"}`}
        style={{
          "--timeline-rows": groups.length,
          "--timeline-gradient-start":
            firstReleased === -1 ? undefined : firstReleased + 1,
        }}
      >
        {groups.map(({ year, released, upcoming: scheduled }) => (
          <div
            class={`atv-timeline-year-group atv-timeline-node${released.length ? "" : " is-upcoming is-hollow"}`}
            key={year}
          >
            <h3 class="atv-timeline-year-num">{year}</h3>
            {scheduled.length ? <UpcomingWorks works={scheduled} /> : null}
            {released.length ? (
              <div class="atv-timeline-row">
                {released.map((work, workIndex) => (
                  <WorkCard index={workIndex} key={work.href} work={work} />
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </Section>
  );
};

export { PersonageTimeline };
