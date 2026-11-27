import { render } from "preact";
import { describe, expect, it } from "vitest";

import { HtmlContent } from "@/shared/components/common/html-content";

describe(HtmlContent, () => {
  it("renders trusted children and ignores the raw HTML prop", () => {
    const root = document.createElement("div");
    render(
      <HtmlContent
        // oxlint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: "<b>raw prop</b>" }}
      >
        <span>信任内容</span>
      </HtmlContent>,
      root
    );
    expect(root.innerHTML).toBe("<div><span>信任内容</span></div>");
  });
});
