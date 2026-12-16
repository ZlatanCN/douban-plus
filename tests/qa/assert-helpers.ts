import type { Page } from "playwright";

import { TIMEOUT_MODAL_MS } from "./constants";
import type { AssertCtx, WarningCategory } from "./types";

const ROOT_SEL = "#atv-douban-root";

const OPEN_OVERLAY_SELECTORS = [
  "#atv-comment-overlay",
  "#atv-comments-drawer",
  "#atv-reviews-drawer",
  "#atv-interest-modal",
  "#atv-login-modal",
  "#atv-review-modal",
  "#atv-poster-modal",
  "#atv-video-modal",
] as const;

const record = (
  ctx: AssertCtx,
  name: string,
  pass: boolean,
  detail = ""
): void => {
  ctx.collector.record(name, pass, detail);
};

const fail = (ctx: AssertCtx, name: string, detail = ""): void => {
  ctx.collector.record(name, false, detail);
};

const warn = (
  ctx: AssertCtx,
  category: WarningCategory,
  name: string,
  detail = ""
): void => {
  ctx.collector.warn(category, name, detail);
};

const waitForDialogOpen = (
  page: Page,
  id: string,
  timeout = TIMEOUT_MODAL_MS
) =>
  page
    .waitForSelector(`dialog#${id}[open]`, { state: "visible", timeout })
    .catch(() => null);

const waitForGone = async (
  page: Page,
  selector: string,
  timeout = TIMEOUT_MODAL_MS
): Promise<boolean> => {
  try {
    await page.waitForFunction(
      (sel) => !document.querySelector(sel),
      selector,
      { timeout }
    );
    return true;
  } catch {
    return false;
  }
};

const closeIfPresent = async (page: Page, selector: string): Promise<void> => {
  const el = await page.$(selector);
  if (!el) {
    return;
  }
  await el.click().catch(() => null);
};

const clearOpenOverlays = async (page: Page): Promise<void> => {
  const hasAny = await page.evaluate(
    (selectors) =>
      selectors.some((sel) => Boolean(document.querySelector(sel))),
    [...OPEN_OVERLAY_SELECTORS]
  );
  if (!hasAny) {
    return;
  }
  await page.keyboard.press("Escape").catch(() => null);
  await Promise.all(
    OPEN_OVERLAY_SELECTORS.map((selector) => waitForGone(page, selector))
  );
};

const clearExternalDoubanOverlays = async (page: Page): Promise<void> => {
  await page.evaluate(`(() => {
    const root = document.querySelector("#atv-douban-root");
    for (const el of document.body.querySelectorAll(
      ".account_pop, .account-pop, .account-form, .login-modal, .dui-dialog, .ui-dialog"
    )) {
      if (el !== root && !root?.contains(el)) {
        el.remove();
      }
    }
    document.documentElement.style.overflow = "";
    document.body.style.overflow = "";
  })()`);
};

export {
  ROOT_SEL,
  clearExternalDoubanOverlays,
  clearOpenOverlays,
  closeIfPresent,
  fail,
  record,
  waitForDialogOpen,
  waitForGone,
  warn,
};
