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

const assertExpandInline = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;
  // Let HeroSummary's rAF overflow measurement hide `.atv-hero-more` on short summaries.
  await page.evaluate(
    `new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))`
  );
  const moreBtn = await page.$(`${ROOT_SEL} .atv-hero-more`);
  const isVisible = moreBtn
    ? await moreBtn.isVisible().catch(() => false)
    : false;
  if (!isVisible) {
    if (ctx.mode === "fixture" && ctx.scenario.kind === "movie") {
      fail(ctx, "inline expand button visible on long movie summary");
    } else {
      warn(
        ctx,
        "data-missing",
        "inline expand btn hidden — summary fits without clamping"
      );
    }
    return;
  }

  const beforeExpand = await page.evaluate(() => {
    const teaser = document.querySelector("#atv-douban-root .atv-hero-teaser");
    return {
      clamped: teaser?.classList.contains("is-clamped"),
      scrollY: window.scrollY,
    };
  });
  const clicked = await page
    .click(`${ROOT_SEL} .atv-hero-more`, {
      force: true,
      timeout: TIMEOUT_MODAL_MS,
    })
    .then(() => true)
    .catch(() => false);
  if (!clicked) {
    fail(ctx, "inline expand button clickable");
    return;
  }
  const expanded = await page
    .waitForFunction(
      () =>
        document
          .querySelector("#atv-douban-root .atv-hero-teaser")
          ?.classList.contains("is-clamped") === false,
      { timeout: TIMEOUT_MODAL_MS }
    )
    .then(() => true)
    .catch(() => false);
  const afterExpand = await page.evaluate(() => {
    const teaser = document.querySelector("#atv-douban-root .atv-hero-teaser");
    return {
      clamped: teaser?.classList.contains("is-clamped"),
      scrollY: window.scrollY,
    };
  });
  record(
    ctx,
    `展开 expands inline (clamped ${beforeExpand.clamped}→${afterExpand.clamped}, no scroll jump)`,
    expanded &&
      beforeExpand.clamped === true &&
      afterExpand.clamped === false &&
      Math.abs(afterExpand.scrollY - beforeExpand.scrollY) < 50
  );
};

const assertCommentOverlay = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;
  await clearOpenOverlays(page);

  const overflowCard = await page.$(
    `${ROOT_SEL} .atv-comment-card.has-overflow`
  );
  if (!overflowCard) {
    warn(ctx, "data-missing", "no overflow comment card to open overlay");
    return;
  }

  const expandBtn = await overflowCard.$(".atv-comment-expand");
  if (!expandBtn) {
    fail(ctx, "expand button visible on overflow card");
    return;
  }
  record(ctx, "expand button present on overflow card", true);

  const bodyText = await overflowCard
    .$eval(".atv-comment-body", (el) => (el.textContent || "").trim())
    .catch(() => "");

  await expandBtn.click();
  const overlay = await waitForDialogOpen(page, "atv-comment-overlay");
  if (!overlay) {
    fail(ctx, "comment overlay opens on expand button click");
    return;
  }
  record(ctx, "comment overlay opens on expand button click", true);

  const overlayText = await overlay
    .$eval(".atv-comment-overlay-body", (el) => (el.textContent || "").trim())
    .catch(() => "");
  record(
    ctx,
    `overlay body text non-empty (len:${overlayText.length})`,
    overlayText.length > 0 && overlayText.length >= bodyText.length
  );

  const closeStructure = await overlay.evaluate((el) => {
    const inner = el.querySelector(".atv-comment-overlay-inner");
    const closeBtn = inner?.querySelector(".atv-comment-overlay-close");
    return {
      directGenericClose: Boolean(
        el.querySelector(":scope > .atv-modal-close")
      ),
      inSurface: Boolean(closeBtn && inner?.contains(closeBtn)),
    };
  });
  record(
    ctx,
    "comment overlay close button is inside surface",
    closeStructure.inSurface && !closeStructure.directGenericClose
  );

  const voteBtn = await overlay.$(".atv-comment-overlay-votes");
  record(ctx, "vote button present in comment overlay", voteBtn !== null);

  await closeIfPresent(page, "#atv-comment-overlay .atv-comment-overlay-close");
  record(
    ctx,
    "comment overlay closes on X button click",
    await waitForGone(page, "#atv-comment-overlay")
  );

  const bodyOverflow = await page.evaluate(() => document.body.style.overflow);
  record(
    ctx,
    "body overflow restored after overlay close",
    bodyOverflow === "" || bodyOverflow === "visible"
  );
};

const assertInterestOrLoginModal = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;
  await clearOpenOverlays(page);

  const primaryBtn = await page.$(`${ROOT_SEL} .atv-btn-primary`);
  if (!primaryBtn) {
    warn(ctx, "data-missing", "no primary action button for interest modal");
    return;
  }
  record(ctx, "primary action button present", true);

  await primaryBtn.click();
  const openedId = await page
    .waitForFunction(
      () => {
        if (document.querySelector("dialog#atv-interest-modal[open]")) {
          return "atv-interest-modal";
        }
        if (document.querySelector("dialog#atv-login-modal[open]")) {
          return "atv-login-modal";
        }
        return null;
      },
      { timeout: TIMEOUT_MODAL_MS }
    )
    .then((handle) => handle.jsonValue())
    .catch(() => null);

  if (openedId === "atv-login-modal") {
    record(ctx, "login modal opens for account-gated action", true);
    await closeIfPresent(page, "#atv-login-modal .atv-login-modal-close");
    record(
      ctx,
      "login modal closes cleanly",
      await waitForGone(page, "#atv-login-modal")
    );
    return;
  }

  if (openedId !== "atv-interest-modal") {
    fail(ctx, "primary action opens interest or login modal");
    return;
  }

  record(ctx, "interest modal opens", true);
  const modal = await page.$("dialog#atv-interest-modal[open]");
  if (modal) {
    const closeStructure = await modal.evaluate((el) => ({
      headerClose: Boolean(
        el.querySelector(
          ".atv-interest-modal-header > .atv-interest-modal-close"
        )
      ),
      totalCloseButtons: el.querySelectorAll(
        ".atv-interest-modal-close, .atv-modal-close"
      ).length,
    }));
    record(
      ctx,
      "interest modal has exactly one header close button",
      closeStructure.headerClose && closeStructure.totalCloseButtons === 1
    );

    const textarea = await modal.$("#atv-interest-modal-comment");
    if (textarea) {
      await textarea.fill("测试短评");
      const val = await textarea.evaluate(
        (el) => (el as HTMLTextAreaElement).value
      );
      record(ctx, "interest modal textarea fill works", val === "测试短评");
    }
  }

  await page.keyboard.press("Escape");
  record(
    ctx,
    "interest modal closes on Escape",
    await waitForGone(page, "#atv-interest-modal")
  );
};

const assertSubjectDrawers = async (ctx: AssertCtx): Promise<void> => {
  if (ctx.mode !== "fixture") {
    return;
  }
  const { page } = ctx;
  await clearOpenOverlays(page);

  const commentsMore = await page.$(
    `${ROOT_SEL} #atv-comments a[aria-haspopup="dialog"]`
  );
  if (commentsMore) {
    await commentsMore.click();
    const drawer = await waitForDialogOpen(page, "atv-comments-drawer");
    record(ctx, "comments drawer opens from section link", drawer !== null);
    if (drawer) {
      const hasRows = await page
        .waitForSelector(
          "#atv-comments-drawer .atv-comments-drawer-row, #atv-comments-drawer .atv-drawer-empty",
          { timeout: TIMEOUT_MODAL_MS }
        )
        .then(() => true)
        .catch(() => false);
      record(ctx, "comments drawer loads rows", hasRows);
      await page.keyboard.press("Escape");
      record(
        ctx,
        "comments drawer closes on Escape",
        await waitForGone(page, "#atv-comments-drawer")
      );
    }
  }

  const reviewsMore = await page.$(
    `${ROOT_SEL} #atv-reviews a[aria-haspopup="dialog"]`
  );
  if (reviewsMore) {
    await reviewsMore.click();
    const drawer = await waitForDialogOpen(page, "atv-reviews-drawer");
    record(ctx, "reviews drawer opens from section link", drawer !== null);
    if (drawer) {
      const hasRows = await page
        .waitForSelector(
          "#atv-reviews-drawer .atv-reviews-drawer-row, #atv-reviews-drawer .atv-drawer-empty",
          { timeout: TIMEOUT_MODAL_MS }
        )
        .then(() => true)
        .catch(() => false);
      record(ctx, "reviews drawer loads rows", hasRows);
      await page.keyboard.press("Escape");
      record(
        ctx,
        "reviews drawer closes on Escape",
        await waitForGone(page, "#atv-reviews-drawer")
      );
    }
  }
};

export {
  assertCommentOverlay,
  assertExpandInline,
  assertInterestOrLoginModal,
  assertSubjectDrawers,
};
