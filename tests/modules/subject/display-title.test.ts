// @vitest-environment node

import { describe, expect, it } from "vitest";

import { displayTitle } from "@/modules/subject/display-title";

describe(displayTitle, () => {
  it("appends the season label to the primary title", () => {
    expect(
      displayTitle({
        full: "风骚律师 第三季 Better Call Saul Season 3",
        primary: "风骚律师",
        seasonLabel: "第三季",
      })
    ).toBe("风骚律师 第三季");
  });

  it("keeps the primary title when the page has no season", () => {
    expect(
      displayTitle({
        full: "肖申克的救赎 / The Shawshank Redemption",
        primary: "肖申克的救赎",
        seasonLabel: "",
      })
    ).toBe("肖申克的救赎");
  });

  it("does not repeat a season already inside the primary title", () => {
    expect(
      displayTitle({
        full: "风骚律师第三季",
        primary: "风骚律师第三季",
        seasonLabel: "第三季",
      })
    ).toBe("风骚律师第三季");
  });

  it("falls back to the full title when there is no primary", () => {
    expect(displayTitle({ full: "全名", primary: "", seasonLabel: "" })).toBe(
      "全名"
    );
  });
});
