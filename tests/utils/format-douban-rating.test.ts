// @vitest-environment node

import { describe, expect, it } from "vitest";

import { formatDoubanRating } from "@/shared/utils/format-douban-rating";

describe(formatDoubanRating, () => {
  it.each([
    ["8", "8.0"],
    [8, "8.0"],
    ["7.4", "7.4"],
    [10, "10.0"],
    ["", null],
    ["暂无评分", null],
    [0, null],
    [11, null],
    [null, null],
  ])("formats %s as %s", (value, expected) => {
    expect(formatDoubanRating(value)).toBe(expected);
  });
});
