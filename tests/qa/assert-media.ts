import {
  ROOT_SEL,
  clearOpenOverlays,
  closeIfPresent,
  fail,
  record,
  waitForDialogOpen,
  waitForGone,
  warn,
} from "./assert-helpers";
import { TIMEOUT_MODAL_MS } from "./constants";
import type { AssertCtx } from "./types";

const assertPosterModal = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;
  await clearOpenOverlays(page);

  const posterCard = await page.$(`${ROOT_SEL} .atv-poster-card`);
  if (!posterCard) {
    warn(ctx, "data-missing", "no poster card found");
    return;
  }

  const clicked = await posterCard
    .evaluate((el) => {
      el.scrollIntoView({ block: "center" });
      (el as HTMLElement).click();
    })
    .then(() => true)
    .catch(() => false);
  if (!clicked) {
    fail(ctx, "poster card click succeeds");
    return;
  }

  const modal = await waitForDialogOpen(page, "atv-poster-modal");
  if (!modal) {
    fail(ctx, "poster modal opens after click");
    return;
  }
  const modalImg = await modal.$(".atv-modal-img");
  record(ctx, "poster click opens modal with image", modalImg !== null);
  if (modalImg) {
    const loaded = await page
      .waitForFunction(
        () => {
          const img = document.querySelector<HTMLImageElement>(
            "dialog#atv-poster-modal[open] .atv-modal-img"
          );
          return Boolean(img && img.complete && img.naturalWidth > 0);
        },
        { timeout: TIMEOUT_MODAL_MS }
      )
      .then(() => true)
      .catch(() => false);
    record(ctx, "poster modal image decoded (naturalWidth > 0)", loaded);
  }

  await page.keyboard.press("Escape");
  record(
    ctx,
    "poster modal closes on Escape",
    await waitForGone(page, "#atv-poster-modal")
  );
};

const assertTrailerTile = async (ctx: AssertCtx): Promise<void> => {
  const trailerTiles = await ctx.page.$$(`${ROOT_SEL} .atv-trailer-tile`);
  if (trailerTiles.length === 0) {
    if (ctx.scenario.kind === "movie" && ctx.mode === "fixture") {
      fail(ctx, "trailer tiles rendered (0)");
    } else {
      warn(ctx, "data-missing", "no trailer tiles on this page");
    }
    return;
  }
  record(ctx, `trailer tiles rendered (${trailerTiles.length})`, true);
  const tilesWithPlay = await Promise.all(
    trailerTiles.map((tile) => tile.$(".atv-trailer-play-overlay"))
  );
  record(
    ctx,
    "each trailer tile has play button overlay",
    tilesWithPlay.every((el) => el !== null)
  );
};

const assertVideoModal = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;
  await clearOpenOverlays(page);

  const trailerTiles = await page.$$(`${ROOT_SEL} .atv-trailer-tile`);
  if (trailerTiles.length === 0) {
    return;
  }

  const clicked = await trailerTiles[0]
    .evaluate((el) => {
      el.scrollIntoView({ block: "nearest" });
      (el as HTMLElement).click();
    })
    .then(() => true)
    .catch(() => false);
  if (!clicked) {
    fail(ctx, "trailer tile click succeeds");
    return;
  }

  const overlay = await waitForDialogOpen(page, "atv-video-modal");
  if (!overlay) {
    fail(ctx, "video modal opens after trailer click");
    return;
  }
  record(ctx, "trailer click opens video modal", true);

  const videoEl = await page
    .waitForSelector("dialog#atv-video-modal[open] video", {
      timeout: TIMEOUT_MODAL_MS,
    })
    .catch(() => null);
  if (videoEl) {
    record(ctx, "video element loaded in modal overlay", true);
  } else if (ctx.mode === "fixture") {
    fail(ctx, "video element loaded in modal overlay");
  } else {
    warn(ctx, "browser-policy", "video element not loaded in live mode");
  }

  await closeIfPresent(page, "#atv-video-modal .atv-modal-close");
  const closed = await waitForGone(page, "#atv-video-modal");
  if (!closed) {
    await page.keyboard.press("Escape").catch(() => null);
  }
  record(
    ctx,
    "video modal closes cleanly",
    closed || (await waitForGone(page, "#atv-video-modal"))
  );
};

export { assertPosterModal, assertTrailerTile, assertVideoModal };
