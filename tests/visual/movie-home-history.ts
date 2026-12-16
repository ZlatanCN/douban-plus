import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { chromium } from "playwright";

import { gmShim, injectAfterLoad } from "../qa/constants";
import {
  HOME_URL,
  PREVIOUS_URL,
  SEARCH_ORIGIN,
  STATIC_IMAGE,
  addMoviesForThirdPage,
  injectHomepageUserscript,
  movieHomeHistoryHtmlPage,
  movieHomePageCount,
} from "./movie-home-history-fixture";

const ROOT = path.resolve(import.meta.dirname, "../..");
const FIXTURE_PATH = path.join(ROOT, "tests/fixtures/movie-home.html");
const EVIDENCE_DIR = "/private/tmp/douban-plus-issue102-evidence";

const run = async (): Promise<void> => {
  const fixture = await readFile(FIXTURE_PATH, "utf-8");
  const stickyNavMenuShim = `
    window.GM = {
      getValue: async () => "always",
      registerMenuCommand: () => 1,
      setValue: async () => {},
      unregisterMenuCommand: () => {},
    };
  `;
  const userscript = `${gmShim}\n${stickyNavMenuShim}\n${injectAfterLoad}`;
  const observations: Record<string, unknown>[] = [];
  let homeDocumentRequests = 0;
  await mkdir(EVIDENCE_DIR, { recursive: true });

  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const context = await browser.newContext({
    locale: "zh-CN",
    reducedMotion: "reduce",
  });
  await context.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      url.origin === "https://m.douban.com" &&
      /^\/rexxar\/api\/v2\/subject\/recent_hot\/(?:movie|tv)$/u.test(
        url.pathname
      )
    ) {
      await route.fulfill({
        headers: {
          "access-control-allow-credentials": "true",
          "access-control-allow-origin": new URL(HOME_URL).origin,
        },
        json: { items: [] },
      });
      return;
    }
    if (
      url.origin === new URL(HOME_URL).origin &&
      url.pathname === "/j/subject_suggest"
    ) {
      await route.fulfill({ json: [] });
      return;
    }
    if (url.pathname === "/j/subject_abstract") {
      await route.fulfill({ json: { r: 1 } });
      return;
    }
    if (request.resourceType() === "image") {
      await route.fulfill({
        body: Buffer.from(STATIC_IMAGE, "base64"),
        contentType: "image/png",
        status: 200,
      });
      return;
    }
    if (request.resourceType() !== "document") {
      await route.abort();
      return;
    }
    if (url.origin === "https://movie.douban.com" && url.pathname === "/") {
      homeDocumentRequests += 1;
      await route.fulfill({
        body: fixture,
        contentType: "text/html; charset=utf-8",
        status: 200,
      });
      return;
    }
    if (
      url.origin === "https://movie.douban.com" &&
      url.pathname === "/subject/previous/"
    ) {
      await route.fulfill({
        body: movieHomeHistoryHtmlPage(
          "Previous page",
          '<a href="/">进入豆瓣电影首页</a>'
        ),
        contentType: "text/html; charset=utf-8",
        status: 200,
      });
      return;
    }
    if (
      url.origin === "https://movie.douban.com" &&
      /^\/subject\/\d+\/$/u.test(url.pathname) &&
      url.pathname !== "/subject/previous/"
    ) {
      await route.fulfill({
        body: movieHomeHistoryHtmlPage("Movie detail", "<h1>作品详情</h1>"),
        contentType: "text/html; charset=utf-8",
        status: 200,
      });
      return;
    }
    if (url.origin === SEARCH_ORIGIN && url.pathname === "/search") {
      await route.fulfill({
        body: movieHomeHistoryHtmlPage(
          "Native search",
          "<h1>原生搜索结果</h1>"
        ),
        contentType: "text/html; charset=utf-8",
        status: 200,
      });
      return;
    }
    await route.abort();
  });

  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      pageErrors.push(`${message.location().url} ${message.text()}`);
    }
  });

  try {
    await page.goto(PREVIOUS_URL, { waitUntil: "domcontentloaded" });
    await page.getByRole("link", { name: "进入豆瓣电影首页" }).click();
    await page.waitForURL(HOME_URL);
    await addMoviesForThirdPage(page);
    await page.addScriptTag({ content: userscript });
    try {
      await page.waitForSelector("#atv-douban-root .atv-movie-home");
    } catch (error) {
      const pageState = await page.evaluate(() => ({
        pathname: location.pathname,
        readyState: document.readyState,
        title: document.title,
      }));
      throw new Error(
        `Homepage did not mount: ${JSON.stringify(pageState)}; ${pageErrors.join(" | ")}`,
        { cause: error }
      );
    }
    if ((await movieHomePageCount(page)) !== "1 / 3") {
      throw new Error("A new homepage history entry must start at page 1.");
    }

    await page.evaluate(() => {
      history.replaceState({ retained: "history fixture" }, "", location.href);
    });
    const beforePaging = await page.evaluate(() => ({
      length: history.length,
      url: location.href,
    }));
    await page.locator(".atv-movie-home-next").click();
    await page.locator(".atv-movie-home-next").click();
    const afterPaging = await page.evaluate(() => ({
      length: history.length,
      state: history.state,
      url: location.href,
    }));
    if (
      (await movieHomePageCount(page)) !== "3 / 3" ||
      afterPaging.length !== beforePaging.length ||
      afterPaging.url !== beforePaging.url ||
      afterPaging.state.atvMovieHomePage !== 3 ||
      afterPaging.state.retained !== "history fixture"
    ) {
      throw new Error("Pagination must update only the current history entry.");
    }
    observations.push({
      step: "pagination-replaces-current-entry",
      beforePaging,
      afterPaging,
    });
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, "history-page-3.png"),
    });

    await page.goBack({ waitUntil: "domcontentloaded" });
    await page.waitForURL(PREVIOUS_URL);
    observations.push({ step: "back-to-previous-webpage", url: page.url() });
    await page.goForward({ waitUntil: "domcontentloaded" });
    await page.waitForURL(HOME_URL);
    await injectHomepageUserscript(page, userscript);
    if ((await movieHomePageCount(page)) !== "3 / 3") {
      throw new Error("Forward navigation must restore the homepage page.");
    }

    await page.locator(".atv-movie-home-movie-title a").first().click();
    await page.waitForURL(
      (url) =>
        url.origin === "https://movie.douban.com" &&
        /^\/subject\/\d+\/$/u.test(url.pathname)
    );
    await page.goBack({ waitUntil: "domcontentloaded" });
    await page.waitForURL(HOME_URL);
    await injectHomepageUserscript(page, userscript);
    if ((await movieHomePageCount(page)) !== "3 / 3") {
      throw new Error("Returning from a movie detail must restore page 3.");
    }
    observations.push({
      step: "detail-back",
      count: await movieHomePageCount(page),
    });
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, "history-detail-back-page-3.png"),
    });

    await page.keyboard.press("/");
    const search = page.getByRole("combobox", {
      name: "搜索豆瓣",
    });
    await search.fill("梁朝伟");
    await page.getByRole("button", { name: "全站搜索" }).click();
    await page.waitForURL(
      (url) => url.origin === SEARCH_ORIGIN && url.pathname === "/search"
    );
    await page.goBack({ waitUntil: "domcontentloaded" });
    await page.waitForURL(HOME_URL);
    await injectHomepageUserscript(page, userscript);
    if ((await movieHomePageCount(page)) !== "3 / 3") {
      throw new Error("Returning from native search must restore page 3.");
    }
    observations.push({
      step: "native-search-back",
      count: await movieHomePageCount(page),
    });
    await page.screenshot({
      path: path.join(EVIDENCE_DIR, "history-search-back-page-3.png"),
    });

    if (pageErrors.length > 0) {
      throw new Error(`Browser errors: ${pageErrors.join(" | ")}`);
    }
    const report = {
      homeDocumentRequests,
      observations,
      pageErrors,
      result: "passed",
    };
    await writeFile(
      path.join(EVIDENCE_DIR, "automated-history-report.json"),
      `${JSON.stringify(report, null, 2)}\n`
    );
  } finally {
    await page.close();
    await context.close();
    await browser.close();
  }
};

await run();
