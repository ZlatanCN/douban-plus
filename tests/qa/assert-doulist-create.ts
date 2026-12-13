import { record } from "./assert-helpers";
import { STUB_PNG } from "./fixtures";
import type { AssertCtx } from "./types";

const assertDoulistCreate = async (ctx: AssertCtx) => {
  const { page } = ctx;
  const start = page.url();
  const tabs = page.context().pages().length;
  await page
    .context()
    .addCookies([{ name: "ck", value: "fixture", url: start }]);
  const posts: string[] = [];
  const detail = Promise.withResolvers<boolean>();
  const gate = Promise.withResolvers<boolean>();
  await page.route("**/doulist/new", async (route) => {
    const req = route.request();
    posts.push(req.postDataBuffer()?.toString("utf-8") ?? "");
    if (posts.length === 1) {
      await gate.promise;
      await route.fulfill({ json: { r: 1, msg: "名称重复" } });
      return;
    }
    await route.fulfill({ json: { r: 0, data: "/doulist/838383/" } });
  });
  await page.route("**/doulist/838383/", (route) =>
    detail.promise.then(() =>
      route.fulfill({
        body: "<h1><span>新片单</span></h1>",
        contentType: "text/html",
      })
    )
  );
  const trigger = page.locator('.atv-people-actions button[aria-label="新建"]');
  await trigger.click();
  await page.getByRole("menuitem", { name: "创建豆列" }).click();
  const modal = page.locator("#atv-doulist-create");
  const title = modal.getByLabel("豆列名称", { exact: true });
  await title.fill("2026");
  await modal.getByLabel("简介").fill("想看的电影");
  await modal.locator('input[type="file"]').setInputFiles({
    name: "cover.png",
    buffer: STUB_PNG,
    mimeType: "image/png",
  });
  const picker = modal.getByRole("button", { name: "选择分类" });
  await picker.click();
  const custom = modal.getByLabel("自定义分类");
  await custom.fill("电影abcde");
  await custom.press("Enter");
  await modal.getByText("仅限中文", { exact: false }).waitFor();
  await custom.fill("电影，电影,山野2026");
  await custom.press("Enter");
  await modal.getByRole("button", { name: "旅行", exact: true }).click();
  await modal.getByRole("button", { name: "读书", exact: true }).click();
  record(
    ctx,
    "doulist validates weighted custom tags and deduplicates to four",
    await modal.getByRole("button", { name: "音乐", exact: true }).isDisabled()
  );
  await page.keyboard.press("Escape");
  await modal.getByLabel("浏览权限").selectOption("true");
  await modal.getByRole("button", { name: "取消" }).click();
  await page.getByRole("button", { name: "继续编辑" }).click();
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "豆列名称"
  );
  const submit = modal.locator('button[type="submit"]');
  await submit.click();
  await submit.locator(".atv-loading-spinner").waitFor();
  const hidden = await submit
    .locator(".atv-busy-btn-label")
    .evaluate((el) => getComputedStyle(el).opacity === "0");
  await page.keyboard.press("Escape");
  record(
    ctx,
    "doulist submission shows only a spinner and blocks dismissal",
    hidden && (await submit.isDisabled()) && (await modal.isVisible())
  );
  gate.resolve(true);
  await modal.getByText("名称重复").waitFor();
  record(
    ctx,
    "doulist retry retains name and private setting",
    (await title.inputValue()) === "2026" &&
      (await modal.getByLabel("浏览权限").inputValue()) === "true"
  );
  await submit.click();
  await modal.waitFor({ state: "detached" });
  await page.getByText("豆列已创建", { exact: true }).first().waitFor();
  record(
    ctx,
    "doulist native multipart cover, tags, privacy and retry",
    posts.length === 2 &&
      posts.every(
        (body) =>
          body.includes('filename="image.png"') &&
          body.includes("image/png") &&
          body.includes('name="dl_private"\r\n\r\ntrue') &&
          body.includes("想看的电影") &&
          body.match(/name="dl_tags"/gu)?.length === 4
      )
  );
  record(
    ctx,
    "doulist closes before detail response",
    (await page.locator(".atv-people-folio-title").first().textContent()) ===
      "2026"
  );
  detail.resolve(true);
  await page
    .locator(".atv-people-folio-title")
    .first()
    .filter({ hasText: "新片单" })
    .waitFor();
  record(
    ctx,
    "doulist closes, notifies and prepends server title",
    (await page.locator(".atv-people-folio-title").first().textContent()) ===
      "新片单"
  );
  const plus = page.locator(
    '#atv-people-doulist button[aria-label="创建豆列"]'
  );
  await page.setViewportSize({ width: 375, height: 670 });
  await plus.click();
  await title.fill("保留草稿");
  record(
    ctx,
    "narrow doulist editor fits viewport",
    await modal
      .locator("fieldset")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1)
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "放弃创建", exact: true }).click();
  await modal.waitFor({ state: "detached" });
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "创建豆列"
  );
  record(
    ctx,
    "doulist restores focus without changing page or opening tabs",
    page.url() === start && page.context().pages().length === tabs
  );
  await page.setViewportSize({ width: 1440, height: 900 });
};
export { assertDoulistCreate };
