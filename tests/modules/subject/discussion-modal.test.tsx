import { afterEach, describe, expect, it, vi } from "vitest";

import { DiscussionModal } from "@/modules/subject/discussions/discussion-modal";
import { gmGetResponse, gmPostResponse } from "@/shared/utils/request";

import { renderIntoRoot } from "../../helpers/render";

vi.mock(import("@/shared/utils/request"), async (importOriginal) => ({
  ...(await importOriginal()),
  gmGetResponse: vi.fn<typeof gmGetResponse>(),
  gmPostResponse: vi.fn<typeof gmPostResponse>(),
}));

const href = "https://movie.douban.com/subject/1308817/discussion/637576688/";

const openDiscussion = async (collectionMarkup: string) => {
  vi.mocked(gmGetResponse).mockResolvedValue({
    finalUrl: href,
    responseText: `
      <div id="content">
        <h1>93分钟还是91啊？</h1>
        <div class="post-content"><div id="link-report"><div>讨论正文样本</div></div></div>
        <div class="footer-sharing">${collectionMarkup}</div>
      </div>`,
    status: 200,
  });
  const root = renderIntoRoot(
    <DiscussionModal
      authRevision={0}
      loggedIn
      onClose={() => {}}
      onLoginRequired={() => {}}
      topic={{ href, replies: 4, title: "93分钟还是91啊？" }}
    />
  );
  await vi.waitFor(() => expect(root.textContent).toContain("讨论正文样本"));
  const toggle = root.querySelector<HTMLButtonElement>(".atv-reader-toggle");
  toggle?.click();
  await vi.waitFor(() =>
    expect(toggle?.getAttribute("aria-expanded")).toBe("true")
  );
  return root;
};

const responses = (rows: string) => `<div id="comments">${rows}</div>`;

describe(DiscussionModal, () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it("keeps a draft when the response anchor points to unrelated content", async () => {
    const oldRow =
      '<div class="comment-item" data-cid="1"><div class="content"><p>原有回应</p></div></div>';
    const otherRow =
      '<div class="comment-item" data-cid="2"><div class="content"><p>其他人的回应</p></div></div>';
    const root = await openDiscussion(`
      ${responses(oldRow)}
      <form name="comment_form" action="add_comment"><input name="ck" value="token"></form>
    `);
    vi.mocked(gmPostResponse).mockResolvedValueOnce({
      finalUrl: `${href}#c2`,
      responseText: responses(oldRow + otherRow),
      status: 200,
    });
    root
      .querySelector<HTMLButtonElement>('button[aria-label="写下回应"]')
      ?.click();
    const draft = await vi.waitFor(() => {
      const input = root.querySelector("textarea");
      if (!input) {
        throw new Error("Missing response input");
      }
      return input;
    });
    draft.value = "我自己的回应";
    draft.dispatchEvent(new Event("input", { bubbles: true }));
    await vi.waitFor(() =>
      expect(draft.form?.querySelector('button[type="submit"]')).toHaveProperty(
        "disabled",
        false
      )
    );
    draft.form?.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true })
    );
    await vi.waitFor(() =>
      expect(root.textContent).toContain("未能确认回应是否发送成功")
    );
    expect(draft.value).toBe("我自己的回应");
    expect(root.textContent).toContain("原有回应");
    expect(root.textContent).not.toContain("其他人的回应");
    expect(gmPostResponse).toHaveBeenCalledOnce();
  });
});

describe("DiscussionModal collections", () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it("shows the collection icon when the native page ships only a mount node", async () => {
    const root = await openDiscussion('<div class="lesta-trigger-root"></div>');
    await vi.waitFor(() =>
      expect(
        root.querySelector('summary[aria-label="收藏到豆列"]')
      ).not.toBeNull()
    );
  });

  it("honors explicitly disabled collection even when the mount node exists", async () => {
    const root = await openDiscussion(`
      <div class="lesta-trigger-root"></div>
      <script>var __LESTA_CONFIG__ = { disabled: true };</script>
    `);
    expect(root.querySelector(".atv-discussion-collections")).toBeNull();
  });
});
