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
  await page.goto(origin);
  const actual = await page.evaluate(() => ({
    cell: document.querySelector("td")?.getAttributeNames(),
    classes: document.querySelector("p")?.className,
    images: [...document.images].map((image) => image.getAttribute("src")),
    links: [...document.querySelectorAll("main a")].map((link) =>
      link.getAttributeNames()
    ),
    markup: document.querySelectorAll("svg, blink, style").length,
    paragraph: document.querySelector("p")?.getAttributeNames(),
    text: document.querySelector("p")?.textContent,
  }));
  assert.deepEqual(errors, []);
  assert.deepEqual(actual, {
    cell: ["colspan"],
    classes: "image-caption",
    images: ["//img1.doubanio.com/fixture.jpg", null],
    links: [["href"], ["href"], ["href"], []],
    markup: 0,
    paragraph: ["class"],
    text: "正文 保留文字",
  });
  assert.deepEqual(blocked, ["https://img1.doubanio.com/fixture.jpg"]);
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
