import { assertAlbumComposer } from "./assert-album";
import { assertDoulistCreate } from "./assert-doulist-create";
import {
  ROOT_SEL,
  record,
  waitForDialogOpen,
  waitForGone,
} from "./assert-helpers";
import { TIMEOUT_CONTENT_READY, TIMEOUT_MODAL_MS } from "./constants";
import type { AssertCtx } from "./types";

const assertNoHorizontalOverflow = async (
  ctx: AssertCtx,
  label: string
): Promise<void> => {
  const metrics = await ctx.page.evaluate(() => ({
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  record(
    ctx,
    `no horizontal overflow on ${label} (${metrics.scrollWidth} <= ${metrics.clientWidth})`,
    metrics.scrollWidth <= metrics.clientWidth + 1
  );
};

const assertMovieHomePage = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;
  const mounted = await page
    .waitForSelector(`${ROOT_SEL} .atv-movie-home`, {
      timeout: TIMEOUT_CONTENT_READY,
    })
    .then(() => true)
    .catch(() => false);
  record(ctx, "movie homepage mounted", mounted);

  const posterCount = await page
    .$$(`${ROOT_SEL} .atv-movie-home a[href*="/subject/"]`)
    .then((els) => els.length);
  record(
    ctx,
    `movie homepage renders subject cards (${posterCount})`,
    posterCount > 0
  );

  await assertNoHorizontalOverflow(ctx, "desktop");

  // Exercise global search via '/' shortcut -> suggestion combobox -> Escape.
  await page.keyboard.press("/");
  const searchInput = await page
    .waitForSelector("#atv-global-search-query", {
      state: "visible",
      timeout: TIMEOUT_MODAL_MS,
    })
    .catch(() => null);
  record(ctx, "slash shortcut opens global search", searchInput !== null);

  if (searchInput) {
    await searchInput.fill("肖申克");
    const suggestion = await page
      .waitForSelector('.atv-global-search-option[role="option"]', {
        timeout: TIMEOUT_MODAL_MS,
      })
      .catch(() => null);
    const suggestionText = suggestion
      ? await suggestion.evaluate((el) => el.textContent?.trim() || "")
      : "";
    record(
      ctx,
      `search renders suggestion candidate ("${suggestionText.slice(0, 24)}")`,
      suggestionText.includes("肖申克的救赎")
    );
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  }

  // Mobile layout sanity check
  await page.setViewportSize({ height: 844, width: 390 });
  await assertNoHorizontalOverflow(ctx, "mobile 390px");
  await page.setViewportSize({ height: 900, width: 1440 });
};

const assertPersonagePage = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;
  const hero = await page
    .waitForSelector(`${ROOT_SEL} .atv-personage-hero`, {
      timeout: TIMEOUT_CONTENT_READY,
    })
    .catch(() => null);
  record(ctx, "personage hero rendered", hero !== null);

  const name = await page
    .$eval(`${ROOT_SEL} .atv-personage-hero h1`, (el) => el.textContent.trim())
    .catch(() => "");
  record(
    ctx,
    `personage name non-empty (got: "${name.slice(0, 30)}")`,
    name.includes("彼特·丁拉基")
  );

  const workCount = await page
    .$$(`${ROOT_SEL} a[href*="/subject/"]`)
    .then((els) => els.length);
  record(
    ctx,
    `personage renders filmography links (${workCount})`,
    workCount > 0
  );

  const collaboratorCount = await page
    .$$(`${ROOT_SEL} a[href*="/personage/"]`)
    .then((els) => els.length);
  record(
    ctx,
    `personage renders collaborators (${collaboratorCount})`,
    collaboratorCount > 0
  );

  const portraitBtn = await page.$(`${ROOT_SEL} .atv-personage-portrait`);
  if (portraitBtn) {
    await portraitBtn.click();
    const modal = await waitForDialogOpen(page, "atv-poster-modal");
    record(ctx, "personage portrait opens poster modal", modal !== null);
    if (modal) {
      await page.keyboard.press("Escape");
      record(
        ctx,
        "personage poster modal closes on Escape",
        await waitForGone(page, "#atv-poster-modal")
      );
    }
  }

  await assertNoHorizontalOverflow(ctx, "desktop");
};

const assertPeoplePage = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;
  const hero = await page
    .waitForSelector(`${ROOT_SEL} .atv-people-hero`, {
      timeout: TIMEOUT_CONTENT_READY,
    })
    .catch(() => null);
  record(ctx, "people hero rendered", hero !== null);

  const heading = await page
    .$eval(`${ROOT_SEL} .atv-people-hero h1`, (el) => el.textContent.trim())
    .catch(() => "");
  record(
    ctx,
    `people display name rendered (got: "${heading.slice(0, 30)}")`,
    heading.includes("测试影迷")
  );

  const signature = await page
    .$eval(`${ROOT_SEL} .atv-people-signature`, (el) => el.textContent.trim())
    .catch(() => "");
  record(
    ctx,
    `people signature rendered (got: "${signature.slice(0, 30)}")`,
    signature.includes("热爱电影与阅读")
  );

  // Exercise inline signature editor open + Escape cancel.
  const editTrigger = await page.$(
    `${ROOT_SEL} .atv-people-inline-edit-trigger`
  );
  if (editTrigger) {
    await editTrigger.click();
    const editor = await page
      .waitForSelector(`${ROOT_SEL} .atv-people-inline-editor`, {
        timeout: TIMEOUT_MODAL_MS,
      })
      .catch(() => null);
    record(ctx, "people inline signature editor opens", editor !== null);
    if (editor) {
      await page
        .waitForFunction(
          () =>
            Boolean(
              document.activeElement?.closest(".atv-people-inline-editor")
            ),
          { timeout: TIMEOUT_MODAL_MS }
        )
        .catch(() => null);
      await page.keyboard.press("Escape");
      record(
        ctx,
        "people inline signature editor closes on Escape",
        await waitForGone(page, `${ROOT_SEL} .atv-people-inline-editor`)
      );
    }
  }

  const shelfLinks = await page
    .$$(`${ROOT_SEL} a[href*="/subject/"]`)
    .then((els) => els.length);
  record(
    ctx,
    `people renders media shelf items (${shelfLinks})`,
    shelfLinks > 0
  );

  if (ctx.mode === "fixture") {
    await assertAlbumComposer(ctx);
    await assertDoulistCreate(ctx);
  }
  await assertNoHorizontalOverflow(ctx, "desktop");
};

export { assertMovieHomePage, assertPeoplePage, assertPersonagePage };
