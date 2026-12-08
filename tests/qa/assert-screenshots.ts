import { existsSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import path from "node:path";

import type { Page } from "playwright";

import {
  clearExternalDoubanOverlays,
  clearOpenOverlays,
  record,
} from "./assert-helpers";
import {
  FAILURE_SCREENSHOT_DIR,
  SCREENSHOT_DIR,
  TIMEOUT_CONTENT_READY,
} from "./constants";
import type { AssertCtx, Scenario } from "./types";

const SCREENSHOT_SUFFIXES = ["full", "hero", "mobile"] as const;

const parseScreenshotName = (
  fileName: string
): { scenarioName: string; suffix: string } | null => {
  if (!fileName.endsWith(".png")) {
    return null;
  }

  for (const suffix of SCREENSHOT_SUFFIXES) {
    const tail = `-${suffix}.png`;
    if (fileName.endsWith(tail)) {
      return {
        scenarioName: fileName.slice(0, -tail.length),
        suffix,
      };
    }
  }

  return null;
};

const cleanupStaleScreenshots = (scenarios: Scenario[]): void => {
  if (!existsSync(SCREENSHOT_DIR)) {
    return;
  }
  const currentScenarios = new Set(scenarios.map((scenario) => scenario.name));

  for (const fileName of readdirSync(SCREENSHOT_DIR)) {
    const parsed = parseScreenshotName(fileName);
    if (!parsed || currentScenarios.has(parsed.scenarioName)) {
      continue;
    }
    unlinkSync(path.join(SCREENSHOT_DIR, fileName));
  }
};

const resetViewportToTop = async (
  page: Page,
  viewport: { height: number; width: number }
): Promise<void> => {
  await page.setViewportSize(viewport);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page
    .waitForFunction(
      ({ height, width }) =>
        window.scrollY === 0 &&
        document.documentElement.clientWidth === width &&
        window.innerHeight === height,
      viewport,
      { timeout: TIMEOUT_CONTENT_READY }
    )
    .catch(() => null);
};

const captureFailureScreenshot = async (
  page: Page,
  scenarioName: string
): Promise<string | null> => {
  try {
    mkdirSync(FAILURE_SCREENSHOT_DIR, { recursive: true });
    const target = path.join(
      FAILURE_SCREENSHOT_DIR,
      `${scenarioName}-fail.png`
    );
    await page.screenshot({ fullPage: false, path: target });
    return target;
  } catch {
    return null;
  }
};

const captureScreenshots = async (ctx: AssertCtx): Promise<void> => {
  if (!ctx.captureScreenshots) {
    return;
  }
  const { page, scenario } = ctx;
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await clearOpenOverlays(page);
  await clearExternalDoubanOverlays(page);
  await resetViewportToTop(page, { height: 900, width: 1440 });

  const screenshotScrollY = await page.evaluate(() => window.scrollY);
  record(
    ctx,
    `screenshots start at top (scrollY=${screenshotScrollY})`,
    screenshotScrollY === 0
  );

  await page.screenshot({
    fullPage: false,
    path: path.join(SCREENSHOT_DIR, `${scenario.name}-hero.png`),
  });
  await page.screenshot({
    fullPage: true,
    path: path.join(SCREENSHOT_DIR, `${scenario.name}-full.png`),
  });

  await resetViewportToTop(page, { height: 844, width: 390 });
  await page.screenshot({
    fullPage: true,
    path: path.join(SCREENSHOT_DIR, `${scenario.name}-mobile.png`),
  });
};

export {
  captureFailureScreenshot,
  captureScreenshots,
  cleanupStaleScreenshots,
};
