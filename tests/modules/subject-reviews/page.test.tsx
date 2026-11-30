import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SubjectReviewsPageData } from "@/modules/subject-reviews/domain";
import { SubjectReviewsPage } from "@/modules/subject-reviews/presentation/page";
import type { SubjectReviewsNavigationState } from "@/modules/subject-reviews/runtime/navigation";

import { createTestDoc, mockCookie } from "../../helpers/doc";

const data: SubjectReviewsPageData = {
  pagination: [],
  ratings: [
    {
      active: true,
      href: "https://movie.douban.com/subject/3016187/reviews?rating=",
      label: "全部",
      value: "",
    },
    {
      active: false,
      href: "https://movie.douban.com/subject/3016187/reviews?rating=5",
      label: "给5星的评论",
      value: "5",
    },
  ],
  reviewKind: "剧评",
  reviews: [
    {
      author: {
        avatar: null,
        href: "https://www.douban.com/people/a/",
        name: "大头",
      },
      content: "正文摘要",
      id: "4931491",
      ratingWord: "推荐",
      reply: null,
      spoiler: false,
      stars: 4,
      time: "2011-04-18",
      title: "影评标题",
      usefulCount: 21,
      uselessCount: 3,
    },
  ],
  sorts: [
    {
      active: true,
      href: "https://movie.douban.com/subject/3016187/reviews",
      label: "最受欢迎的",
      value: "hotest",
    },
    {
      active: false,
      href: "https://movie.douban.com/subject/3016187/reviews?sort=time",
      label: "最新发布的",
      value: "time",
    },
    {
      active: false,
      href: "https://movie.douban.com/subject/3016187/reviews?sort=follow",
      label: "我关注的",
      value: "follow",
    },
  ],
  subjectHref: "https://movie.douban.com/subject/3016187/",
  subjectId: "3016187",
  title: "权力的游戏 第一季",
  writeHref: "https://movie.douban.com/subject/3016187/new_review",
};

const navigation = (
  overrides: Partial<SubjectReviewsNavigationState> = {}
): SubjectReviewsNavigationState => ({
  data,
  dismissFailure: () => null,
  failure: null,
  navigate: () => null,
  pending: null,
  refresh: () => Promise.resolve(false),
  retry: () => null,
  version: 0,
  ...overrides,
});

describe(SubjectReviewsPage, () => {
  let root: HTMLElement | null = null;

  afterEach(() => {
    if (root) {
      render(null, root);
      root = null;
    }
    vi.unstubAllGlobals();
  });

  it("keeps review reading and action exits independent in the page", async () => {
    const reviewData: SubjectReviewsPageData = {
      ...data,
      reviews: [
        {
          ...data.reviews[0],
          reply: {
            href: "https://movie.douban.com/review/4931491/#comments",
            label: "4回应",
          },
        },
      ],
    };
    const { cleanup, doc } = createTestDoc(
      "<title>权力的游戏 第一季的剧评 (677)</title>",
      "/subject/3016187/reviews"
    );
    root = document.createElement("div");
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof globalThis.fetch>()
        .mockRejectedValue(new Error("network down"))
    );

    render(
      <SubjectReviewsPage
        doc={doc}
        navigation={navigation({ data: reviewData })}
      />,
      root
    );

    expect({
      authorHref: root
        .querySelector(".atv-review-author")
        ?.getAttribute("href"),
      backHref: root
        .querySelector(".atv-subject-reviews-back")
        ?.getAttribute("href"),
      openLabel: root
        .querySelector(".atv-review-open-button")
        ?.getAttribute("aria-label"),
      replyLabel: root.querySelector(".atv-review-reply")?.textContent,
      voteButtons: root.querySelectorAll(".atv-review-actions button").length,
      writeHref: root
        .querySelector(".atv-subject-reviews-write")
        ?.getAttribute("href"),
    }).toStrictEqual({
      authorHref: data.reviews[0].author.href,
      backHref: data.subjectHref,
      openLabel: "展开阅读：影评标题",
      replyLabel: reviewData.reviews[0].reply?.label,
      voteButtons: 2,
      writeHref: data.writeHref,
    });

    root.querySelector<HTMLButtonElement>(".atv-review-open-button")?.click();
    await vi.waitFor(() =>
      expect(
        root?.querySelector(".atv-review-modal-error a")?.getAttribute("href")
      ).toBe("https://movie.douban.com/review/4931491/")
    );
    expect(root.querySelector(".atv-review-modal-footer")).toBeNull();
    const layout = root.querySelector(".atv-review-comments-layout");
    expect(
      layout?.querySelector(".atv-review-modal-review-pane")
    ).not.toBeNull();
    expect(layout?.querySelector('[aria-label="影评评论列表"]')).not.toBeNull();
    expect(
      layout?.querySelectorAll(".atv-review-comment-votes button")
    ).toHaveLength(0);
    layout
      ?.querySelector<HTMLButtonElement>(".atv-review-reader-toggle")
      ?.click();
    layout
      ?.querySelector<HTMLButtonElement>(".atv-photo-comment-login button")
      ?.click();
    await vi.waitFor(() =>
      expect(root?.querySelector("#atv-login-modal-desc")?.textContent).toBe(
        "登录后才能评论这篇影评。"
      )
    );

    cleanup();
  });

  it("hides review voting while writing and restores it when collapsing the composer", async () => {
    const { cleanup, doc } = createTestDoc(
      "<title>权力的游戏 第一季的剧评</title>",
      "/subject/3016187/reviews"
    );
    const restoreCookie = mockCookie(doc, "ck=test");
    root = document.createElement("div");
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof globalThis.fetch>()
        .mockResolvedValue(
          new Response('<div class="review-content">影评正文</div>')
        )
    );
    try {
      render(<SubjectReviewsPage doc={doc} navigation={navigation()} />, root);
      root.querySelector<HTMLButtonElement>(".atv-review-open-button")?.click();
      await vi.waitFor(() =>
        expect(root?.querySelector(".atv-review-reader-toggle")).not.toBeNull()
      );
      root
        ?.querySelector<HTMLButtonElement>(".atv-review-reader-toggle")
        ?.click();
      await vi.waitFor(() =>
        expect(
          root?.querySelector(".atv-review-comment-dock-row")?.lastElementChild
            ?.className
        ).toBe("atv-review-comment-votes")
      );
      root
        .querySelector<HTMLButtonElement>(".atv-photo-comment-entry")
        ?.click();
      await vi.waitFor(() => {
        expect(root?.querySelector("#atv-review-comment-draft")).not.toBeNull();
        expect(root?.querySelector(".atv-review-comment-votes")).toBeNull();
      });
      const collapse = root.querySelector<HTMLButtonElement>(
        ".atv-photo-comment-composer-heading button"
      );
      expect(collapse?.textContent).toBe("收起");
      collapse?.click();
      await vi.waitFor(() => {
        expect(root?.querySelector("#atv-review-comment-draft")).toBeNull();
        expect(
          root?.querySelectorAll(".atv-review-comment-votes button")
        ).toHaveLength(2);
      });
    } finally {
      restoreCookie();
      cleanup();
    }
  });

  it.each([
    {
      action: "筛选影评",
      selector: ".atv-subject-reviews-option[href*='sort=time']",
    },
    {
      action: "查看我关注的影评",
      selector: ".atv-subject-reviews-option[href*='sort=follow']",
    },
    {
      action: "筛选影评",
      selector: ".atv-subject-reviews-option[href*='rating=5']",
    },
  ])(
    "opens the login modal for the unauthenticated $selector filter",
    async ({ action, selector }) => {
      const { cleanup, doc } = createTestDoc(
        "<title>权力的游戏 第一季的剧评 (677)</title>",
        "/subject/3016187/reviews"
      );
      const clearCookie = mockCookie(doc, "");
      root = document.createElement("div");

      render(<SubjectReviewsPage doc={doc} navigation={navigation()} />, root);
      const filter = root.querySelector<HTMLAnchorElement>(selector);
      expect(filter).not.toBeNull();
      filter?.click();

      await vi.waitFor(() =>
        expect(root?.querySelector("#atv-login-modal-desc")?.textContent).toBe(
          `登录后才能${action}。`
        )
      );

      clearCookie();
      cleanup();
    }
  );
});
