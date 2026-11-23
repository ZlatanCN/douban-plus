import { describe, expect, it } from "vitest";

import { RecommendationsSection } from "@/modules/subject/media";

import { renderIntoRoot } from "../../helpers/render";

describe(RecommendationsSection, () => {
  it("renders one-decimal ratings over recommended posters and omits missing scores", () => {
    const root = renderIntoRoot(
      <RecommendationsSection
        recommendations={[
          {
            link: "https://movie.douban.com/subject/1/",
            poster: "https://img.example.com/first.jpg",
            rating: "7.4",
            title: "有评分",
          },
          {
            link: "https://movie.douban.com/subject/2/",
            poster: "https://img.example.com/second.jpg",
            rating: "8",
            title: "整数评分",
          },
          {
            link: "https://movie.douban.com/subject/3/",
            poster: "https://img.example.com/third.jpg",
            rating: null,
            title: "暂无评分",
          },
        ]}
      />
    );

    expect(
      [...root.querySelectorAll(".atv-poster-rating-badge")].map(
        (badge) => badge.textContent
      )
    ).toStrictEqual(["7.4", "8.0"]);
    expect(root.querySelectorAll(".atv-rec-card")).toHaveLength(3);
  });
});
