import { render } from "preact";
import { describe, expect, it, vi } from "vitest";

import { PhotoCommentsModal } from "@/domains/photo-reader";
import * as photoActions from "@/domains/photo-reader/photo-actions";
import * as photoDetail from "@/domains/photo-reader/photo-detail";
import type { PhotoDetail } from "@/domains/photo-reader/types";
import { gmPostResponse } from "@/shared/utils/request";

import { createTestDoc, mockCookie } from "../../helpers/doc";

vi.mock(import("@/shared/utils/request"), async (importOriginal) => ({
  ...(await importOriginal()),
  gmPostResponse: vi.fn<typeof gmPostResponse>(),
}));

describe(PhotoCommentsModal, () => {
  it("upgrades the drawer thumbnail to the native large image when the original fails", async () => {
    const photo = {
      href: "https://movie.douban.com/photos/photo/2566085820/",
      src: "https://img3.doubanio.com/view/photo/m/public/p2566085820.jpg",
    };
    const large = photo.src.replace("/m/", "/l/");
    const original =
      "https://nenya.doubanio.com/view/photo/xl/public/p2566085820.jpg?sa_cv=signed";
    const root = document.createElement("div");
    vi.spyOn(window, "fetch").mockResolvedValue(
      new Response(`
      <a class="mainphoto"><img src="${large}"></a>
      <a class="photo-zoom" href="${original}"></a>
      <div id="comments"><div class="comment-item" data-cid="1">
      <div class="pic"><img src="https://img9.doubanio.com/icon/u1.jpg"></div>
      <div class="content"><p>一条回应</p></div></div></div>`)
    );
    const full = () =>
      root.querySelector<HTMLImageElement>(".atv-photo-viewer-image.is-full");
    try {
      render(
        <PhotoCommentsModal
          authRevision={0}
          category="剧照"
          doc={document}
          onClose={() => {}}
          onLoginRequired={() => {}}
          photo={photo}
          title="爱尔兰人"
        />,
        root
      );
      await vi.waitFor(() => expect(full()?.src).toBe(original));
      full()?.dispatchEvent(new Event("error"));
      await vi.waitFor(() => expect(full()?.src).toBe(large));
      full()?.dispatchEvent(new Event("error"));
      await vi.waitFor(() =>
        expect(full()?.src).toBe(large.replace("img3.", "img1."))
      );
      root
        .querySelector<HTMLButtonElement>(".atv-photo-viewer-toggle")
        ?.click();
      const avatar = () =>
        root.querySelector<HTMLImageElement>("img.atv-photo-comment-avatar");
      await vi.waitFor(() =>
        expect(avatar()?.src).toBe("https://img9.doubanio.com/icon/u1.jpg")
      );
      avatar()?.dispatchEvent(new Event("error"));
      await vi.waitFor(() =>
        expect(avatar()?.src).toBe("https://img1.doubanio.com/icon/u1.jpg")
      );
    } finally {
      render(null, root);
      vi.restoreAllMocks();
    }
  });

  it("confirms a native photo response with a follow-up read and retains loaded responses", async () => {
    const photo = {
      href: "https://movie.douban.com/photos/photo/792876892/",
      src: "https://img3.doubanio.com/view/photo/sqxs/public/p792876892.webp",
    };
    const restoreCookie = mockCookie(document, ["ck", "test-token"].join("="));
    const root = document.createElement("div");
    const page = (id: number, text: string) => `
      <a class="mainphoto"><img src="${photo.src}"></a>
      <div id="comments">
        <div class="comment-item" data-cid="${id}"><div class="content"><p>${text}</p></div></div>
      </div>
      <form name="comment_form" action="add_comment"><input name="ck" value="token"></form>`;
    const firstPage = page(1, "原有的照片回应");
    const fetchPhoto = vi
      .spyOn(window, "fetch")
      .mockResolvedValueOnce(new Response(firstPage))
      .mockResolvedValueOnce(new Response(page(2, "刚发送的照片回应")));
    vi.mocked(gmPostResponse).mockResolvedValueOnce({
      finalUrl: `${photo.href}#c2`,
      responseText: firstPage,
      status: 200,
    });
    try {
      render(
        <PhotoCommentsModal
          authRevision={0}
          category="剧照"
          doc={document}
          onClose={() => {}}
          onLoginRequired={() => {}}
          photo={photo}
          title="作品"
        />,
        root
      );
      root
        .querySelector<HTMLButtonElement>(".atv-photo-viewer-toggle")
        ?.click();
      const entry = await vi.waitFor(() => {
        const button = root.querySelector<HTMLButtonElement>(
          'button[aria-label="写下回应"]'
        );
        expect(button).not.toBeNull();
        return button;
      });
      entry?.click();
      const draft = await vi.waitFor(() => {
        const input = root.querySelector("textarea");
        if (!input) {
          throw new Error("Missing response input");
        }
        return input;
      });
      draft.value = "刚发送的照片回应";
      draft.dispatchEvent(new Event("input", { bubbles: true }));
      await vi.waitFor(() =>
        expect(
          draft.form?.querySelector('button[type="submit"]')
        ).toHaveProperty("disabled", false)
      );
      draft.form?.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
      await vi.waitFor(() => {
        expect(
          [...root.querySelectorAll(".atv-photo-comment-copy")].map(
            (row) => row.textContent
          )
        ).toStrictEqual(["原有的照片回应", "刚发送的照片回应"]);
        expect(
          root.querySelector(".atv-photo-viewer-toggle")?.textContent
        ).toBe("2");
        expect(root.textContent).toContain("回应已发送");
      });
      expect(gmPostResponse).toHaveBeenCalledOnce();
      expect(fetchPhoto).toHaveBeenCalledTimes(2);
    } finally {
      render(null, root);
      restoreCookie();
      vi.restoreAllMocks();
    }
  });

  it("preserves a successful like when the recommendation read returns an older like state", async () => {
    const { doc, cleanup } = createTestDoc(
      '<div id="db-global-nav"><div class="nav-user-account"></div></div>',
      "/subject/3016187/photos"
    );
    const root = document.createElement("div");
    const photo = {
      href: "https://movie.douban.com/photos/photo/792876892/",
      src: "https://img3.doubanio.com/view/photo/sqxs/public/p792876892.webp",
    };
    const recommendationForm = {
      action: "",
      broadcastDefault: false,
      broadcastValue: "",
      ck: "",
      count: 5,
      description: "",
      maxLength: 100,
      pageHref: photo.href,
      photoId: "1",
      redir: "",
      targetType: "photo",
      title: "",
    };
    const detail: PhotoDetail = {
      commentForm: null,
      comments: [],
      favoriteAction: { count: 2, fields: {}, isLiked: false },
      fullImageSrc: "",
      loginHref: "",
      pageHref: photo.href,
      pagination: {
        lastPageHref: "",
        nextPageHref: "",
        pageCount: 1,
        pageNumber: 1,
        totalComments: 0,
      },
      previewSrc: photo.src,
      recommendationForm,
    };
    const refresh = Promise.withResolvers<PhotoDetail>();
    const load = vi
      .spyOn(photoDetail, "fetchPhotoDetail")
      .mockResolvedValue(detail);
    const read = vi
      .spyOn(photoDetail, "fetchPhotoCommentsPage")
      .mockReturnValue(refresh.promise);
    vi.spyOn(photoActions, "recommendPhoto").mockResolvedValue();
    const writeLike = vi
      .spyOn(photoActions, "togglePhotoFavorite")
      .mockResolvedValue();
    const like = () =>
      root.querySelector<HTMLButtonElement>(".atv-social-action[aria-pressed]");
    const recommend = () =>
      root.querySelector<HTMLButtonElement>(
        ".atv-social-action[aria-expanded]"
      );
    try {
      render(
        <PhotoCommentsModal
          authRevision={0}
          category="剧照"
          doc={doc}
          onClose={() => {}}
          onLoginRequired={() => {}}
          photo={photo}
          title="作品"
        />,
        root
      );
      const trigger = root.querySelector<HTMLButtonElement>(
        ".atv-photo-viewer-toggle"
      );
      const panel = root.querySelector<HTMLElement>(
        "#atv-photo-viewer-responses"
      );
      expect({
        expanded: trigger?.getAttribute("aria-expanded"),
        inert: panel?.hasAttribute("inert"),
        label: trigger?.getAttribute("aria-label"),
        text: trigger?.textContent,
      }).toStrictEqual({
        expanded: "false",
        inert: true,
        label: expect.stringContaining("展开回应"),
        text: "",
      });
      await vi.waitFor(() => expect(trigger?.textContent).toBe("0"));
      trigger?.click();
      await vi.waitFor(() => expect(recommend()).not.toBeNull());
      recommend()?.click();
      await vi.waitFor(() => {
        expect(
          root.querySelector("#atv-photo-recommendation-draft")
        ).not.toBeNull();
      });
      trigger?.click();
      await vi.waitFor(() =>
        expect(trigger?.getAttribute("aria-expanded")).toBe("false")
      );
      trigger?.click();
      await vi.waitFor(() => {
        expect({
          composerVisible: !!panel?.querySelector(
            "#atv-photo-recommendation-draft"
          ),
          expanded: trigger?.getAttribute("aria-expanded"),
          label: trigger?.getAttribute("aria-label"),
          loads: load.mock.calls.length,
        }).toStrictEqual({
          composerVisible: true,
          expanded: "true",
          label: "收起回应，0 条回应",
          loads: 1,
        });
      });
      root
        .querySelector(".atv-photo-recommendation-composer")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        );
      await vi.waitFor(() => {
        expect(read).toHaveBeenCalledOnce();
        expect(recommend()?.textContent).toBe("6");
      });
      like()?.click();
      await vi.waitFor(() => {
        expect(writeLike).toHaveBeenCalledOnce();
        expect(like()?.disabled).toBeFalsy();
        expect(like()?.getAttribute("aria-pressed")).toBe("true");
      });

      refresh.resolve({
        ...detail,
        recommendationForm: { ...recommendationForm, count: 8 },
      });
      await vi.waitFor(() => expect(recommend()?.textContent).toBe("8"));
      expect(like()?.getAttribute("aria-pressed")).toBe("true");
      expect(like()?.textContent).toBe("3");
    } finally {
      render(null, root);
      cleanup();
      vi.restoreAllMocks();
    }
  });
});
