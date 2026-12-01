import { render } from "preact";
import { describe, expect, it, onTestFinished } from "vitest";

import { SubjectStickyNav } from "@/modules/subject/navigation/sticky-nav";

import { renderIntoRoot } from "../../helpers/render";

describe(SubjectStickyNav, () => {
  it("renders the shared site search", () => {
    const root = renderIntoRoot(
      <SubjectStickyNav
        doc={document}
        sections={[]}
        title={{
          full: "肖申克的救赎 / The Shawshank Redemption",
          primary: "肖申克的救赎",
          seasonLabel: "",
        }}
      />
    );

    onTestFinished(() => render(null, root));

    expect(
      root.querySelector<HTMLFormElement>(".atv-stickynav-search form")?.action
    ).toBe("https://www.douban.com/search");
  });
});
