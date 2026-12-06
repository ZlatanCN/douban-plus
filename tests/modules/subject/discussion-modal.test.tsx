import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DiscussionModal } from "@/modules/subject/discussions/discussion-modal";
import { gmGet, gmGetResponse, gmPostResponse } from "@/shared/utils/request";

import { renderIntoRoot } from "../../helpers/render";

vi.mock(import("@/shared/utils/request"), async (importOriginal) => ({
  ...(await importOriginal()),
  gmGet: vi.fn<typeof gmGet>(),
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

const discussion = (authRevision: number, topicHref = href) => (
  <DiscussionModal
    authRevision={authRevision}
    loggedIn
    onClose={() => {}}
    onLoginRequired={() => {}}
    topic={{ href: topicHref, replies: 4, title: "93分钟还是91啊？" }}
  />
);

const openDiscussionReplies = async (topicHref = href) => {
  const root = renderIntoRoot(discussion(0, topicHref));
  await vi.waitFor(() => expect(root.textContent).toContain("讨论正文样本"));
  const toggle = root.querySelector<HTMLButtonElement>(".atv-reader-toggle");
  toggle?.click();
  await vi.waitFor(() =>
    expect(toggle?.getAttribute("aria-expanded")).toBe("true")
  );
  return root;
};

const openDiscussion = (markup: string) => {
  vi.mocked(gmGetResponse).mockResolvedValue(discussionPage(markup));
  return openDiscussionReplies();
};

const responses = (rows: string) => `<div id="comments">${rows}</div>`;

const groupReplies = (id: number, content: string) => `
  <ul id="comments"><li class="comment-item" data-cid="${id}">
    <div class="reply-content"><div class="markdown"><p>${content}</p></div></div>
  </li></ul>`;

const groupPager = (nextHref: string) =>
  `<div class="paginator"><span class="next"><a href="${nextHref}">后页&gt;</a></span></div>`;

const groupPage = (finalUrl: string, markup: string) => ({
  finalUrl,
  responseText: `<div id="content"><h1>小组话题</h1>${markup}</div>`,
  status: 200,
});

const loadMoreReplies = (root: HTMLElement) => {
  const control = [...root.querySelectorAll("button, a")].find(
    (element) => element.textContent?.trim() === "加载更多回应"
  );
  if (!(control instanceof HTMLElement)) {
    throw new TypeError("Missing discussion pagination control");
  }
  control.click();
};

describe(DiscussionModal, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it("keeps quoted images in the quote without carrying native control text into it", async () => {
    const root = await openDiscussion(
      responses(`
      <div class="comment-item" data-cid="30274297"><div class="content">
        <div class="reply-quote">
          <span class="short">引用文字</span>
          <div class="all"><span>引用文字</span>
            <div class="cmt-img-wrapper"><div class="cmt-img">
              <img data-orig="https://img3.doubanio.com/view/photo/large/public/p2876652668.webp">
              <a class="view-raw">+</a><img class="loading" src="https://img3.doubanio.com/pics/loading.gif">
            </div></div>
          </div>
          <span class="pubdate"><a href="https://www.douban.com/people/example/">原作者</a></span>
        </div>
        <p>当前回应</p>
        <div class="cmt-img"><img src="https://img3.doubanio.com/view/photo/large/public/p123.webp"></div>
      </div></div>`)
    );
    const quote = root.querySelector(".atv-comment-quote");
    expect(quote?.querySelector("p")?.textContent).toBe("引用文字");
    expect(quote?.querySelector("img")?.getAttribute("src")).toContain(
      "p2876652668.webp"
    );
    const bodyImages = root.querySelectorAll(
      ".atv-photo-comment > .atv-comment-attachments img"
    );
    expect(
      Array.from(bodyImages, (img) => img.getAttribute("src"))
    ).toStrictEqual([
      "https://img3.doubanio.com/view/photo/large/public/p123.webp",
    ]);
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
    loadMoreReplies(root);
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

  it("loads legacy group replies when later pages omit the discussion body", async () => {
    vi.stubGlobal("IntersectionObserver", undefined);
    const groupHref = "https://www.douban.com/group/topic/309230552/";
    const secondHref = `${groupHref}?_spm_id=MjYyODgzMzU0&start=100`;
    const lastHref = `${groupHref}?_spm_id=MjYyODgzMzU0&start=200`;
    vi.mocked(gmGetResponse)
      .mockResolvedValueOnce(
        groupPage(
          groupHref,
          `<div id="topic-content"><div id="link-report"><div class="rich-content">讨论正文样本</div></div></div>
           ${groupReplies(1, "首屏小组回应")}${groupPager(secondHref)}`
        )
      )
      .mockResolvedValueOnce(
        groupPage(
          secondHref,
          `${groupReplies(101, "后页小组回应")}${groupPager(lastHref)}`
        )
      )
      .mockResolvedValueOnce(
        groupPage(lastHref, groupReplies(201, "末页小组回应"))
      );
    const root = await openDiscussionReplies(groupHref);

    loadMoreReplies(root);
    await vi.waitFor(() => {
      expect(root.textContent).not.toContain("回应加载失败");
      expect(root.textContent).toContain("后页小组回应");
    });
    loadMoreReplies(root);
    await vi.waitFor(() => expect(root.textContent).toContain("末页小组回应"));
    expect(root.textContent).toContain("首屏小组回应");
    expect(root.textContent).toContain("后页小组回应");
    expect(root.textContent).toContain("讨论正文样本");
    expect(root.textContent).not.toContain("加载更多回应");
    expect(
      vi.mocked(gmGetResponse).mock.calls.map(([url]) => url)
    ).toStrictEqual([groupHref, secondHref, lastHref]);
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

const openModernDiscussion = () => {
  const modernHref = "https://www.douban.com/topic/498779535/";
  vi.mocked(gmGetResponse).mockResolvedValue({
    finalUrl: modernHref,
    responseText:
      '<div id="content"><h1>新版话题</h1><div id="topic-content"><div class="topic-richtext"><p>新版话题正文</p></div></div></div>',
    status: 200,
  });
  return renderIntoRoot(
    <DiscussionModal
      authRevision={0}
      loggedIn
      onClose={() => {}}
      onLoginRequired={() => {}}
      topic={{ href: modernHref, title: "新版话题" }}
    />
  );
};

describe("modern discussion responses", () => {
  afterEach(() => vi.resetAllMocks());

  it("keeps the article readable and retries only the failed response request", async () => {
    let fail = true;
    vi.mocked(gmGet).mockImplementation((url) => {
      if (url.includes("/allow_comment")) {
        return Promise.resolve('{"allow_comment":true}');
      }
      if (fail) {
        return Promise.reject(new Error("request failed"));
      }
      return Promise.resolve(
        '{"comments":[{"id":"586","text":"新版回应样本"}],"total":1}'
      );
    });
    const root = openModernDiscussion();
    await vi.waitFor(() => expect(root.textContent).toContain("新版话题正文"));
    root.querySelector<HTMLButtonElement>(".atv-reader-toggle")?.click();
    const retry = await vi.waitFor(() => {
      const button = root.querySelector<HTMLButtonElement>(
        ".atv-photo-comments-state button"
      );
      expect(button).not.toBeNull();
      return button;
    });
    fail = false;
    retry?.click();
    await vi.waitFor(() => expect(root.textContent).toContain("新版回应样本"));
    expect(gmGetResponse).toHaveBeenCalledOnce();
  });

  it("retains the draft and prevents repeating an unconfirmed response", async () => {
    vi.mocked(gmGet).mockImplementation((url) =>
      Promise.resolve(
        url.includes("/allow_comment")
          ? '{"allow_comment":true}'
          : '{"comments":[],"total":0}'
      )
    );
    vi.mocked(gmPostResponse).mockResolvedValue({
      finalUrl:
        "https://m.douban.com/rexxar/api/v2/group/topic/498779535/create_comment",
      responseText: "{}",
      status: 200,
    });
    const root = openModernDiscussion();
    await vi.waitFor(() => expect(root.textContent).toContain("还没有回应"));
    root.querySelector<HTMLButtonElement>(".atv-reader-toggle")?.click();
    root
      .querySelector<HTMLButtonElement>('button[aria-label="写下回应"]')
      ?.click();
    const draft = await vi.waitFor(() => {
      const input = root.querySelector("textarea");
      if (!input) {
        throw new Error("Missing discussion response input");
      }
      return input;
    });
    draft.value = "等待确认的回应";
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
    await vi.waitFor(() => expect(root.textContent).toContain("避免重复发送"));
    draft.form?.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true })
    );
    await vi.waitFor(() => expect(root.textContent).toContain("避免重复发送"));
    expect(draft.value).toBe("等待确认的回应");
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
