import { describe, expect, it } from "vitest";

import type { PersonageWorkRail } from "@/modules/personage/domain";
import { PersonageTimeline } from "@/modules/personage/presentation/timeline";

import { renderIntoRoot } from "../../helpers/render";

describe(PersonageTimeline, () => {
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
      <PersonageTimeline id="atv-personage-timeline" rail={rail} title="作品" />
    );

    expect(root.querySelector(".atv-timeline-card-rating")?.textContent).toBe(
      "7.0"
    );
  });
});
