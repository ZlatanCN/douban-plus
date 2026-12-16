import { describe, expect, it } from "vitest";

import type { SubjectComment } from "@/domains/subject-comments";
import { searchComments } from "@/domains/subject-comments/browse";
import {
  ratingDistribution,
  ratingScoreCounts,
} from "@/shared/utils/rating-bands";

const comment = (
  rating: SubjectComment["rating"],
  content = "影像"
): SubjectComment => ({
  author: { avatar: null, href: null, name: "Ａda" },
  content,
  id: String(rating),
  location: null,
  rating,
  status: null,
  time: null,
  votes: { canVote: true, count: 1, requiresLogin: false, voted: false },
});

const comments = [null, 1, 2, 3, 4, 5].map((rating) => comment(rating));

const percentages = (score: Parameters<typeof ratingDistribution>[1]) =>
  ratingDistribution(comments, score).map(({ label, percent }) => [
    label,
    percent,
  ]);

describe("short-comment browsing", () => {
  it("includes unscored comments only in 全部", () => {
    expect(ratingScoreCounts(comments)).toStrictEqual({
      all: 6,
      h: 2,
      l: 2,
      m: 1,
    });
    expect(searchComments(comments, "", "all")).toContainEqual(comment(null));
    expect(
      searchComments(comments, "", "l").map(({ rating }) => rating)
    ).toStrictEqual([1, 2]);
  });

  it("matches normalized words across the author and text within the chosen band", () => {
    expect(
      searchComments([...comments, comment(4, "对白")], " ADA 影像 ", "h")
    ).toStrictEqual([comment(4), comment(5)]);
  });

  it("normalizes each selected distribution and fills the largest remainder", () => {
    expect(percentages("all")).toStrictEqual([
      ["好评", 40],
      ["一般", 20],
      ["差评", 40],
    ]);
    expect(percentages("h")).toStrictEqual([
      ["5 星", 50],
      ["4 星", 50],
    ]);
    expect(percentages("m")).toStrictEqual([["3 星", 100]]);
    expect(percentages("l")).toStrictEqual([
      ["2 星", 50],
      ["1 星", 50],
    ]);
    expect(
      ratingDistribution([comment(5), comment(3), comment(1)], "all").map(
        ({ percent }) => percent
      )
    ).toStrictEqual([34, 33, 33]);
  });
});
