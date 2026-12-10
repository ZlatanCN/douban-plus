import { setTimeout as delay } from "node:timers/promises";

import type { Browser, BrowserContext, Page } from "playwright";

import {
  assertAwards,
  assertCast,
  assertCommentOverlay,
  assertComments,
  assertSummaryPopover,
  assertHero,
  assertIMDb,
  assertInfoGrid,
  assertInterestOrLoginModal,
  assertMovieHomePage,
  assertNoScriptErrors,
  assertPeoplePage,
  assertPersonagePage,
  assertPersonagePopovers,
  assertPhotos,
  assertPosterModal,
  assertRating,
  assertRecommendations,
  assertRoot,
  assertScrollFlash,
  assertStickyNav,
  assertStreaming,
  assertSubjectDrawers,
  assertSummaryTeaser,
  assertTVTerms,
  assertTrailerTile,
  assertVideoModal,
  captureFailureScreenshot,
  captureScreenshots,
} from "./asserts";
import {
  ATV_NOISE_REGEX,
  ATV_STACK_REGEX,
  C,
  DOUBAN_NOISE_REGEX,
  FIXTURE_DEADLINE_MS,
  gmShim,
  injectAfterLoad,
  LIVE_DEADLINE_MS,
  LIVE_MAX_RETRIES,
  TIMEOUT_CONTENT_READY,
  TIMEOUT_LIVE_CONTENT_READY,
  TIMEOUT_PAGE_LOAD,
} from "./constants";
import { installFixtureRoutes } from "./fixtures";
import { createCollector } from "./logger";
import type {
  AssertCtx,
  Scenario,
  ScenarioMode,
  ScenarioReport,
} from "./types";

type RunScenarioOptions = {
  captureScreenshots: boolean;
  mode: ScenarioMode;
};

const createScenarioContext = (
  browser: Browser,
  mode: ScenarioMode
): Promise<BrowserContext> =>
  browser.newContext({
    locale: "zh-CN",
    reducedMotion: mode === "fixture" ? "reduce" : "no-preference",
    userAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    viewport: { height: 900, width: 1440 },
  });

const isDoubanNoise = (text: string): boolean => DOUBAN_NOISE_REGEX.test(text);

const collectAtvErrors = (page: Page, ourErrors: string[]): void => {
  page.on("console", (msg) => {
    if (msg.type() !== "error") {
      return;
    }
    const text = msg.text();
    if (isDoubanNoise(text)) {
      return;
    }
    if (ATV_NOISE_REGEX.test(text)) {
      ourErrors.push(text);
    }
  });

  page.on("pageerror", (error) => {
    if (isDoubanNoise(error.message)) {
      return;
    }
    if (ATV_STACK_REGEX.test(error.stack || error.message)) {
      ourErrors.push(error.message);
    }
  });
};

const waitForNativeContent = async (
  page: Page,
  scenario: Scenario,
  mode: ScenarioMode
): Promise<void> => {
  const timeout =
    mode === "live" ? TIMEOUT_LIVE_CONTENT_READY : TIMEOUT_CONTENT_READY;
  await page.goto(scenario.url, {
    timeout: TIMEOUT_PAGE_LOAD,
    waitUntil: "domcontentloaded",
  });
  await page.waitForSelector("#content, #wrapper", { timeout });
};

const injectUserscript = async (
  page: Page,
  mode: ScenarioMode
): Promise<void> => {
  const timeout =
    mode === "live" ? TIMEOUT_LIVE_CONTENT_READY : TIMEOUT_CONTENT_READY;
  await page.addScriptTag({
    content: `${gmShim}\n${injectAfterLoad}`,
  });
  await page.waitForSelector("#atv-douban-root", { timeout });
};

const runSubjectAssertions = async (ctx: AssertCtx): Promise<void> => {
  await assertRoot(ctx);
  await assertHero(ctx);
  await assertRating(ctx);
  await assertTVTerms(ctx);
  await assertSummaryTeaser(ctx);
  await assertInfoGrid(ctx);
  await assertAwards(ctx);
  await assertIMDb(ctx);

  await assertCast(ctx);
  await assertPhotos(ctx);
  await assertRecommendations(ctx);
  await assertComments(ctx);
  await assertStreaming(ctx);

  await assertSummaryPopover(ctx);
  await assertCommentOverlay(ctx);
  await assertInterestOrLoginModal(ctx);
  await assertSubjectDrawers(ctx);

  await assertPosterModal(ctx);
  await assertTrailerTile(ctx);
  await assertVideoModal(ctx);

  await assertStickyNav(ctx);
  await assertScrollFlash(ctx);
  assertNoScriptErrors(ctx);
  await captureScreenshots(ctx);
};

const runAssertionPhases = async (ctx: AssertCtx): Promise<void> => {
  switch (ctx.scenario.kind) {
    case "movie":
    case "tv": {
      await runSubjectAssertions(ctx);
      return;
    }
    case "movie-home": {
      await assertRoot(ctx);
      await assertMovieHomePage(ctx);
      assertNoScriptErrors(ctx);
      await captureScreenshots(ctx);
      return;
    }
    case "personage": {
      await assertRoot(ctx);
      await assertPersonagePage(ctx);
      await assertPersonagePopovers(ctx);
      assertNoScriptErrors(ctx);
      await captureScreenshots(ctx);
      return;
    }
    case "people": {
      await assertRoot(ctx);
      await assertPeoplePage(ctx);
      assertNoScriptErrors(ctx);
      await captureScreenshots(ctx);
      return;
    }
    default: {
      ctx.scenario.kind satisfies never;
    }
  }
};

const withDeadline = async <T>(
  task: Promise<T>,
  deadlineMs: number,
  onTimeout: () => void
): Promise<T> => {
  let timer: ReturnType<typeof globalThis.setTimeout> | undefined;
  // oxlint-disable-next-line promise/avoid-new
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = globalThis.setTimeout(() => {
      onTimeout();
      reject(new Error(`deadline exceeded (${deadlineMs / 1000}s)`));
    }, deadlineMs);
  });
  try {
    return await Promise.race([task, timeout]);
  } finally {
    if (timer !== undefined) {
      globalThis.clearTimeout(timer);
    }
  }
};

const runScenarioAttempt = async (
  browser: Browser,
  scenario: Scenario,
  options: RunScenarioOptions
): Promise<ScenarioReport> => {
  const start = Date.now();
  const collector = createCollector(scenario.name);
  const context = await createScenarioContext(browser, options.mode);
  if (options.mode === "fixture") {
    await installFixtureRoutes(context, scenario);
  }
  const page = await context.newPage();
  const ourErrors: string[] = [];
  collectAtvErrors(page, ourErrors);

  const deadlineMs =
    options.mode === "live" ? LIVE_DEADLINE_MS : FIXTURE_DEADLINE_MS;

  try {
    await withDeadline(
      (async () => {
        await waitForNativeContent(page, scenario, options.mode);
        await injectUserscript(page, options.mode);
        await runAssertionPhases({
          captureScreenshots: options.captureScreenshots,
          collector,
          mode: options.mode,
          ourErrors,
          page,
          scenario,
        });
      })(),
      deadlineMs,
      () => {
        void page.close().catch(() => null);
        void context.close().catch(() => null);
      }
    );

    if (collector.results.some((item) => !item.pass)) {
      const screenshotPath = await captureFailureScreenshot(
        page,
        scenario.name
      );
      if (screenshotPath) {
        collector.warn(
          "browser-policy",
          `failure screenshot saved → ${screenshotPath}`
        );
      }
    }

    return {
      elapsedMs: Date.now() - start,
      kind: scenario.kind,
      name: scenario.name,
      results: collector.results,
      warnings: collector.warnings,
    };
  } finally {
    await page.close().catch(() => null);
    await context.close().catch(() => null);
  }
};

const runScenario = async (
  browser: Browser,
  scenario: Scenario,
  options: RunScenarioOptions
): Promise<ScenarioReport> => {
  const maxAttempts = options.mode === "live" ? LIVE_MAX_RETRIES : 1;
  const start = Date.now();

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      // oxlint-disable-next-line no-await-in-loop
      return await runScenarioAttempt(browser, scenario, options);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (attempt < maxAttempts) {
        console.log(
          `  ${C.yellow}RETRY${C.reset} ${scenario.name} (${attempt}/${maxAttempts}): ${message.slice(0, 120)}`
        );
        // oxlint-disable-next-line no-await-in-loop
        await delay(1500);
        continue;
      }
      const collector = createCollector(scenario.name);
      collector.record("scenario completed without throw", false, message);
      return {
        elapsedMs: Date.now() - start,
        kind: scenario.kind,
        name: scenario.name,
        results: collector.results,
        warnings: collector.warnings,
      };
    }
  }

  const collector = createCollector(scenario.name);
  collector.record("scenario completed", false, "unreachable retry exit");
  return {
    elapsedMs: Date.now() - start,
    kind: scenario.kind,
    name: scenario.name,
    results: collector.results,
    warnings: collector.warnings,
  };
};

export { runScenario };
export type { RunScenarioOptions };
