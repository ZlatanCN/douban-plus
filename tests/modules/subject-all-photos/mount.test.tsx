import { describe, expect, it, vi } from "vitest";

import type { PhotoUploadModal } from "@/domains/photo-upload/photo-upload-modal";
import {
  isSubjectAllPhotosPage,
  mountSubjectAllPhotos,
} from "@/modules/subject-all-photos/runtime/mount";

import { createTestDoc, mockCookie } from "../../helpers/doc";

vi.mock(import("@/domains/photo-upload/photo-upload-modal"), () => ({
  PhotoUploadModal: ({ onClose }: Parameters<typeof PhotoUploadModal>[0]) => (
    <button
      class="test-upload-complete"
      onClick={() => onClose(true)}
      type="button"
    >
      完成
    </button>
  ),
}));

const archiveHtml = (count: number, photoId: number) => `
  <div id="wrapper"><main id="content">
    <h1>作品甲的全部图片</h1>
    <div class="article"><div class="mod">
      <h2>剧照 <a href="/subject/123/photos?type=S">共${count}张</a></h2>
      <ul class="pic-col5"><li><a href="/photos/photo/${photoId}/"><img src="https://img.example.com/${photoId}.webp"></a></li></ul>
    </div></div>
    <aside class="aside"><a href="https://movie.douban.com/subject/123/mupload">上传剧照</a><a href="https://movie.douban.com/subject/123/">去作品页面</a></aside>
  </main></div>
`;

describe(mountSubjectAllPhotos, () => {
  it("matches only subject gallery overview paths", () => {
    expect(
      isSubjectAllPhotosPage({
        hostname: "movie.douban.com",
        pathname: "/subject/3016187/all_photos",
      })
    ).toBeTruthy();
    expect(
      isSubjectAllPhotosPage({
        hostname: "movie.douban.com",
        pathname: "/subject/3016187/photos",
      })
    ).toBeFalsy();
  });

  it("mounts only after valid extraction", async () => {
    const ready = createTestDoc(
      `
        <div id="wrapper"><main id="content">
          <h1>作品甲的全部图片</h1>
          <div class="article"><div class="mod"><h2>剧照 <a href="https://movie.douban.com/subject/123/photos?type=S">共1张</a></h2><ul class="pic-col5"><li><a href="https://movie.douban.com/photos/photo/1/"><img src="https://img.example.com/1.webp"></a></li></ul></div></div>
          <aside class="aside"><a href="https://movie.douban.com/subject/123/photos/add">上传剧照</a><a href="https://movie.douban.com/subject/123/">去作品页面</a></aside>
        </main></div>
      `,
      "/subject/123/all_photos"
    );
    const fallback = createTestDoc(
      '<div id="wrapper"><main id="content"><h1>作品乙的全部图片</h1></main></div>',
      "/subject/456/all_photos"
    );

    mountSubjectAllPhotos(ready.doc, (data) =>
      Promise.resolve({
        ...data,
        groups: data.groups.map((group) => ({
          ...group,
          photos: group.photos.map((photo) => ({
            ...photo,
            aspectRatio: 1,
          })),
        })),
      })
    );
    mountSubjectAllPhotos(fallback.doc);

    await Promise.resolve();

    expect(ready.doc.body.classList).toContain("atv-enhanced");
    expect(ready.doc.querySelector("#atv-douban-root h1")?.textContent).toBe(
      "作品甲"
    );
    expect(fallback.doc.body.classList).not.toContain("atv-enhanced");
    expect(fallback.doc.querySelector("#atv-douban-root")).toBeNull();

    ready.cleanup();
    fallback.cleanup();
  });

  it("reloads the archive counts and previews after submitting and closing the upload form", async () => {
    const path = "/subject/123/all_photos";
    const pageHref = `https://movie.douban.com${path}`;
    const { cleanup, doc } = createTestDoc(archiveHtml(1, 1), path);
    Object.defineProperty(doc, "location", { value: new URL(pageHref) });
    const restoreCookie = mockCookie(doc, "ck=token");
    const view = doc.defaultView;
    if (!view) {
      throw new Error("Missing test window");
    }
    const reload = vi
      .spyOn(view, "fetch")
      .mockResolvedValue(new Response(archiveHtml(2, 2)));

    try {
      mountSubjectAllPhotos(doc, (data) =>
        Promise.resolve({
          ...data,
          groups: data.groups.map((group) => ({
            ...group,
            photos: group.photos.map((photo) => ({ ...photo, aspectRatio: 1 })),
          })),
        })
      );
      await vi.waitFor(() =>
        expect(
          doc.querySelector(".atv-photo-archive-index-count")?.textContent
        ).toBe("1 张")
      );
      doc
        .querySelector<HTMLButtonElement>(".atv-photo-archive-upload")
        ?.click();
      expect(reload).not.toHaveBeenCalled();
      await vi.waitFor(() =>
        expect(doc.querySelector(".test-upload-complete")).toBeTruthy()
      );
      doc.querySelector<HTMLButtonElement>(".test-upload-complete")?.click();
      await vi.waitFor(() => {
        expect(reload).toHaveBeenCalledExactlyOnceWith(
          pageHref,
          expect.objectContaining({ cache: "reload" })
        );
        expect(
          doc.querySelector(".atv-photo-archive-index-count")?.textContent
        ).toBe("2 张");
        expect(
          doc.querySelector<HTMLAnchorElement>(".atv-photo-archive-tile")?.href
        ).toBe("https://movie.douban.com/photos/photo/2/");
      });
    } finally {
      cleanup();
      restoreCookie();
      vi.restoreAllMocks();
    }
  });
});
