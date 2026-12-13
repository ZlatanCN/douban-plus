import { record } from "./assert-helpers";
import { STUB_PNG } from "./fixtures";
import type { AssertCtx } from "./types";

const form = `<script>var UPLOAD_URL='/photos/mock-upload', UPLOAD_AUTH_TOKEN='fixture', ALBUM_ID=0, AUTOSAVE_URL='/photos/mock-draft';</script>
<form method="post" id="uploader-form" action="/photos/album/91/">
<input type="hidden" name="ck" value="fixture"><div id="photo-upload"></div>
<label><input type="radio" name="album" value="91">春天</label>
<div id="new_album"><input name="album_name"><textarea name="album_intro"></textarea>
<div id="album-channel"></div><input type="hidden" name="author_tags"><input type="hidden" name="author_tags_clone">
<label><input type="radio" name="order" value="False" checked>按上传时间倒序排列</label><label><input type="radio" name="order" value="True">按上传时间顺序排列</label>
<label><input type="radio" name="privacy" value="P" checked>所有人可见</label><label><input type="radio" name="privacy" value="X">仅自己可见</label>
<input type="checkbox" name="reply_limit"><input type="checkbox" name="is_original"></div>
<input type="checkbox" name="need_watermark"></form><script type="text/html" id="pic-slot-edit"><li data-pid="$pid"><textarea name="description-$pid"></textarea><input name="tags-$pid" class="field-photo-tags" type="hidden"><a class="lnk-uploader-delete" data-delete-url="/photos/mock-delete/$pid"></a></li></script>
<div class="copyright-statement"><p>离线声明正文</p></div>`;

const assertAlbumComposer = async (ctx: AssertCtx) => {
  const { page } = ctx;
  const start = page.url();
  const tabs = page.context().pages().length;
  let uploads = 0;
  let saves = 0;
  let lastBody = new URLSearchParams();
  await page.route(
    "https://m.douban.com/rexxar/api/v2/global_tag/**",
    (route) =>
      route.fulfill({
        headers: { "access-control-allow-origin": "*" },
        json: { tags: [{ name: "摄影" }, { name: "旅行" }] },
      })
  );
  await page.route("**/photos/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/photos/album/upload") {
      await route.fulfill({ body: form, contentType: "text/html" });
      return;
    }
    if (path === "/photos/mock-upload") {
      uploads += 1;
      await route.fulfill({ json: { id: uploads, r: 0 } });
      return;
    }
    if (path === "/photos/album/91/") {
      saves += 1;
      lastBody = new URLSearchParams(route.request().postData() ?? "");
      if (saves === 1) {
        await route.fulfill({ json: { r: 1, msg: "相册保存失败" } });
        return;
      }
      await route.fulfill({ json: { r: 0 } });
      return;
    }
    await route.fulfill({ json: { r: 0 } });
  });
  const create = page.locator('.atv-people-actions button[aria-label="新建"]');
  const open = async () => {
    await create.click();
    await page.getByRole("menuitem", { name: "发照片 / 相册" }).click();
  };
  await open();
  const modal = page.locator("#atv-album-modal");
  const title = modal.getByLabel("相册名称", { exact: true });
  await title.fill("沿");
  const focused = () =>
    page.evaluate(async () => {
      const { promise, resolve } = Promise.withResolvers<number>();
      requestAnimationFrame(() => requestAnimationFrame(resolve));
      await promise;
      return document.activeElement?.getAttribute("aria-label");
    });
  record(
    ctx,
    "album editing retains keyboard focus",
    (await focused()) === "相册名称"
  );
  await title.fill("沿海");
  const statement = modal.getByRole("button", { name: "《豆瓣原创相册声明》" });
  await statement.click();
  record(
    ctx,
    "album statement expands inline without granting consent",
    (await modal
      .locator(".atv-album-settings")
      .getByText("离线声明正文")
      .isVisible()) && !(await modal.getByLabel("原创内容").isChecked())
  );
  await statement.click();
  await modal.locator('input[type="file"]').setInputFiles(
    ["a.png", "b.png"].map((name) => ({
      name,
      mimeType: "image/png",
      buffer: STUB_PNG,
    }))
  );
  const caption = modal.getByLabel("照片描述", { exact: true });
  await caption.fill("海边");

  await modal.getByLabel("编辑照片标签").click();
  await modal.getByLabel("输入标签").fill("秋天");
  await page.keyboard.press("Enter");
  record(ctx, "tag entry keeps focus", (await focused()) === "输入标签");
  await page.keyboard.press("Escape");
  await modal.getByRole("button", { name: "投递频道" }).click();
  await modal.getByRole("button", { name: "摄影", exact: true }).click();
  record(
    ctx,
    "channel picker stays open after selection",
    (await focused()) === "搜索频道"
  );
  await modal.getByRole("button", { name: "旅行", exact: true }).click();
  await modal.getByLabel("移除频道：摄影").click();
  record(ctx, "channel removal keeps focus", (await focused()) === "搜索频道");
  await page.keyboard.press("Escape");
  const thumbnails = modal.locator(".atv-album-thumb");
  await thumbnails
    .first()
    .dragTo(thumbnails.last(), { targetPosition: { x: 45, y: 24 } });
  const desktop = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  await modal.getByLabel("编辑照片标签").click();
  const visible = await modal
    .locator(".atv-people-picker")
    .evaluate((panel) => {
      const box = panel.getBoundingClientRect();
      return (
        box.left >= 0 &&
        box.right <= innerWidth &&
        box.bottom <= innerHeight &&
        box.top >= 0
      );
    });
  record(
    ctx,
    "album narrow layout and tag picker stay within viewport",
    visible &&
      (await modal
        .locator(".atv-album-body")
        .evaluate((el) => el.scrollWidth <= el.clientWidth))
  );
  await page.keyboard.press("Escape");
  if (desktop) {
    await page.setViewportSize(desktop);
  }
  await modal.getByLabel("关闭发照片").click();
  const confirmation = page.locator(
    "#atv-album-confirm .atv-draft-confirmation"
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await confirmation.waitFor();
  record(
    ctx,
    "draft confirmation is centered and fits on narrow screens",
    await confirmation.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return (
        Math.abs(rect.left + rect.right - innerWidth) < 2 &&
        rect.left >= 12 &&
        el.scrollWidth <= el.clientWidth
      );
    })
  );
  await confirmation.getByRole("button", { name: "继续编辑" }).click();
  if (desktop) {
    await page.setViewportSize(desktop);
  }
  await modal.getByLabel("关闭发照片").click();
  await confirmation.getByRole("button", { name: "保留草稿" }).click();
  await open();
  record(
    ctx,
    "album draft survives closing and sorting",
    (await caption.inputValue()) === "海边" &&
      (await title.inputValue()) === "沿海"
  );
  const save = modal.getByRole("button", { name: "保存", exact: true });
  await save.click();
  await modal.getByText("相册保存失败").waitFor();
  record(
    ctx,
    "album save failure preserves caption",
    (await caption.inputValue()) === "海边"
  );
  await save.click();
  await modal.getByRole("button", { name: "完成", exact: true }).click();
  record(
    ctx,
    "album order, tags and channels survive retry",
    lastBody.get("author_tags") === "旅行" &&
      lastBody.get("tags-1") === "秋天" &&
      lastBody.get("description-1") === "海边" &&
      [...lastBody.keys()].indexOf("tags-2") <
        [...lastBody.keys()].indexOf("tags-1")
  );
  await page.waitForFunction(
    () => document.activeElement?.getAttribute("aria-label") === "新建"
  );
  await open();
  await modal.getByRole("button", { name: "已有相册" }).click();
  await modal.locator('input[type="file"]').setInputFiles({
    name: "third.png",
    buffer: STUB_PNG,
    mimeType: "image/png",
  });
  await save.click();
  await modal.getByRole("button", { name: "完成", exact: true }).click();
  record(
    ctx,
    "existing album submission excludes new album fields",
    lastBody.get("album") === "91" &&
      !lastBody.has("album_name") &&
      !lastBody.has("privacy")
  );
  record(
    ctx,
    "album retry and existing album save without reupload or navigation",
    uploads === 3 &&
      saves === 3 &&
      page.url() === start &&
      page.context().pages().length === tabs
  );
};
export { assertAlbumComposer };
