import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { mountPersonage } from "@/modules/personage/runtime/mount";
import * as request from "@/shared/utils/request";

import { createTestDoc, mockCookie } from "../../helpers/doc";

const personageFixture = readFileSync(
  path.resolve(process.cwd(), "tests/fixtures/personage-full.html"),
  "utf-8"
);

describe(mountPersonage, () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("mounts a Hero and activates the enhanced document only after extraction succeeds", () => {
    const { cleanup, doc } = createTestDoc(
      personageFixture,
      "/personage/27224733/"
    );

    mountPersonage(doc);

    expect(doc.body.classList).toContain("atv-enhanced");
    expect(
      doc.querySelector("#atv-douban-root .atv-personage-hero")
    ).not.toBeNull();
    expect([
      doc.querySelector(".atv-personage-hero h1")?.textContent,
      doc.querySelector(".atv-personage-original-name")?.textContent,
    ]).toStrictEqual(["彼特·丁拉基", "Peter Dinklage"]);
    expect(
      doc.querySelectorAll(
        '.atv-personage-biography > .atv-personage-biography-content:not([aria-hidden="true"]) p'
      )
    ).toHaveLength(3);
    expect(doc.title).toBe("彼特·丁拉基 Peter Dinklage");

    cleanup();
  });

  it("leaves a personage document unchanged when the Hero data cannot be extracted", () => {
    const { cleanup, doc } = createTestDoc(
      '<div id="wrapper"><div id="content"><h1>原生页面</h1></div></div>',
      "/personage/27224733/"
    );

    mountPersonage(doc);

    expect(doc.body.classList).not.toContain("atv-enhanced");
    expect(doc.querySelector("#atv-douban-root")).toBeNull();

    cleanup();
  });

  it("opens the portrait in the shared image modal", async () => {
    const { cleanup, doc } = createTestDoc(
      personageFixture,
      "/personage/27224733/"
    );

    mountPersonage(doc);
    doc
      .querySelector<HTMLButtonElement>(".atv-personage-portrait-trigger")
      ?.click();
    await Promise.resolve();

    expect(
      doc.querySelector("#atv-poster-modal .atv-modal-img")?.getAttribute("src")
    ).toBe("https://img.example.com/peter.jpg");
    expect(
      doc.querySelector(".atv-personage-portrait-trigger")?.classList
    ).toContain("atv-image-preview-trigger");

    cleanup();
  });

  it.each([
    { entry: ".atv-photo-comment-entry", resource: "create_comment" },
    { entry: ".atv-photo-comment-author-row button", resource: "add_comment" },
  ])(
    "loads personage responses and submits through $resource",
    async ({ entry, resource }) => {
      const { cleanup, doc } = createTestDoc(
        personageFixture,
        "/personage/27224733/"
      );
      const win = doc.defaultView;
      const originalOrigin = win
        ? Object.getOwnPropertyDescriptor(win.location, "origin")
        : undefined;
      if (win) {
        Object.defineProperty(win.location, "origin", {
          configurable: true,
          value: "https://www.douban.com",
          writable: true,
        });
      }
      const href = "https://www.douban.com/personage/27224733/photo/10001";
      const restoreCookie = mockCookie(doc, "ck=fixture");
      const transport = vi
        .spyOn(doc.defaultView ?? window, "fetch")
        .mockImplementation((_input, options) =>
          Promise.resolve(
            options?.method === "POST"
              ? Response.json({
                  comment: {
                    id: "2",
                    text: "测试回应",
                    author: { name: "豆友" },
                  },
                })
              : new Response(
                  '<a class="mainphoto"><img src="https://img2.doubanio.com/view/photo/l/public/p10001.webp"></a>'
                )
          )
        );
      const read = vi
        .spyOn(request, "gmGet")
        .mockImplementation((url) =>
          Promise.resolve(
            url.includes("/allow_comment")
              ? '{"allow_comment":true}'
              : '{"total":1,"comments":[{"id":"1","text":"人物照片回应","author":{"name":"豆友"}}]}'
          )
        );
      try {
        mountPersonage(doc);
        doc
          .querySelector<HTMLButtonElement>(
            "#atv-personage-gallery .atv-image-preview-trigger"
          )
          ?.click();
        await vi.waitFor(() =>
          expect({
            inert: doc
              .querySelector("#atv-photo-viewer-responses")
              ?.hasAttribute("inert"),
            title: doc
              .querySelector("#atv-photo-comments-modal")
              ?.getAttribute("aria-label"),
          }).toStrictEqual({ inert: true, title: "彼特·丁拉基 照片" })
        );
        doc
          .querySelector<HTMLButtonElement>(".atv-photo-viewer-toggle")
          ?.click();
        await vi.waitFor(() =>
          expect(
            doc.querySelector(
              "#atv-photo-viewer-responses .atv-photo-comments-list"
            )?.textContent
          ).toContain("人物照片回应")
        );
        expect(read).toHaveBeenCalledWith(
          expect.stringContaining("/photo/10001/comments?"),
          href
        );
        doc.querySelector<HTMLButtonElement>(entry)?.click();
        const draft = await vi.waitFor(() => {
          const input = doc.querySelector<HTMLTextAreaElement>(
            ".atv-photo-comment-composer textarea"
          );
          if (!input) {
            throw new Error("Missing response input");
          }
          return input;
        });
        draft.value = "测试回应";
        draft.dispatchEvent(new Event("input", { bubbles: true }));
        await Promise.resolve();
        doc
          .querySelector(".atv-photo-comment-composer")
          ?.dispatchEvent(
            new Event("submit", { bubbles: true, cancelable: true })
          );
        await vi.waitFor(() =>
          expect(
            doc.querySelector(".atv-photo-comments-list")?.textContent
          ).toContain("测试回应")
        );
        expect(transport).toHaveBeenCalledWith(
          `https://m.douban.com/rexxar/api/v2/photo/10001/${resource}`,
          expect.objectContaining({ method: "POST", referrer: href })
        );
      } finally {
        if (win) {
          if (originalOrigin) {
            Object.defineProperty(win.location, "origin", originalOrigin);
          } else {
            Reflect.deleteProperty(win.location, "origin");
          }
        }
        restoreCookie();
        cleanup();
      }
    }
  );

  it("renders a populated representative-work rail when the recent-work rail is empty", () => {
    const { cleanup, doc } = createTestDoc(
      `
        <div class="subject-target"><div class="subject-name">郭涛 Tao Guo</div></div>
        <section class="subject-mod subject-creations">
          <h2>最近的 5 部作品</h2><ul class="works"></ul>
        </section>
        <section class="subject-mod subject-creations">
          <h2>收藏人数最多的 5 部作品</h2>
          <ul class="works">
            <li class="creation">
              <a class="movie img_wrap" href="https://movie.douban.com/subject/3/" title="活着">
                <img src="https://img.example.com/to-live.jpg" />
              </a>
            </li>
          </ul>
        </section>
      `,
      "/personage/27260187/"
    );

    mountPersonage(doc);

    expect(doc.querySelector("#atv-personage-recent-works")).toBeNull();
    expect(
      doc.querySelector("#atv-personage-representative-works h2")?.textContent
    ).toBe("作品选");

    cleanup();
  });

  it("adopts work rails that arrive after the personage page first mounts", async () => {
    const { cleanup, doc } = createTestDoc(
      '<div class="subject-target"><div class="subject-name">郭涛 Tao Guo</div></div>',
      "/personage/27260187/"
    );

    mountPersonage(doc);
    doc.body.insertAdjacentHTML(
      "beforeend",
      `
        <section class="subject-mod subject-creations">
          <h2>最近的 5 部作品</h2>
          <ul class="works">
            <li class="creation">
              <a class="movie img_wrap" href="https://movie.douban.com/subject/3/" title="活着">
                <img src="https://img.example.com/to-live.jpg" />
              </a>
            </li>
          </ul>
        </section>
        <section class="subject-mod subject-creations">
          <h2>收藏人数最多的 5 部作品</h2>
          <ul class="works">
            <li class="creation">
              <a class="movie img_wrap" href="https://movie.douban.com/subject/4/" title="霸王别姬">
                <img src="https://img.example.com/farewell.jpg" />
              </a>
            </li>
          </ul>
        </section>
      `
    );
    await vi.waitFor(() =>
      expect(doc.querySelector("#atv-personage-recent-works")).not.toBeNull()
    );
    expect(
      doc.querySelector("#atv-personage-representative-works")
    ).not.toBeNull();

    cleanup();
  });
});
