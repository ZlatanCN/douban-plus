import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  createDiscussionTopic,
  loadDiscussionComposeSession,
  DiscussionCaptchaError,
} from "@/domains/subject-discussions/compose-api";
import { DiscussionComposeModal } from "@/domains/subject-discussions/studio/discussion-compose-modal";

vi.mock(import("@/domains/subject-discussions/compose-api"), async (load) => ({
  ...(await load()),
  createDiscussionTopic: vi.fn<typeof createDiscussionTopic>(),
  loadDiscussionComposeSession: vi.fn<typeof loadDiscussionComposeSession>(),
}));
const root = document.createElement("div");
const onPublished = vi.fn<() => void>();
const href =
  "https://www.douban.com/topic/create?subject_id=101&subject_type=tv&subtype=subject_discussion";
const mount = async () => {
  await act(async () => {
    render(
      <DiscussionComposeModal
        href={href}
        kind="forum"
        onClose={vi.fn<() => void>()}
        onLoginRequired={vi.fn<(action: string) => void>()}
        onPublished={onPublished}
        sourceId="101"
        target={{
          title: "剧集",
          poster: "",
          official: false,
          rules: "",
          tab: "",
          episode: "2",
          episodes: [{ value: "2", label: "第2集" }],
        }}
      />,
      root
    );
    await Promise.resolve();
  });
};
const find = <T extends HTMLElement>(selector: string) => {
  const el = root.querySelector<T>(selector);
  if (!el) {
    throw new Error(`未找到 ${selector}`);
  }
  return el;
};
const click = async (label: string) => {
  const button = [...root.querySelectorAll("button")].find(
    (node) =>
      node.textContent.trim() === label ||
      node.getAttribute("aria-label") === label
  );
  if (!button) {
    throw new Error(`未找到按钮 ${label}`);
  }
  await act(async () => {
    button.click();
    await Promise.resolve();
  });
};
const fill = () => {
  act(() => {
    const title = find<HTMLTextAreaElement>('[aria-label="讨论标题"]');
    title.value = "这段镜头的含义";
    title.dispatchEvent(new Event("input", { bubbles: true }));
  });
  act(() => {
    const p = find("[data-text-id]");
    p.textContent = "这一集的构图";
    p.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
};
const escape = () =>
  act(() => {
    document.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      })
    );
  });
describe("discussion compose studio", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    document.body.append(root);
    vi.mocked(loadDiscussionComposeSession).mockResolvedValue({
      href,
      id: "101",
      ck: "fixture",
      userId: "42",
      uploadAuthToken: "",
      kind: "forum",
      title: "剧集",
      episodes: [],
      tabs: [],
    });
  });
  afterEach(() => {
    act(() => render(null, root));
    root.remove();
    localStorage.clear();
  });

  it("validates empty submissions and returns from read-only preview", async () => {
    await mount();
    await click("发布讨论");
    expect(createDiscussionTopic).not.toHaveBeenCalled();
    fill();
    await click("排版预览");
    expect(root.querySelector("textarea")).toBeNull();
    expect(root.textContent).toContain("这一集的构图");
    escape();
    expect(find<HTMLTextAreaElement>("textarea").value).toBe("这段镜头的含义");
  });

  it("retains title and selected episode across failure and retry", async () => {
    vi.mocked(createDiscussionTopic)
      .mockRejectedValueOnce(new Error("请稍后重试"))
      .mockResolvedValueOnce({
        url: "https://movie.douban.com/subject/101/discussion/42/",
      });
    await mount();
    fill();
    await click("发布讨论");
    expect(root.textContent).toContain("请稍后重试");
    expect(find<HTMLTextAreaElement>("textarea").value).toBe("这段镜头的含义");
    expect(createDiscussionTopic).toHaveBeenCalledWith(
      expect.objectContaining({ id: "101" }),
      expect.objectContaining({
        episode: 2,
        title: "这段镜头的含义",
        content: expect.objectContaining({
          blocks: expect.arrayContaining([
            expect.objectContaining({ text: "这一集的构图" }),
          ]),
        }),
      }),
      expect.any(AbortSignal)
    );
    await click("发布讨论");
    expect(root.textContent).toContain("发布成功");
    await click("返回讨论");
    expect(onPublished).toHaveBeenCalledOnce();
  });

  it("guards dismissal and resets history and dirty state when clearing", async () => {
    await mount();
    fill();
    escape();
    expect(root.textContent).toContain("关闭前保存草稿");
    await click("继续编辑");
    await click("清空草稿");
    await click("清空");
    expect(find<HTMLTextAreaElement>("textarea").value).toBe("");
    expect(find("[data-text-id]").textContent).toBe("");
    expect(
      find<HTMLButtonElement>('[aria-label="撤销"]').disabled
    ).toBeTruthy();
    escape();
    expect(root.textContent).not.toContain("关闭前保存草稿");
  });

  it("lets a failed session retry, and keeps the document on captcha cancel", async () => {
    vi.mocked(loadDiscussionComposeSession).mockRejectedValueOnce(
      new Error("暂时无法打开")
    );
    vi.mocked(createDiscussionTopic).mockRejectedValueOnce(
      new DiscussionCaptchaError(
        "100",
        "https://turing.captcha.qcloud.com/TCaptcha.js"
      )
    );
    await mount();
    expect(root.textContent).toContain("暂时无法打开");
    await click("重试");
    fill();
    await click("发布讨论");
    await click("取消验证");
    expect(find("[data-text-id]").textContent).toBe("这一集的构图");
    expect(createDiscussionTopic).toHaveBeenCalledOnce();
  });
});
