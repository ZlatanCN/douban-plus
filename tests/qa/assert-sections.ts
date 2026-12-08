import { ROOT_SEL, record, warn } from "./assert-helpers";
import {
  EXTERNAL_URL_REGEX,
  PERSONAGE_LINK_REGEX,
  SUBJECT_LINK_REGEX,
} from "./constants";
import type { AssertCtx } from "./types";

const assertCast = async (ctx: AssertCtx): Promise<void> => {
  const { page } = ctx;
  const castCards = await page.$$(`${ROOT_SEL} .atv-cast-card`);
  record(
    ctx,
    `cast cards rendered (${castCards.length})`,
    castCards.length > 0
  );
  if (castCards.length > 0) {
    const firstCastLink = await castCards[0]
      .evaluate((el) =>
        el.tagName === "A"
          ? (el as HTMLAnchorElement).href
          : el.querySelector("a")?.getAttribute("href") || ""
      )
      .catch(() => "");
    record(
      ctx,
      `cast link points to personage page (got: "${firstCastLink.slice(0, 60)}")`,
      PERSONAGE_LINK_REGEX.test(firstCastLink)
    );
  }
};

const assertPhotos = async (ctx: AssertCtx): Promise<void> => {
  const photoTiles = await ctx.page.$$(`${ROOT_SEL} .atv-photo-tile`);
  record(
    ctx,
    `photo tiles rendered (${photoTiles.length})`,
    photoTiles.length > 0
  );
};

const assertRecommendations = async (ctx: AssertCtx): Promise<void> => {
  const recCards = await ctx.page.$$(`${ROOT_SEL} .atv-rec-card`);
  record(
    ctx,
    `recommendation cards rendered (${recCards.length})`,
    recCards.length > 0
  );
  if (recCards.length > 0) {
    const firstRecLink = await recCards[0]
      .evaluate((el) =>
        el.tagName === "A"
          ? (el as HTMLAnchorElement).href
          : el.querySelector("a")?.getAttribute("href") || ""
      )
      .catch(() => "");
    record(
      ctx,
      `rec link to subject page (got: "${firstRecLink.slice(0, 60)}")`,
      SUBJECT_LINK_REGEX.test(firstRecLink)
    );
  }
};

const assertComments = async (ctx: AssertCtx): Promise<void> => {
  const commentCards = await ctx.page.$$(`${ROOT_SEL} .atv-comment-card`);
  if (commentCards.length === 0) {
    warn(
      ctx,
      "data-missing",
      "no comment cards rendered (page may have no comments)"
    );
    return;
  }
  record(
    ctx,
    `comment cards rendered (${commentCards.length})`,
    commentCards.length > 0
  );
  const firstComment = await commentCards[0].evaluate((card) => ({
    author:
      card.querySelector(".atv-comment-author")?.textContent?.trim() || "",
    body: card.querySelector(".atv-comment-body")?.textContent?.trim() || "",
  }));
  record(
    ctx,
    `comment has author + body (author: "${firstComment.author.slice(0, 12)}")`,
    firstComment.author.length > 0 && firstComment.body.length > 0
  );
};

const evaluateStreamCard = (el: Element) => {
  const htmlEl = el as HTMLElement;
  const tag = el.tagName;
  const href = tag === "A" ? (el as HTMLAnchorElement).href : "";
  const nameEl = el.querySelector(".atv-stream-name");
  const name = nameEl?.textContent?.trim() || "";
  const isCombined = el.classList.contains("atv-stream-card-combined");
  const provider = htmlEl.dataset.provider || "";
  const label = isCombined ? provider : name;
  return { href, isCombined, label, name, provider, tag };
};

const assertStreaming = async (ctx: AssertCtx): Promise<void> => {
  const streamCards = await ctx.page.$$(`${ROOT_SEL} .atv-stream-card`);
  if (streamCards.length === 0) {
    warn(
      ctx,
      "data-missing",
      "no streaming cards — page may lack streaming sources"
    );
    return;
  }

  const cardInfos = await Promise.all(
    streamCards.map((card) => card.evaluate(evaluateStreamCard))
  );
  const allValid = cardInfos.every(
    (info) =>
      info.tag === "A" &&
      EXTERNAL_URL_REGEX.test(info.href) &&
      (info.name.length > 0 || info.isCombined)
  );
  record(ctx, `all ${streamCards.length} streaming cards valid <a>`, allValid);
};

const assertAwards = async (ctx: AssertCtx): Promise<void> => {
  const awardLabels = await ctx.page.$$(`${ROOT_SEL} .atv-info-label-award`);
  if (awardLabels.length > 0) {
    record(ctx, `awards in info grid (${awardLabels.length} rows)`, true);
  } else {
    warn(ctx, "data-missing", "no awards found in info grid");
  }
};

const assertInfoGrid = async (ctx: AssertCtx): Promise<void> => {
  const infoLabels = await ctx.page.$$(`${ROOT_SEL} .atv-info-label`);
  if (infoLabels.length === 0) {
    warn(ctx, "data-missing", "no info labels in info grid");
    return;
  }

  const labelInfos = await Promise.all(
    infoLabels.map((label) =>
      label.evaluate((el) => ({
        text: el.textContent?.trim() || "",
        value: el.nextElementSibling?.textContent?.trim() || "",
      }))
    )
  );

  for (const { text, value } of labelInfos) {
    if (text === "导演" || text === "制片国家/地区") {
      record(
        ctx,
        `info-grid ${text} (got: "${value.slice(0, 30)}")`,
        value.length > 0
      );
    }
  }
};

export {
  assertAwards,
  assertCast,
  assertComments,
  assertInfoGrid,
  assertPhotos,
  assertRecommendations,
  assertStreaming,
};
