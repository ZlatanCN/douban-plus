import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ReviewComposeModal } from "@/domains/review-compose";
import * as composeApi from "@/domains/review-compose/compose-api";
import type { ReviewComposeSession } from "@/domains/review-compose/domain";

const sampleSession: ReviewComposeSession = {
  canDonate: true,
  captchaId: "",
  captchaImage: "",
  ck: "ck-1",
  needCaptcha: false,
  needSpoiler: true,
  reviewId: null,
  siteCookieName: "upload_auth_token",
  siteCookieValue: "tok",
  spoilerLabel: "这篇剧评可能有剧透",
  subject: {
    cover: "https://img3.doubanio.com/p1884199062.webp",
    id: "10590706",
    isReleased: true,
    subtype: "T",
    summary: "导演 丹尼尔·米纳汉",
    title: "权力的游戏 第三季",
    url: "https://movie.douban.com/subject/10590706/",
  },
  user: {
    avatar: "https://img9.doubanio.com/u184621143.webp",
    id: "184621143",
    name: "窑山村霸",
  },
};

const root = document.createElement("div");

const mountModal = ({
  isTV = true,
  onClose = vi.fn<() => void>(),
  onPublished = vi.fn<(review: unknown) => void>(),
} = {}) => {
  document.body.append(root);
  render(
    <ReviewComposeModal
      doc={document}
      isTV={isTV}
      onClose={onClose}
      onLoginRequired={vi.fn<() => void>()}
      onPublished={onPublished}
      subjectId="10590706"
      subjectTitle="权力的游戏 第三季"
    />,
    root
  );
  return { onClose, onPublished };
};

const typeInBlock = (block: HTMLElement, text: string) => {
  block.textContent = text;
  block.dispatchEvent(new Event("input", { bubbles: true }));
};

const pressKey = (
  target: EventTarget,
  key: string,
  extra: KeyboardEventInit = {}
) => {
  target.dispatchEvent(
    new KeyboardEvent("keydown", {
      bubbles: true,
      cancelable: true,
      key,
      ...extra,
    })
  );
};

const waitForEditorReady = async () => {
  await vi.waitFor(() =>
    expect(root.querySelector("#atv-review-compose-title-input")).not.toBeNull()
  );
};

describe("ReviewComposeModal UI & flows", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    render(null, root);
    root.remove();
    vi.restoreAllMocks();
  });

  it("shows loading skeleton without visible loading text, then handles unauthenticated and error states", async () => {
    const readSpy = vi
      .spyOn(composeApi, "readReviewComposeSession")
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error("boom"))
      .mockResolvedValueOnce(sampleSession);

    mountModal();
    expect({
      hasSkeleton: Boolean(
        root.querySelector('[data-testid="review-compose-skeleton"]')
      ),
      text: root.textContent,
    }).toMatchObject({
      hasSkeleton: true,
      text: expect.not.stringContaining("加载中"),
    });

    await vi.waitFor(() =>
      expect(root.textContent).toContain("登录后即可写剧评")
    );
    expect(root.querySelector('a[href*="new_review"]')).toBeNull();

    render(null, root);
    mountModal();
    await vi.waitFor(() =>
      expect(root.textContent).toContain("暂时无法载入写作台")
    );

    const retryBtn = [...root.querySelectorAll("button")].find(
      (btn) => btn.textContent?.trim() === "重新加载"
    );
    await act(() => {
      retryBtn?.click();
    });
    await waitForEditorReady();
    expect(readSpy).toHaveBeenCalledTimes(3);
  });

  it("supports click-only star rating with click-again deselect and captcha-assisted publish", async () => {
    vi.spyOn(composeApi, "readReviewComposeSession").mockResolvedValue(
      sampleSession
    );
    const submitSpy = vi
      .spyOn(composeApi, "submitReview")
      .mockResolvedValueOnce({
        captchaId: "cap-9",
        captchaImage: "https://www.douban.com/misc/captcha?id=cap-9",
        message: "验证码不正确",
        status: "captcha",
      })
      .mockResolvedValueOnce({
        reviewId: "998877",
        status: "ok",
        url: "https://movie.douban.com/review/998877/",
      });

    const { onPublished } = mountModal();
    await waitForEditorReady();

    const star4 = root.querySelector<HTMLButtonElement>(
      '[data-star-prefix="canvas"][data-star="4"]'
    );
    await act(() => {
      star4?.click();
    });
    const afterSelect4 = root.textContent;
    await act(() => {
      star4?.click();
    });
    const afterDeselect4 = root.textContent;
    await act(() => {
      root
        .querySelector<HTMLButtonElement>(
          '[data-star-prefix="canvas"][data-star="5"]'
        )
        ?.click();
    });
    expect({
      afterDeselect4,
      afterSelect4,
      afterSelect5: root.textContent,
    }).toMatchObject({
      afterDeselect4: expect.stringContaining("未评分"),
      afterSelect4: expect.stringContaining("推荐"),
      afterSelect5: expect.stringContaining("力荐"),
    });

    const publishBtn = root.querySelector<HTMLButtonElement>(
      "#atv-review-publish-btn"
    );
    await act(() => {
      publishBtn?.click();
    });
    expect(root.textContent).toContain("请填写标题");

    const titleInput = root.querySelector<HTMLTextAreaElement>(
      "#atv-review-compose-title-input"
    );
    await act(() => {
      if (titleInput) {
        titleInput.value = "誓言崩塌前的沉默十秒";
        titleInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
      const firstBlock = root.querySelector<HTMLElement>("[data-text-id]");
      if (firstBlock) {
        typeInBlock(firstBlock, "权力的筹码".repeat(32));
      }
      root
        .querySelector<HTMLButtonElement>("#atv-review-settings-toggle")
        ?.click();
    });
    expect({
      hasNoExternalSettingsLink:
        root.querySelector('a[href*="movie.douban.com/settings"]') === null,
      text: root.textContent,
    }).toMatchObject({
      hasNoExternalSettingsLink: true,
      text: expect.stringContaining("包含人工智能生成内容"),
    });

    await act(() => {
      publishBtn?.click();
    });
    await vi.waitFor(() => expect(root.textContent).toContain("验证码不正确"));

    await act(() => {
      const capInput = root.querySelector<HTMLInputElement>(
        "#atv-review-captcha-input"
      );
      if (capInput) {
        capInput.value = "7K4M";
        capInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    await act(() => {
      publishBtn?.click();
    });

    await vi.waitFor(() => expect(onPublished).toHaveBeenCalledOnce());
    expect({
      calls: submitSpy.mock.calls.length,
      published: onPublished.mock.calls[0]?.[0],
      text: root.textContent,
    }).toMatchObject({
      calls: 2,
      published: expect.objectContaining({
        id: "998877",
        stars: 5,
        title: "誓言崩塌前的沉默十秒",
      }),
      text: expect.stringContaining("剧评已发表"),
    });
  });

  it("supports Markdown prefixes, / command palette, undo/redo, focus mode, and outline jump", async () => {
    vi.spyOn(composeApi, "readReviewComposeSession").mockResolvedValue(
      sampleSession
    );
    mountModal();
    await waitForEditorReady();

    // ## triggers h2 conversion
    await act(() => {
      const firstBlock = root.querySelector<HTMLElement>("[data-text-id]");
      if (firstBlock) {
        typeInBlock(firstBlock, "## 第一幕 序曲");
      }
    });
    expect(root.querySelector(".atv-rc-text-block.is-h2")?.textContent).toBe(
      "第一幕 序曲"
    );

    // Enter creates new p, --- + Enter turns into separator + new p
    await act(() => {
      const h2Block = root.querySelector<HTMLElement>("[data-text-id]");
      if (h2Block) {
        pressKey(h2Block, "Enter");
      }
    });
    await act(() => {
      const [, second] = root.querySelectorAll<HTMLElement>("[data-text-id]");
      if (second) {
        typeInBlock(second, "---");
        pressKey(second, "Enter");
      }
    });
    expect(root.querySelector(".atv-rc-atomic-separator")).not.toBeNull();

    // `/` opens slash command palette and filters + selects quote block
    await act(() => {
      const third = [
        ...root.querySelectorAll<HTMLElement>("[data-text-id]"),
      ].at(-1);
      if (third) {
        typeInBlock(third, "/quote");
      }
    });
    const slashBtn =
      root.querySelector<HTMLButtonElement>(".atv-rc-slash-item");
    await act(() => {
      slashBtn?.click();
    });
    expect(root.querySelector(".atv-rc-text-block.is-quote")).not.toBeNull();

    // Undo (⌘Z) reverts quote -> p, Redo (⌘⇧Z) restores quote
    const studio = root.querySelector<HTMLElement>(".atv-rc-studio");
    await act(() => {
      if (studio) {
        pressKey(studio, "z", { metaKey: true });
      }
    });
    const afterUndoQuote = root.querySelector(".atv-rc-text-block.is-quote");
    await act(() => {
      if (studio) {
        pressKey(studio, "z", { metaKey: true, shiftKey: true });
      }
    });
    const afterRedoQuote = root.querySelector(".atv-rc-text-block.is-quote");

    // Focus mode & outline rail heading jump
    await act(() => {
      root
        .querySelector<HTMLButtonElement>('[aria-label="专注心流模式"]')
        ?.click();
      root
        .querySelector<HTMLButtonElement>('[aria-label="长评大纲目录"]')
        ?.click();
    });
    expect({
      afterRedoHasQuote: Boolean(afterRedoQuote),
      afterUndoHasQuote: Boolean(afterUndoQuote),
      focusActive: studio?.classList.contains("is-focus-mode"),
      outlineText: root.querySelector(".atv-rc-outline-rail")?.textContent,
    }).toMatchObject({
      afterRedoHasQuote: true,
      afterUndoHasQuote: false,
      focusActive: true,
      outlineText: expect.stringContaining("第一幕 序曲"),
    });
  });

  it("handles multi-image upload progress without loading text and error retry", async () => {
    vi.spyOn(composeApi, "readReviewComposeSession").mockResolvedValue(
      sampleSession
    );
    const firstUpload = Promise.withResolvers<{
      photoId: string;
      src: string;
    }>();
    const secondUpload = Promise.withResolvers<{
      photoId: string;
      src: string;
    }>();
    const uploadSpy = vi
      .spyOn(composeApi, "uploadReviewImage")
      .mockImplementationOnce((_s, _f, _sig, onProgress) => {
        onProgress(42);
        return firstUpload.promise;
      })
      .mockImplementationOnce((_s, _f, _sig, onProgress) => {
        onProgress(80);
        return secondUpload.promise;
      });

    mountModal();
    await waitForEditorReady();

    const fileInput =
      root.querySelector<HTMLInputElement>('input[type="file"]');
    const imgFile = new File(["bytes"], "frame.png", { type: "image/png" });
    await act(() => {
      if (fileInput) {
        Object.defineProperty(fileInput, "files", {
          configurable: true,
          value: [imgFile],
        });
        fileInput.dispatchEvent(new Event("change", { bubbles: true }));
      }
    });
    expect({
      pctText: root.querySelector(".atv-rc-upload-pct")?.textContent,
      text: root.textContent,
    }).toMatchObject({
      pctText: "42%",
      text: expect.not.stringContaining("上传中"),
    });

    await act(async () => {
      firstUpload.reject(new Error("上传超时"));
      await Promise.resolve();
    });
    expect(root.textContent).toContain("重新上传");

    const retryUploadBtn = [...root.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "重新上传"
    );
    await act(() => {
      retryUploadBtn?.click();
    });
    await act(async () => {
      secondUpload.resolve({
        photoId: "p-77",
        src: "https://img3.doubanio.com/view/photo/l/public/p77.webp",
      });
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(uploadSpy).toHaveBeenCalledTimes(2));
    expect(root.querySelector(".atv-rc-upload-overlay")).toBeNull();
  });

  it("inserts validated video, 7-tab subject suggestion, link, preview mode, intro confirm, and clear confirm", async () => {
    vi.spyOn(composeApi, "readReviewComposeSession").mockResolvedValue(
      sampleSession
    );
    vi.spyOn(composeApi, "fetchReviewVideoInfo").mockResolvedValue({
      caption: "",
      cover: "https://img3.doubanio.com/v.jpg",
      flashHtml: "",
      html5VideoUrl: "",
      mp4VideoUrl: "https://vt1.doubanio.com/v.mp4",
      poster: "https://img3.doubanio.com/v.jpg",
      siteNameCn: "豆瓣电影预告片",
      supportHttps: true,
      title: "第三季正式预告",
      url: "https://movie.douban.com/trailer/130542/",
    });
    const suggestSpy = vi
      .spyOn(composeApi, "fetchSubjectSuggestions")
      .mockResolvedValue([
        {
          cover: "https://img3.doubanio.com/b.jpg",
          id: "1043815",
          rating: { reason: "", value: 9.5 },
          summary: "乔治·马丁 / 2007",
          title: "冰雨的风暴",
          type: "book",
          url: "https://book.douban.com/subject/1043815/",
        },
      ]);

    mountModal();
    await waitForEditorReady();

    // Video dialog rejects unsupported iqiyi URL, then inserts valid Douban trailer
    await act(() => {
      root.querySelector<HTMLButtonElement>('[aria-label="插入视频"]')?.click();
    });
    const videoInput = root.querySelector<HTMLInputElement>(
      'input[aria-label="视频播放页地址"]'
    );
    await act(() => {
      if (videoInput) {
        videoInput.value = "https://www.iqiyi.com/v_bad.html";
        videoInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    await act(() => {
      root
        .querySelector<HTMLFormElement>(".atv-rc-submodal form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        );
    });
    expect(root.textContent).toContain("不支持的视频网站");

    await act(() => {
      if (videoInput) {
        videoInput.value = "https://movie.douban.com/trailer/130542/";
        videoInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    await act(() => {
      root
        .querySelector<HTMLFormElement>(".atv-rc-submodal form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        );
    });
    await vi.waitFor(() =>
      expect(root.querySelector(".atv-rc-atomic-video")?.textContent).toContain(
        "第三季正式预告"
      )
    );

    // Subject dialog shows all 7 tabs & inserts picked item
    await act(() => {
      root
        .querySelector<HTMLButtonElement>('[aria-label="插入书影音等"]')
        ?.click();
    });
    const tabs = root.querySelectorAll(".atv-rc-subject-tab");
    const subjSearchInput = root.querySelector<HTMLInputElement>(
      'input[aria-label="搜索书影音条目"]'
    );
    await act(() => {
      if (subjSearchInput) {
        subjSearchInput.value = "冰雨";
        subjSearchInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    await vi.waitFor(
      () => expect(suggestSpy.mock.calls.length).toBeGreaterThan(0),
      { timeout: 1500 }
    );
    await act(() => {
      root
        .querySelector<HTMLButtonElement>(".atv-rc-subject-result-item")
        ?.click();
    });
    expect({
      subjectCardText: root.querySelector(".atv-rc-atomic-subject")
        ?.textContent,
      tabCount: tabs.length,
    }).toMatchObject({
      subjectCardText: expect.stringContaining("冰雨的风暴"),
      tabCount: 7,
    });

    // Link insert, intro confirmation, preview mode, and clear draft confirmation
    await act(() => {
      root.querySelector<HTMLButtonElement>('[aria-label="插入链接"]')?.click();
    });
    await act(() => {
      const linkText = root.querySelector<HTMLInputElement>(
        ".atv-rc-submodal-bd input"
      );
      const inputs = root.querySelectorAll<HTMLInputElement>(
        ".atv-rc-submodal-bd input"
      );
      if (linkText) {
        linkText.value = "原著维基";
        linkText.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (inputs[1]) {
        inputs[1].value = "https://book.douban.com/";
        inputs[1].dispatchEvent(new Event("input", { bubbles: true }));
      }
      root
        .querySelector<HTMLFormElement>(".atv-rc-submodal form")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        );
    });

    await act(() => {
      root.querySelector<HTMLButtonElement>('[aria-label="导语"]')?.click();
    });
    await act(() => {
      const introBox = root.querySelector<HTMLTextAreaElement>(
        ".atv-rc-intro-input"
      );
      if (introBox) {
        introBox.value = "一段导语";
        introBox.dispatchEvent(new Event("input", { bubbles: true }));
      }
      const titleInput = root.querySelector<HTMLTextAreaElement>(
        "#atv-review-compose-title-input"
      );
      if (titleInput) {
        titleInput.value = "测试预览标题";
        titleInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    await act(() => {
      root.querySelector<HTMLButtonElement>('[aria-label="排版预览"]')?.click();
    });
    expect(root.querySelector(".atv-rc-preview-shell")?.textContent).toContain(
      "测试预览标题"
    );

    await act(() => {
      root.querySelector<HTMLButtonElement>('[aria-label="排版预览"]')?.click();
    });
    await act(() => {
      root.querySelector<HTMLButtonElement>('[aria-label="删除导语"]')?.click();
    });
    await act(() => {
      const delBtn = [...root.querySelectorAll(".atv-rc-submodal button")].find(
        (b) => b.textContent?.trim() === "删除"
      ) as HTMLButtonElement | undefined;
      delBtn?.click();
    });
    await act(() => {
      root.querySelector<HTMLButtonElement>('[aria-label="清空草稿"]')?.click();
    });
    await act(() => {
      const clearBtn = [
        ...root.querySelectorAll(".atv-rc-submodal button"),
      ].find((b) => b.textContent?.trim() === "清空") as
        | HTMLButtonElement
        | undefined;
      clearBtn?.click();
    });
    expect({
      hasIntroAfterDelete: Boolean(root.querySelector(".atv-rc-intro-input")),
      titleAfterClear: root.querySelector<HTMLTextAreaElement>(
        "#atv-review-compose-title-input"
      )?.value,
    }).toStrictEqual({
      hasIntroAfterDelete: false,
      titleAfterClear: "",
    });
  });
});
