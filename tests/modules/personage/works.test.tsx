import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import type { PersonageWorkRail as PersonageWorkRailData } from "@/modules/personage/domain";
import { PersonageWorkRail } from "@/modules/personage/presentation/works";

import { renderIntoRoot } from "../../helpers/render";

const recentWorks: PersonageWorkRailData = {
  allWorksHref:
    "https://www.douban.com/personage/27260187/creations?sortby=time&type=filmmaker",
  works: [
    {
      href: "https://movie.douban.com/subject/10001/",
      poster: "https://img.example.com/recent.jpg",
      rating: "8",
      title: "近期作品",
      year: "2011",
    },
  ],
};

describe(PersonageWorkRail, () => {
  it("renders the recent-work rail and preserves its native complete directory", () => {
    const root = renderIntoRoot(
      <PersonageWorkRail
        id="atv-personage-recent-works"
        rail={recentWorks}
        title="近期作品"
      />
    );
    const exit = root.querySelector<HTMLAnchorElement>(".atv-section-more");

    expect(root.querySelector("h2")?.textContent).toBe("近期作品");
    expect(root.querySelector(".atv-personage-work-rail")).not.toBeNull();
    expect(root.querySelector(".atv-poster-rating-badge")?.textContent).toBe(
      "8.0"
    );
    expect([exit?.href, exit?.target, exit?.rel]).toStrictEqual([
      "https://www.douban.com/personage/27260187/creations?sortby=time&type=filmmaker",
      "_blank",
      "noopener",
    ]);
  });

  it("retries a failed Douban poster on another image host", () => {
    const root = renderIntoRoot(
      <PersonageWorkRail
        id="atv-personage-recent-works"
        rail={{
          ...recentWorks,
          works: recentWorks.works.map((work) => ({
            ...work,
            poster:
              "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p123.webp",
          })),
        }}
        title="近期作品"
      />
    );
    const image = root.querySelector(".atv-personage-work-poster img");
    image?.dispatchEvent(new Event("error"));

    expect(image?.getAttribute("src")).toBe(
      "https://img1.doubanio.com/view/photo/s_ratio_poster/public/p123.webp"
    );
  });

  it("renders five work cards", () => {
    const root = renderIntoRoot(
      <PersonageWorkRail
        id="atv-personage-recent-works"
        rail={{
          ...recentWorks,
          works: Array.from({ length: 5 }, (_, index) => ({
            ...recentWorks.works[0],
            href: `https://movie.douban.com/subject/${index}/`,
            title: `Work ${index + 1}`,
          })),
        }}
        title="近期作品"
      />
    );

    const rail = root.querySelector(".atv-personage-work-rail");
    expect(rail).not.toBeNull();
    expect(rail?.querySelectorAll(".atv-personage-work-card")).toHaveLength(5);
  });

  it("keeps sparse selections at the same width as a five-work rail", () => {
    const styles = readFileSync(
      path.resolve(process.cwd(), "src/modules/personage/styles/works.css"),
      "utf-8"
    );

    expect(styles).toMatch(
      /\.atv-personage-work-card\s*\{[^}]*flex:\s*0 0 max\(140px, calc\(\(100% - 80px\) \/ 5\)\);/su
    );
  });
});
