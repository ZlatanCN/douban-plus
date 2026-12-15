import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { chromium } from "playwright";
import type { BrowserContext, Page, Locator } from "playwright";

import { gmShim, injectAfterLoad } from "../qa/constants";
import { comparisonInBrowser } from "./image-comparison";

const ROOT = path.resolve(import.meta.dirname, "../..");
const FIXTURE_PATH = path.join(ROOT, "tests/fixtures/movie-home.html");
const BASELINE_DIR = path.join(ROOT, "tests/visual/baselines");
const OUTPUT_DIR = "/private/tmp/douban-plus-movie-home-visual";
const UPDATE_BASELINES = process.argv.includes("--update");
const PIXEL_RATIO_THRESHOLD = 0.01;
const STATIC_IMAGE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="450"><defs><linearGradient id="art" x2="0.9" y2="1"><stop stop-color="#5c7884"/><stop offset="1" stop-color="#1c2027"/></linearGradient></defs><rect width="300" height="450" fill="url(#art)"/><circle cx="185" cy="155" r="95" fill="#b6bdad" opacity=".35"/></svg>';

const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 960 },
  { name: "desktop-1024", width: 1024, height: 1200 },
  { name: "mobile-390", width: 390, height: 844 },
] as const;

const stabilizePage = async (page: Page): Promise<void> => {
  await page.waitForSelector("#atv-douban-root .atv-movie-home", {
    state: "attached",
  });
  await page
    .locator('.atv-movie-home-section[data-kind="tv"] .atv-movie-home-next')
    .waitFor({ timeout: 3000 });
  await page.addStyleTag({
    content: `
      *,
      *::before,
      *::after {
        animation: none !important;
        caret-color: transparent !important;
        scroll-behavior: auto !important;
        transition: none !important;
      }

      #atv-douban-root {
        opacity: 1 !important;
      }
    `,
  });
  await page.evaluate(async () => {
    await document.fonts.ready;
    for (const image of document.images) {
      image.loading = "eager";
    }
    await Promise.all(
      [...document.images].map((image) => image.decode().catch(() => null))
    );
    window.scrollTo(0, 0);
  });
};

const measureFilm = async (page: Page, card: Locator) => {
  await card.evaluate((el) =>
    el.querySelector("a")?.focus({ preventScroll: true })
  );
  await page.waitForFunction(
    (el) =>
      el?.dataset.active === "true" &&
      el.querySelector("a")?.href ===
        document.querySelector<HTMLAnchorElement>(
          ".atv-movie-home-stage-detail"
        )?.href,
    await card.elementHandle(),
    { timeout: 2000 }
  );
  return page
    .locator("#atv-movie-home-now-playing article")
    .first()
    .evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
};
const checkStage = async (page: Page, mobile: boolean) => {
  const cards = page.locator("#atv-movie-home-now-playing article");
  const positions = [];
  for (const card of await cards.all()) {
    // oxlint-disable-next-line no-await-in-loop -- Each film must render before the next focus change.
    const top = await measureFilm(page, card);
    positions.push(top);
  }
  if (positions.length !== 5 || new Set(positions).size !== 1) {
    throw new Error(`Spotlight shifted: ${positions.join(",")}`);
  }
  if (mobile) {
    await cards.first().locator("a").first().focus();
    await page
      .locator(".atv-movie-home-screening")
      .evaluate((el) =>
        el.scrollTo({ left: el.scrollWidth, behavior: "instant" })
      );
    await page.waitForSelector(
      '.atv-movie-home-screening article:last-child[data-active="true"]',
      { timeout: 2500 }
    );
  }
  const next = page.locator(
    ".atv-movie-home-hot-pagination .atv-movie-home-next"
  );
  await next.focus();
  await next.press("Enter");
  await page.waitForSelector(
    '.atv-movie-home-hot-pagination .atv-movie-home-next[aria-disabled="true"]',
    { timeout: 2000 }
  );
  if (!(await next.evaluate((el) => el === document.activeElement))) {
    throw new Error("Paging dropped focus");
  }
  console.log("Spotlight displacement 0px, links and pager focus verified");
};

const runViewport = async (
  context: BrowserContext,
  viewport: (typeof VIEWPORTS)[number],
  injectedScript: string
): Promise<string | null> => {
  const page = await context.newPage();
  const gate = Promise.withResolvers<undefined>();
  await page.route("**/j/subject_abstract?*", async (route) => {
    await gate.promise;
    const rich =
      new URL(route.request().url()).searchParams.get("subject_id") === "100";
    await route.fulfill({
      json: {
        r: 0,
        subject: {
          release_year: "2026",
          duration: "45分钟",
          playable: true,
          region: "中国大陆",
          types: ["剧情", "悬疑"],
          directors: ["李明"],
          actors: ["陈秋", "王雨", "江月"],
          short_comment: rich
            ? {
                content:
                  "所有人的秘密都藏在这座小城。直到春天的第一场雨落下，才知道每个人都有另一面。",
                author: "暮色",
              }
            : null,
        },
      },
    });
  });
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
  });
  page.on("console", (message) => {
    if (message.type() === "error") {
      errors.push(message.text());
    }
  });
  try {
    await page.setViewportSize({
      height: viewport.height,
      width: viewport.width,
    });
    await page.goto("https://movie.douban.com/", {
      waitUntil: "domcontentloaded",
    });
    console.log(`${viewport.name}: fixture loaded`);
    await page.addScriptTag({ content: injectedScript });
    console.log(`${viewport.name}: userscript injected`);
    try {
      await stabilizePage(page);
      const tv = page.locator('.atv-movie-home-section[data-kind="tv"]');
      const wall = tv.locator(".atv-movie-home-wall");
      await tv.locator('[data-density="loading"]').nth(1).waitFor();
      const before = await wall.evaluate(
        (el) => el.getBoundingClientRect().top
      );
      gate.resolve(undefined);
      await tv.locator('[data-density="rich"]').waitFor();
      await tv.locator('[data-density="compact"]').waitFor();
      const after = await wall.evaluate((el) => el.getBoundingClientRect().top);
      console.log(`${viewport.name}: TV wall shift ${after - before}px`);
      if (before !== after) {
        throw new Error("TV abstract shifted the poster wall");
      }
      const layout = await page.evaluate(() => ({
        height: document.documentElement.scrollHeight,
        width: document.documentElement.scrollWidth,
      }));
      console.log(`${viewport.name}: layout ${layout.width}x${layout.height}`);
      if (layout.height > 10_000 || layout.width > viewport.width) {
        throw new Error(
          `${viewport.name} layout overflowed to ${layout.width}x${layout.height}`
        );
      }
    } catch (error) {
      throw new Error(
        `${viewport.name} did not mount the movie homepage. ${errors.join(" | ")}`,
        { cause: error }
      );
    }
    const screenshot = await page.screenshot({
      fullPage: true,
      type: "png",
    });
    console.log(`${viewport.name}: screenshot captured`);
    await writeFile(path.join(OUTPUT_DIR, `${viewport.name}.png`), screenshot);

    await checkStage(page, viewport.width === 390);
    const baselinePath = path.join(
      BASELINE_DIR,
      `movie-home-${viewport.name}.png`
    );
    if (UPDATE_BASELINES) {
      await writeFile(baselinePath, screenshot);
      console.log(`Updated ${path.relative(ROOT, baselinePath)}`);
      return null;
    }
    if (!existsSync(baselinePath)) {
      return `${viewport.name}: missing ${path.relative(ROOT, baselinePath)}`;
    }

    const comparison = await comparisonInBrowser(
      page,
      await readFile(baselinePath),
      screenshot
    );
    console.log(
      `${viewport.name}: ${(comparison.changedRatio * 100).toFixed(2)}% pixels changed`
    );
    return !comparison.matchingDimensions ||
      comparison.changedRatio > PIXEL_RATIO_THRESHOLD
      ? `${viewport.name}: ${(comparison.changedRatio * 100).toFixed(2)}% pixels changed`
      : null;
  } finally {
    await page.close();
  }
};

const run = async (): Promise<void> => {
  const fixture = await readFile(FIXTURE_PATH, "utf-8");
  const injectedScript = `${gmShim}\n${injectAfterLoad}`;
  await mkdir(BASELINE_DIR, { recursive: true });
  await mkdir(OUTPUT_DIR, { recursive: true });

  const browser = await chromium.launch({
    channel: "msedge",
    headless: true,
  });
  const context = await browser.newContext({
    deviceScaleFactor: 1,
    locale: "zh-CN",
    reducedMotion: "reduce",
  });

  await context.route("**/*", (route) => {
    if (
      route.request().url() === "https://movie.douban.com/" &&
      route.request().resourceType() === "document"
    ) {
      return route.fulfill({
        body: fixture,
        contentType: "text/html; charset=utf-8",
        status: 200,
      });
    }
    const url = new URL(route.request().url());
    if (url.pathname.includes("/recent_hot/")) {
      const tv = url.pathname.endsWith("/tv");
      const items = Array.from({ length: 12 }, (_, i) => ({
        id: 100 + i,
        title: [
          "春天",
          "一场漫长的旅行",
          "云中彼岸",
          "黑球",
          "夏日来信",
          "没有海报的作品",
          "浮光",
          "日出",
          "试探",
          "远山",
          "秋天",
          "冬天",
        ][i],
        episodes_info: tv ? "更新至第 8 集" : "",
        is_new: i === 0,
        pic:
          i === 5
            ? null
            : {
                normal:
                  "https://img3.doubanio.com/view/photo/s_ratio_poster/public/p2937429510.jpg",
              },
        rating: i === 1 ? null : { value: 8.3 },
      }));
      return route.fulfill({
        json: { items },
        headers: {
          "access-control-allow-origin": "https://movie.douban.com",
          "access-control-allow-credentials": "true",
        },
      });
    }
    if (route.request().resourceType() === "image") {
      return route.fulfill({
        body: STATIC_IMAGE,
        contentType: "image/svg+xml",
        status: 200,
      });
    }
    return route.abort();
  });

  try {
    const results = await Promise.all(
      VIEWPORTS.map((viewport) =>
        runViewport(context, viewport, injectedScript)
      )
    );
    const failures = results.filter((result): result is string =>
      Boolean(result)
    );
    if (failures.length > 0) {
      throw new Error(
        `Movie-home visual baseline failed\n${failures.join("\n")}`
      );
    }
  } finally {
    await context.close();
    await browser.close();
  }
};

await run();
