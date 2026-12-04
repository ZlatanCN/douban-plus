import { render } from "preact";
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

const discussionPage = (markup: string, finalUrl = href) => ({
  finalUrl,
  responseText: `
    <div id="content">
      <h1>93分钟还是91啊？</h1>
      <div class="post-content"><div id="link-report"><div>讨论正文样本</div></div></div>
      <div class="footer-sharing">${markup}</div>
    </div>`,
  status: 200,
});

const discussion = (authRevision: number) => (
  <DiscussionModal
    authRevision={authRevision}
    loggedIn
    onClose={() => {}}
    onLoginRequired={() => {}}
    topic={{ href, replies: 4, title: "93分钟还是91啊？" }}
  />
);

const openDiscussion = async (markup: string) => {
  vi.mocked(gmGetResponse).mockResolvedValue(discussionPage(markup));
  const root = renderIntoRoot(discussion(0));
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
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it("retains previously read discussion pages when login refreshes the first page", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const firstPage =
      '<div class="comment-item" data-cid="1"><div class="content"><p>第一页回应</p></div></div>';
    const secondPage =
      '<div class="comment-item" data-cid="31"><div class="content"><p>第二页回应</p></div></div>';
    const firstMarkup = `${responses(firstPage)}<div class="paginator"><a href="?start=30#comments">2</a></div>`;
    const root = await openDiscussion(firstMarkup);
    vi.mocked(gmGetResponse).mockResolvedValueOnce(
      discussionPage(responses(secondPage), `${href}?start=30`)
    );
    const more = [...root.querySelectorAll("button, a")].find(
      (element) => element.textContent?.trim() === "加载更多回应"
    );
    if (!(more instanceof HTMLElement)) {
      throw new TypeError("Missing discussion pagination control");
    }
    more.click();
    await vi.waitFor(() => expect(root.textContent).toContain("第二页回应"));
    vi.mocked(gmGetResponse).mockResolvedValueOnce(
      discussionPage(firstMarkup.replace("第一页回应", "已刷新第一页回应"))
    );
    render(discussion(1), root);
    await vi.waitFor(() =>
      expect(root.textContent).toContain("已刷新第一页回应")
    );
    expect(root.textContent).toContain("第二页回应");
    expect(root.textContent).not.toContain("加载更多回应");
  });

  it("renders Bilibili video embeds inside the discussion body", async () => {
    vi.mocked(gmGetResponse).mockResolvedValue({
      finalUrl: href,
      responseText: `
        <div id="content">
          <h1>导演正面回应了李小龙部分</h1>
          <div class="post-content">
            <div id="link-report">
              <div>
                <p>视频链接：</p>
                <div class="video-wrapper">
                  <div class="video-player-iframe">
                    <iframe
                      allow="fullscreen"
                      allowfullscreen="allowfullscreen"
                      frameborder="0"
                      height="500"
                      scrolling="no"
                      src="https://www.bilibili.com/blackboard/html5mobileplayer.html?bvid=BV1zf4y1b7U8"
                      width="620"
                    ></iframe>
                    <div class="video-title">昆汀·塔伦蒂诺 再谈《好莱坞往事》中对“李小龙”形象塑造的争议！_哔哩哔哩_bilibili</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>`,
      status: 200,
    });

    const root = renderIntoRoot(discussion(0));
    const frame = await vi.waitFor(() => {
      const iframe = root.querySelector(".atv-discussion-post-body iframe");
      if (!iframe) {
        throw new Error("Missing embedded video iframe");
      }
      return iframe;
    });

    expect(frame.getAttribute("src")).toContain(
      "https://www.bilibili.com/blackboard/html5mobileplayer.html?bvid=BV1zf4y1b7U8"
    );
    expect(
      root.querySelector(".atv-discussion-post-body .video-title")?.textContent
    ).toContain("昆汀·塔伦蒂诺");
  });

  it.each([
    { matchingText: false, hash: "#c2" },
    { matchingText: true, hash: "" },
  ])(
    "keeps a draft without evidence that this submit wrote the response ($hash)",
    async ({ matchingText, hash }) => {
      const oldRow =
        '<div class="comment-item" data-cid="1"><div class="content"><p>原有回应</p></div></div>';
      const unseenText = matchingText ? "我自己的回应" : "其他人的回应";
      const otherRow = `<div class="comment-item" data-cid="2"><div class="content"><p>${unseenText}</p></div></div>`;
      const root = await openDiscussion(`
      ${responses(oldRow)}
      <form name="comment_form" action="add_comment"><input name="ck" value="token"></form>
    `);
      vi.mocked(gmPostResponse).mockResolvedValueOnce({
        finalUrl: `${href}${hash}`,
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
        expect(
          draft.form?.querySelector('button[type="submit"]')
        ).toHaveProperty("disabled", false)
      );
      draft.form?.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
      await vi.waitFor(() =>
        expect(root.textContent).toContain("未能确认回应是否发送成功")
      );
      expect(draft.value).toBe("我自己的回应");
      expect(root.textContent).toContain("原有回应");
      expect(
        [...root.querySelectorAll(".atv-photo-comment-copy")].map(
          (row) => row.textContent
        )
      ).toStrictEqual(["原有回应"]);
      expect(gmPostResponse).toHaveBeenCalledOnce();
    }
  );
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
