import { record } from "./assert-helpers";
import { TIMEOUT_CONTENT_READY } from "./constants";
import type { AssertCtx } from "./types";

/**
 * Scroll flash regression test.
 *
 * Verifies the hero stacking context (`isolation: isolate`, `.atv-hero-bg`
 * z-index below `.atv-hero-vignette`) and absence of `will-change` on
 * `.atv-hero-still` after a rapid programmatic scroll sweep back to top.
 */
const assertScrollFlash = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;

  // Sweep down then rapidly back up inside the browser's own rAF loop.
  // Use string evaluation so tsx/esbuild keepNames never injects `__name`.
  await page.evaluate(`new Promise((resolve) => {
    const maxScroll = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight
    );
    window.scrollTo(0, Math.min(1800, maxScroll));
    let steps = 12;
    function tick() {
      if (steps <= 0 || window.scrollY <= 0) {
        window.scrollTo(0, 0);
        requestAnimationFrame(() => resolve());
        return;
      }
      window.scrollBy(0, -160);
      steps -= 1;
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  })`);

  const stackingOk = await page.evaluate(() => {
    const hero = document.querySelector(".atv-hero");
    const bg = document.querySelector(".atv-hero-bg");
    const vignette = document.querySelector(".atv-hero-vignette");

    if (!hero || !bg || !vignette) {
      return { ok: false, reason: "missing hero elements" };
    }

    const heroCS = getComputedStyle(hero);
    const bgCS = getComputedStyle(bg);
    const vignetteCS = getComputedStyle(vignette);

    if (heroCS.isolation !== "isolate") {
      return { ok: false, reason: "hero isolation not set" };
    }

    const bgZ = Math.trunc(Number(bgCS.zIndex));
    const vZ = Math.trunc(Number(vignetteCS.zIndex));
    if (bgZ >= vZ) {
      return {
        ok: false,
        reason: `bg z-index (${bgZ}) not below vignette (${vZ})`,
      };
    }

    return { ok: true, reason: "stacking order correct" };
  });

  record(
    ctx,
    `hero stacking after rapid scroll-up: ${stackingOk.reason}`,
    stackingOk.ok
  );

  const willChangeOk = await page.evaluate(() => {
    const stills = document.querySelectorAll<HTMLElement>(".atv-hero-still");
    for (const el of stills) {
      const wc = getComputedStyle(el).willChange;
      if (wc && wc !== "auto") {
        return {
          ok: false,
          reason: `will-change: ${wc} on .atv-hero-still`,
        };
      }
    }
    return { ok: true, reason: "will-change absent on stills" };
  });

  record(
    ctx,
    `hero still will-change check: ${willChangeOk.reason}`,
    willChangeOk.ok
  );

  await page.evaluate(() => window.scrollTo(0, 0));
  await page
    .waitForFunction(() => window.scrollY === 0, {
      timeout: TIMEOUT_CONTENT_READY,
    })
    .catch(() => null);
};

export { assertScrollFlash };
