import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SubjectReview } from "@/domains/subject-reviews";
import { SubjectReviewsDrawer } from "@/modules/subject/reviews/subject-reviews-drawer";

const href = "https://movie.douban.com/subject/3016187/reviews";
const nativePage = (id: string, next?: string) =>
  new Response(`
  <main id="content"><h1>权力的游戏 第一季的剧评 (35)</h1>
  <div class="review-list"><div class="review-item" id="${id}">
    <div class="main-hd"><a class="name" href="/people/alice/">Alice</a><span class="allstar40"></span></div>
    <div class="main-bd"><h2><a href="/review/${id}/">原生影评 ${id}</a></h2>
      <div class="review-short"><div class="short-content">原生摘要</div></div>
      <div class="action"><a class="action-btn up disabled">23</a></div>
    </div>
  </div></div>
  ${next ? `<div class="paginator"><a href="${next}">2</a></div>` : ""}</main>`);

const root = document.createElement("div");

const mount = ({
  isTV = true,
  onWrite,
  optimisticReviews,
}: {
  isTV?: boolean;
  onWrite?: (trigger: HTMLButtonElement) => void;
  optimisticReviews?: readonly SubjectReview[];
} = {}) => {
  const onOpenReview =
    vi.fn<(review: unknown, trigger: HTMLButtonElement) => void>();
  document.body.append(root);
  render(
    <SubjectReviewsDrawer
      authRevision={0}
      doc={document}
      href={href}
      intro={false}
      isTV={isTV}
      loggedIn
      onClose={() => {}}
      onLoginRequired={() => {}}
      onOpenReview={onOpenReview}
      onReviewsLoaded={() => {}}
      {...(onWrite ? { onWrite } : {})}
      {...(optimisticReviews ? { optimisticReviews } : {})}
      overlayContent={null}
      renderVote={() => null}
      suspended={false}
    />,
    root
  );
  return onOpenReview;
};

const button = (label: string) =>
  [...root.querySelectorAll("button")].find(
    (item) => item.textContent?.trim() === label
  );

const openButtons = () =>
  root.querySelectorAll<HTMLButtonElement>(".atv-review-open-button");

describe("native review drawer", () => {
  afterEach(() => {
    render(null, root);
    root.remove();
    vi.unstubAllGlobals();
  });

  it("continues through a numbered native link and opens the parsed review", async () => {
    const fetchPage = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(nativePage("101", "?sort=hotest&start=20"))
      .mockResolvedValueOnce(nativePage("202"));
    vi.stubGlobal("fetch", fetchPage);
    const onOpenReview = mount();

    await vi.waitFor(() => expect(openButtons()).toHaveLength(1));
    const more = button("加载更多");
    await act(() => more?.click());
    await vi.waitFor(() => expect(openButtons()).toHaveLength(2));
    expect(fetchPage.mock.calls[1]?.[0]).toBe(`${href}?sort=hotest&start=20`);

    const [, row] = openButtons();
    row?.click();
    expect(onOpenReview).toHaveBeenCalledWith(
      expect.objectContaining({ id: "202", usefulCount: 23, voted: "useful" }),
      row
    );
  });

  it("keeps the first page and retries only the failed cursor once", async () => {
    const fetchPage = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(nativePage("101", "?sort=hotest&start=20"))
      .mockResolvedValueOnce(new Response("", { status: 500 }))
      .mockResolvedValueOnce(nativePage("202"));
    vi.stubGlobal("fetch", fetchPage);
    mount();
    await vi.waitFor(() => expect(openButtons()).toHaveLength(1));
    const [first] = openButtons();
    await act(() => button("加载更多")?.click());
    await vi.waitFor(() => expect(button("重新加载")).toBeDefined());
    expect(openButtons()[0]).toBe(first);
    const retry = button("重新加载");
    await act(() => {
      retry?.click();
      retry?.click();
    });
    await vi.waitFor(() => expect(openButtons()).toHaveLength(2));
    expect(openButtons()[0]).toBe(first);
    expect(button("重新加载")).toBeUndefined();
    expect(button("加载更多")).toBeUndefined();
    const cursor = `${href}?sort=hotest&start=20`;
    expect(fetchPage.mock.calls.slice(1).map(([url]) => url)).toStrictEqual([
      cursor,
      cursor,
    ]);
  });

  it("stops when the native pager switches the review sort", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(nativePage("101", "?sort=time&start=20"))
    );
    mount();
    await vi.waitFor(() =>
      expect(root.textContent).toContain("已显示全部 1 篇剧评")
    );
    expect(root.textContent).not.toContain("加载更多");
  });

  it("names the drawer after the subject kind", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(nativePage("101"))
    );
    mount();
    await vi.waitFor(() =>
      expect(root.textContent).toContain("已显示全部 1 篇剧评")
    );
    expect(
      root.querySelector(".atv-comments-drawer-title")?.textContent
    ).toContain("全部剧评");

    render(null, root);
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(nativePage("101"))
    );
    mount({ isTV: false });
    await vi.waitFor(() =>
      expect(root.textContent).toContain("已显示全部 1 篇影评")
    );
    expect(
      root.querySelector(".atv-comments-drawer-title")?.textContent
    ).toContain("全部影评");
  });

  it("renders a circular icon write button matching comments/discussions and prepends deduplicated optimistic reviews", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(nativePage("101"))
    );
    const onWrite = vi.fn<(trigger: HTMLButtonElement) => void>();
    const optimisticReviews: SubjectReview[] = [
      {
        author: {
          avatar: null,
          href: "https://www.douban.com/people/me/",
          name: "窑山村霸",
        },
        content: "刚发表的热乎剧评",
        href: "https://movie.douban.com/review/999/",
        id: "999",
        ratingWord: "力荐",
        reply: null,
        spoiler: false,
        stars: 5,
        time: "刚刚",
        title: "新发布标题",
        usefulCount: 0,
        uselessCount: 0,
      },
      {
        author: { avatar: null, href: null, name: "Alice" },
        content: "重复条目应去重",
        href: "https://movie.douban.com/review/101/",
        id: "101",
        ratingWord: "推荐",
        reply: null,
        spoiler: false,
        stars: 4,
        time: "刚刚",
        title: "原生影评 101",
        usefulCount: 0,
        uselessCount: 0,
      },
    ];

    mount({ isTV: true, onWrite, optimisticReviews });
    await vi.waitFor(() => expect(openButtons()).toHaveLength(2));

    const writeBtn = root.querySelector<HTMLButtonElement>(
      ".atv-comments-drawer-write"
    );
    expect({
      ariaLabel: writeBtn?.getAttribute("aria-label"),
      firstTitle: root.querySelector(".atv-review-title")?.textContent,
      hasPopup: writeBtn?.getAttribute("aria-haspopup"),
      textContent: writeBtn?.textContent?.trim(),
    }).toMatchObject({
      ariaLabel: "写剧评",
      firstTitle: expect.stringContaining("新发布标题"),
      hasPopup: "dialog",
      textContent: "",
    });

    await act(() => {
      writeBtn?.click();
    });
    expect(onWrite).toHaveBeenCalledWith(writeBtn);
  });
});
