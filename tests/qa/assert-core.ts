import { ROOT_SEL, record, warn } from "./assert-helpers";
import {
  IMDB_LINK_REGEX,
  SCROLL_TEST_POSITION,
  STICKY_NAV_HIDDEN_REGEX,
  STICKY_NAV_MIN_OPACITY,
  TIMEOUT_CONTENT_READY,
  TIMEOUT_LIVE_CONTENT_READY,
  TV_EPISODE_REGEX,
} from "./constants";
import type { AssertCtx } from "./types";

const contentTimeout = (ctx: AssertCtx): number =>
  ctx.mode === "live" ? TIMEOUT_LIVE_CONTENT_READY : TIMEOUT_CONTENT_READY;

const assertRoot = async (ctx: AssertCtx): Promise<void> => {
  const ok = await ctx.page
    .waitForSelector(ROOT_SEL, { timeout: contentTimeout(ctx) })
    .then(() => true)
    .catch(() => false);
  record(ctx, "root #atv-douban-root injected", ok);
};

const assertHero = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;
  const hasHero = (await page.$(`${ROOT_SEL} .atv-hero`)) !== null;
  record(ctx, "hero section rendered", hasHero);

  const heroStill = await page
    .waitForSelector(`${ROOT_SEL} .atv-hero-still.is-loaded`, {
      timeout: contentTimeout(ctx),
    })
    .catch(() => null);
  record(ctx, "hero bg image loaded", heroStill !== null);

  const titleText = await page
    .$eval(`${ROOT_SEL} .atv-hero-title`, (el) => el.textContent.trim())
    .catch(() => "");
  record(
    ctx,
    `hero title non-empty (got: "${titleText.slice(0, 40)}")`,
    titleText.length > 0
  );
};

const assertRating = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;
  const panel = await page.$(`${ROOT_SEL} .atv-rating-panel`);
  if (!panel) {
    record(ctx, "rating panel present", false);
    return;
  }
  const scoreEl = await page.$(`${ROOT_SEL} .atv-rating-panel-score`);
  const emptyEl = await page.$(`${ROOT_SEL} .atv-rating-empty`);

  const found = scoreEl || emptyEl;
  const text = found
    ? await found.evaluate((el) => el.textContent.trim()).catch(() => "")
    : "";
  record(
    ctx,
    `rating panel rendered (got: "${text.slice(0, 20)}")`,
    found !== null
  );
};

const assertIMDb = async (ctx: AssertCtx): Promise<void> => {
  const imdbLink = await ctx.page
    .$eval(
      `${ROOT_SEL} a[href*="imdb.com"]`,
      (anchor) => (anchor as HTMLAnchorElement).href
    )
    .catch(() => null);
  if (imdbLink) {
    record(
      ctx,
      `IMDb link present (${imdbLink.slice(0, 50)})`,
      IMDB_LINK_REGEX.test(imdbLink)
    );
  } else {
    warn(ctx, "data-missing", "no IMDb link found");
  }
};

const assertNoScriptErrors = (ctx: AssertCtx): void => {
  record(
    ctx,
    `no script-originated errors (count: ${ctx.ourErrors.length})`,
    ctx.ourErrors.length === 0,
    ctx.ourErrors.slice(0, 2).join(" | ")
  );
};

const assertSummaryTeaser = async (ctx: AssertCtx): Promise<void> => {
  const teaserText = await ctx.page
    .$eval(`${ROOT_SEL} .atv-hero-teaser`, (el) => el.textContent?.trim() || "")
    .catch(() => "");
  record(
    ctx,
    `summary teaser non-empty (len:${teaserText.length})`,
    teaserText.length > 0
  );
};

const assertStickyNav = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;
  const timeout = contentTimeout(ctx);
  await page.evaluate(
    (scrollPos) => window.scrollTo(0, scrollPos),
    SCROLL_TEST_POSITION
  );
  const becameVisible = await page
    .waitForFunction(
      (minOpacity) => {
        const nav = document.querySelector(".atv-stickynav");
        if (!nav) {
          return false;
        }
        const cs = getComputedStyle(nav);
        const rect = nav.getBoundingClientRect();
        return (
          cs.position === "fixed" &&
          Math.round(rect.top) <= 2 &&
          Number(cs.opacity) > minOpacity
        );
      },
      STICKY_NAV_MIN_OPACITY,
      { timeout }
    )
    .then(() => true)
    .catch(() => false);

  const navState = await page.evaluate(() => {
    const nav = document.querySelector(".atv-stickynav");
    if (!nav) {
      return null;
    }
    const cs = getComputedStyle(nav);
    const rect = nav.getBoundingClientRect();
    const titleEl = nav.querySelector(".atv-stickynav-title");
    const titleCs = titleEl ? getComputedStyle(titleEl) : null;
    return {
      opacity: Number(cs.opacity),
      position: cs.position,
      rectTop: Math.round(rect.top),
      title: titleEl?.textContent?.trim() || "",
      titleColor: titleCs?.color || "",
      titleVisible: titleCs
        ? titleCs.visibility === "visible" && Number(titleCs.opacity || "1") > 0
        : false,
    };
  });
  if (navState) {
    record(
      ctx,
      `sticky nav fixed at top after scroll (pos:${navState.position}, top:${navState.rectTop}px, opacity:${navState.opacity})`,
      becameVisible &&
        navState.position === "fixed" &&
        Math.abs(navState.rectTop) <= 2 &&
        navState.opacity > STICKY_NAV_MIN_OPACITY
    );
    record(
      ctx,
      `sticky nav title visible (text:"${navState.title.slice(0, 12)}")`,
      navState.title.length > 0 &&
        navState.titleVisible &&
        !STICKY_NAV_HIDDEN_REGEX.test(navState.titleColor)
    );
  } else {
    record(ctx, "sticky nav exists", false, "nav element not found");
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page
    .waitForFunction(() => window.scrollY === 0, { timeout })
    .catch(() => null);
};

const assertTVTerms = async (ctx: AssertCtx): Promise<void> => {
  const { page, scenario } = ctx;
  if (scenario.kind === "tv") {
    const heroMeta = await page
      .$eval(`${ROOT_SEL} .atv-hero-meta`, (el) => el.textContent || "")
      .catch(() => "");
    record(
      ctx,
      `TV hero meta contains 集/季 (got: "${heroMeta.slice(0, 80)}")`,
      TV_EPISODE_REGEX.test(heroMeta)
    );
    return;
  }

  // Scope movie TV-term guard to structured metadata (hero meta + info grid),
  // never user comments or recommendations that legitimately mention TV shows.
  const structuredMeta = await page.evaluate(() => {
    const heroMeta =
      document.querySelector("#atv-douban-root .atv-hero-meta")?.textContent ||
      "";
    const labels = [
      ...document.querySelectorAll("#atv-douban-root .atv-info-label"),
    ]
      .map((el) => el.textContent?.trim() || "")
      .join(" ");
    return `${heroMeta} ${labels}`;
  });
  record(
    ctx,
    "no TV terms (集/季) in movie metadata",
    !TV_EPISODE_REGEX.test(structuredMeta),
    structuredMeta.slice(0, 100)
  );
};

export {
  assertHero,
  assertIMDb,
  assertNoScriptErrors,
  assertRating,
  assertRoot,
  assertStickyNav,
  assertSummaryTeaser,
  assertTVTerms,
};
