import { describe, expect, it } from "vitest";

import type { PersonageWorkRail } from "@/modules/personage/domain";
import { PersonageTimeline } from "@/modules/personage/presentation/timeline";

import { renderIntoRoot } from "../../helpers/render";

describe(PersonageTimeline, () => {
  it("places upcoming and recent works in the same year on the timeline", () => {
    const root = renderIntoRoot(
      <PersonageTimeline
        id="atv-personage-timeline"
        rail={{
          allWorksHref: null,
          works: [
            {
              href: "https://movie.douban.com/subject/1/",
              poster: "https://img.example.com/poster.jpg",
              rating: null,
              title: "近期作品",
              year: "2026",
            },
          ],
        }}
        title="近作"
        upcoming={[
          {
            href: "https://movie.douban.com/subject/2/",
            title: "同年待上映",
            year: "2026",
          },
          {
            href: "https://movie.douban.com/subject/3/",
            title: "未来作品",
            year: "2028",
          },
          {
            href: "https://movie.douban.com/subject/4/",
            title: "年份未定",
            year: null,
          },
        ]}
      />
    );

    const groups = [...root.querySelectorAll(".atv-timeline-year-group")];
    expect(
      groups.map((group) => group.querySelector("h3")?.textContent)
    ).toStrictEqual(["2028", "2026", "其他"]);
    expect(
      groups.map((group) => group.querySelector("ul a")?.textContent)
    ).toStrictEqual(["未来作品", "同年待上映", "年份未定"]);
    expect(
      groups[1]?.querySelector(".atv-timeline-card-title")?.textContent
    ).toBe("近期作品");
    expect(
      [...root.querySelectorAll(".atv-timeline-upcoming li")].map(
        (item) =>
          item.querySelector(".atv-timeline-upcoming-label")?.textContent
      )
    ).toStrictEqual(["待上映", "待上映", "待上映"]);
  });

  it("formats poster scores to one decimal place", () => {
    const rail: PersonageWorkRail = {
      allWorksHref: null,
      works: [
        {
          href: "https://movie.douban.com/subject/1/",
          poster: "https://img.example.com/poster.jpg",
          rating: "7",
          title: "电影",
          year: "2024",
        },
      ],
    };
    const root = renderIntoRoot(
      <PersonageTimeline
        id="atv-personage-timeline"
        rail={rail}
        title="作品"
        upcoming={[]}
      />
    );

    expect(root.querySelector(".atv-poster-rating-badge")?.textContent).toBe(
      "7.0"
    );
  });
});
