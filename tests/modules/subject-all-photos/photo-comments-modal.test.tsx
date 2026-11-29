import { render } from "preact";
import { describe, expect, it, vi } from "vitest";

import * as photoActions from "@/modules/subject-all-photos/api/photo-actions";
import * as photoDetail from "@/modules/subject-all-photos/api/photo-detail";
import type { PhotoDetail } from "@/modules/subject-all-photos/domain/photo-detail";
import { PhotoCommentsModal } from "@/modules/subject-all-photos/presentation/photo-comments-modal";

import { createTestDoc } from "../../helpers/doc";
import { resolvedPageData } from "./page-test-data";

describe(PhotoCommentsModal, () => {
  it("preserves a successful like when the recommendation read returns an older like state", async () => {
    const { doc, cleanup } = createTestDoc(
      '<div id="db-global-nav"><div class="nav-user-account"></div></div>',
      "/subject/3016187/photos"
    );
    const root = document.createElement("div");
    const photo = resolvedPageData.groups[0]?.photos[0];
    if (!photo) {
      throw new Error("Missing test photo");
    }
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
    vi.spyOn(photoDetail, "fetchPhotoDetail").mockResolvedValue(detail);
    const read = vi
      .spyOn(photoDetail, "fetchPhotoCommentsPage")
      .mockReturnValue(refresh.promise);
    vi.spyOn(photoActions, "recommendPhoto").mockResolvedValue();
    const writeLike = vi
      .spyOn(photoActions, "togglePhotoFavorite")
      .mockResolvedValue();
    const like = () =>
      root.querySelector<HTMLButtonElement>(
        ".atv-photo-social-action[aria-pressed]"
      );
    const recommend = () =>
      root.querySelector<HTMLButtonElement>(
        ".atv-photo-social-action[aria-expanded]"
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
      await vi.waitFor(() => expect(recommend()).not.toBeNull());
      recommend()?.click();
      await vi.waitFor(() => {
        expect(
          root.querySelector("#atv-photo-recommendation-draft")
        ).not.toBeNull();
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
