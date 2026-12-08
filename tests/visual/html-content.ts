import assert from "node:assert/strict";

import { chromium, firefox, webkit } from "playwright";
import { build } from "vite";

const browserName = process.argv[2] ?? "chromium";
const browserTypes = { chromium, firefox, webkit };
assert.ok(
  browserName === "chromium" ||
    browserName === "firefox" ||
    browserName === "webkit",
  "Choose chromium, firefox, or webkit"
);

const result = await build({
  build: {
    lib: {
      entry: new URL("../fixtures/html-content.tsx", import.meta.url).pathname,
      formats: ["iife"],
      name: "HtmlContentFixture",
    },
    write: false,
  },
  configFile: false,
});
const output = Array.isArray(result) ? result[0] : result;
assert.ok(output && "output" in output);
const script = output.output.find((file) => file.type === "chunk");
assert.ok(script);

const browser = await browserTypes[browserName].launch();
const checkFixture = async (trustedTypes: boolean): Promise<void> => {
  const page = await browser.newPage();
  const origin = "https://review.test";
  const blocked: string[] = [];
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url === `${origin}/`) {
      return route.fulfill({
        body: '<!doctype html><meta charset="UTF-8"><main></main><script src="/fixture.js"></script>',
        contentType: "text/html",
        headers: trustedTypes
          ? {
              "content-security-policy":
                "trusted-types dompurify; require-trusted-types-for 'script'",
            }
          : {},
      });
    }
    if (url === `${origin}/fixture.js`) {
      return route.fulfill({
        body: script.code,
        contentType: "text/javascript",
      });
    }
    blocked.push(url);
    return route.abort();
  });
  await page.goto(origin, { waitUntil: "networkidle" });
  const actual = await page.evaluate(() => ({
    cell: document.querySelector("td")?.getAttributeNames(),
    classes: document.querySelector("p")?.className,
    iframes: [...document.querySelectorAll("main iframe")].map((frame) => ({
      allow: frame.getAttribute("allow"),
      allowfullscreen: frame.hasAttribute("allowfullscreen"),
      loading: frame.getAttribute("loading"),
      onload: frame.hasAttribute("onload"),
      referrerpolicy: frame.getAttribute("referrerpolicy"),
      sandbox: frame.getAttribute("sandbox"),
      src: frame.getAttribute("src"),
      text: frame.textContent,
      title: frame.getAttribute("title"),
    })),
    images: [...document.images].map((image) => image.getAttribute("src")),
    links: [...document.querySelectorAll("main a")].map((link) =>
      link.getAttributeNames()
    ),
    markup: document.querySelectorAll("svg, blink, style").length,
    paragraph: document.querySelector("p")?.getAttributeNames(),
    text: document.querySelector("p")?.textContent,
    videoClasses: [
      document.querySelector(".video-wrapper") !== null,
      document.querySelector(".video-player-iframe") !== null,
      document.querySelector(".video-title")?.textContent ?? null,
    ],
    wholeText: document.querySelector("main")?.textContent,
  }));
  assert.deepEqual(errors, []);
  assert.deepEqual(actual, {
    cell: ["colspan"],
    classes: "image-caption",
    iframes: [
      {
        allow: "fullscreen",
        allowfullscreen: true,
        loading: "lazy",
        onload: false,
        referrerpolicy: "strict-origin-when-cross-origin",
        sandbox:
          "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation",
        src: "https://www.bilibili.com/blackboard/html5mobileplayer.html?bvid=BV1zf4y1b7U8",
        text: "",
        title: "哔哩哔哩视频播放器",
      },
      {
        allow: "fullscreen",
        allowfullscreen: true,
        loading: "lazy",
        onload: false,
        referrerpolicy: "strict-origin-when-cross-origin",
        sandbox:
          "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation",
        src: "https://player.bilibili.com/player.html?aid=123456&p=2&autoplay=0",
        text: "",
        title: "哔哩哔哩视频播放器",
      },
    ],
    images: ["//img1.doubanio.com/fixture.jpg", null],
    links: [["href"], ["href"], ["href"], []],
    markup: 0,
    paragraph: ["class"],
    text: "正文 保留文字",
    videoClasses: [true, true, "测试视频"],
    wholeText: actual.wholeText,
  });
  assert.ok(!actual.wholeText?.includes("blocked"));
  assert.ok(!actual.wholeText?.includes("fallback"));
  assert.deepEqual(
    blocked.toSorted(),
    [
      "https://img1.doubanio.com/fixture.jpg",
      "https://player.bilibili.com/player.html?aid=123456&p=2&autoplay=0",
      "https://www.bilibili.com/blackboard/html5mobileplayer.html?bvid=BV1zf4y1b7U8",
    ].toSorted()
  );
  await page.close();
  console.log(
    `${browserName} rich HTML fixture passed (Trusted Types CSP: ${trustedTypes})`
  );
};

try {
  await Promise.all([checkFixture(false), checkFixture(true)]);
} finally {
  await browser.close();
}
