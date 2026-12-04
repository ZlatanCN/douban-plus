import { render } from "preact";
import { describe, expect, it } from "vitest";

import {
  HtmlContent,
  normalizeVideoEmbedUrl,
} from "@/shared/components/common/html-content";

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

describe(normalizeVideoEmbedUrl, () => {
  it("normalizes supported Bilibili player embeds and disables autoplay", () => {
    expect(
      normalizeVideoEmbedUrl(
        "https://www.bilibili.com/blackboard/html5mobileplayer.html?bvid=BV1zf4y1b7U8&autoplay=1&unused=drop"
      )
    ).toBe(
      "https://www.bilibili.com/blackboard/html5mobileplayer.html?bvid=BV1zf4y1b7U8"
    );

    expect(
      normalizeVideoEmbedUrl("//player.bilibili.com/player.html?aid=123456&p=2")
    ).toBe("https://player.bilibili.com/player.html?aid=123456&p=2&autoplay=0");

    expect(
      normalizeVideoEmbedUrl(
        "http://player.bilibili.com/player.html?bvid=BV1zf4y1b7U8"
      )
    ).toBe(
      "https://player.bilibili.com/player.html?bvid=BV1zf4y1b7U8&autoplay=0"
    );
  });

  it.each([
    "https://evil.test/embed?bvid=BV1zf4y1b7U8",
    "https://www.bilibili.com/video/BV1zf4y1b7U8",
    "https://www.bilibili.com/blackboard/html5mobileplayer.html",
    "https://www.bilibili.com/blackboard/html5mobileplayer.html?bvid=bad!",
    "https://user@www.bilibili.com/blackboard/html5mobileplayer.html?bvid=BV1zf4y1b7U8",
    "https://www.bilibili.com:8443/blackboard/html5mobileplayer.html?bvid=BV1zf4y1b7U8",
    "data:text/html,<script>alert(1)</script>",
  ])("rejects untrusted or malformed embed URL: %s", (url) => {
    expect(normalizeVideoEmbedUrl(url)).toBeNull();
  });
});
