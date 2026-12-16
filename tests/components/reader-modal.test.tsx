import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ReaderModal } from "@/shared/components/modal/reader-modal";

import { renderIntoRoot } from "../helpers/render";

describe(ReaderModal, () => {
  afterEach(() => {
    vi.restoreAllMocks();
    for (const root of document.body.children) {
      render(null, root);
    }
    document.body.innerHTML = "";
  });

  it("opens PosterModal lightbox when clicking an inline article image and ignores linked subject covers", () => {
    const onClose = vi.fn<() => void>();
    const root = renderIntoRoot(
      <ReaderModal
        articleLabel="影评正文"
        closeLabel="关闭影评"
        commentCount={3}
        commentLabel="评论"
        header={<h2 id="reader-title">标题</h2>}
        id="atv-test-reader"
        onClose={onClose}
        renderComments={() => null}
        titleId="reader-title"
      >
        <div class="subject-container">
          <a
            href="https://movie.douban.com/subject/123/"
            onClick={(event) => event.preventDefault()}
          >
            <div class="subject-cover">
              <img
                alt="条目封面"
                src="https://img3.doubanio.com/view/photo/s_ratio_poster/public/p1.jpg"
              />
            </div>
          </a>
        </div>
        <div class="image-container">
          <div class="image-wrapper">
            <img
              alt="剧照大图"
              src="https://img1.doubanio.com/view/thing_review/l/public/p2.jpg"
            />
          </div>
        </div>
      </ReaderModal>
    );

    document.body.append(root);
    const coverImg = root.querySelector<HTMLImageElement>(".subject-cover img");
    act(() => {
      coverImg?.click();
    });
    expect(root.querySelector("#atv-poster-modal")).toBeNull();

    const bodyImg = root.querySelector<HTMLImageElement>(".image-wrapper img");
    act(() => {
      bodyImg?.click();
    });
    const lightboxImg = root.querySelector<HTMLImageElement>(
      "#atv-poster-modal .atv-modal-img"
    );
    expect(lightboxImg?.getAttribute("src")).toBe(
      "https://img1.doubanio.com/view/thing_review/l/public/p2.jpg"
    );
    expect(lightboxImg?.getAttribute("alt")).toBe("剧照大图");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes only the image lightbox on Escape while keeping ReaderModal open", async () => {
    const onClose = vi.fn<() => void>();
    const root = renderIntoRoot(
      <ReaderModal
        articleLabel="讨论正文"
        closeLabel="关闭讨论"
        commentCount={1}
        commentLabel="回应"
        header={<h2 id="reader-title">讨论</h2>}
        id="atv-test-reader"
        onClose={onClose}
        renderComments={() => null}
        titleId="reader-title"
      >
        <img
          alt="讨论插图"
          src="https://img2.doubanio.com/view/group_topic/l/public/p3.jpg"
        />
      </ReaderModal>
    );

    document.body.append(root);
    const image = root.querySelector<HTMLImageElement>(
      ".atv-reader-article img"
    );
    image?.focus();
    act(() => {
      image?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "Enter" })
      );
    });
    expect(root.querySelector("#atv-poster-modal")).not.toBeNull();

    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
      );
    });
    await vi.waitFor(() =>
      expect(root.querySelector("#atv-poster-modal")).toBeNull()
    );
    expect(document.activeElement).toBe(image);
    expect(document.body.style.overflow).toBe("hidden");
    expect(onClose).not.toHaveBeenCalled();

    act(() => render(null, root));
    expect(document.body.style.overflow).toBe("");
  });
});
