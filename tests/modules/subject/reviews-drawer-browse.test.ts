import { describe, expect, it } from "vitest";

import { reviewDistribution, searchReviews } from "@/domains/subject-reviews";

const reviews = [
  {
    author: { name: "阿光" },
    content: "城市与记忆",
    stars: 5,
    title: "ＡＢＣ 之夜",
  },
  { author: { name: "阿光" }, content: "城市", stars: 4, title: "散场" },
  { author: { name: "橘子" }, content: "城市", stars: 4, title: "远方" },
  { author: { name: "阿光" }, content: "城市", stars: 0, title: "未打分" },
];

describe("影评抽屉浏览", () => {
  it("matches all normalized words across title, author and excerpt", () => {
    expect(
      searchReviews(reviews, "abc 阿光  记忆", "all").map(({ title }) => title)
    ).toStrictEqual(["ＡＢＣ 之夜"]);
  });

  it("excludes unrated reviews from rating bands and rounds within the selected band", () => {
    expect(searchReviews(reviews, "", "l")).toStrictEqual([]);
    expect(
      reviewDistribution(reviews, "h").map(({ label, percent }) => [
        label,
        percent,
      ])
    ).toStrictEqual([
      ["5 星", 33],
      ["4 星", 67],
    ]);
  });
});
