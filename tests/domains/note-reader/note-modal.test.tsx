import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as doulistModule from "@/domains/doulist";
import { NoteContentModal } from "@/domains/note-reader";
import * as noteApiModule from "@/domains/note-reader/note-api";
import type { NoteDetail } from "@/domains/note-reader/note-api";
import * as rexxarModule from "@/shared/utils/rexxar-comments";
import * as springsModule from "@/shared/utils/springs";

import { renderIntoRoot } from "../../helpers/render";

const makeDetail = (overrides: Partial<NoteDetail> = {}): NoteDetail => ({
  apiPath: "note/876325659",
  author: "BloodzBoi",
  authorHref: "https://www.douban.com/people/BloodzBoi/",
  authorId: "112233",
  avatar: "https://img3.doubanio.com/icon/up12345-1.jpg",
  bodyHtml:
    '<p>釜山电影节日记正文</p><div class="image-container"><div class="image-wrapper"><img src="https://img1.doubanio.com/view/note/l/public/p123.webp" alt="海云台日落" /></div></div>',
  canCollect: true,
  canLike: true,
  canReshare: true,
  collected: false,
  collects: 9,
  copyright: "© 本文版权归作者所有",
  currentUserId: "998877",
  date: "2025-10-02 23:36:59",
  edited: true,
  id: "876325659",
  ipLocation: "北京",
  liked: false,
  likes: 18,
  pageHref: "https://www.douban.com/note/876325659/",
  reshareParams: { object_id: "876325659", object_kind: "1015" },
  reshares: 4,
  tags: [{ href: "https://www.douban.com/tag/旅行", label: "旅行" }],
  title: "前几天去了釜山电影节",
  ...overrides,
});

const makeCommentPage = () => ({
  comments: [
    {
      author: {
        avatar: "",
        id: "112233",
        name: "BloodzBoi",
        url: "https://www.douban.com/people/BloodzBoi/",
      },
      createdAt: "2025-10-03 10:00:00",
      id: "c1",
      ipLocation: "北京",
      isAuthor: true,
      liked: false,
      likes: 2,
      nextReplyStart: 0,
      pendingReplies: [],
      reference: null,
      replies: [],
      repliesError: "",
      repliesLoading: false,
      text: "感谢大家来读这篇日记",
      totalReplies: 0,
    },
    {
      author: {
        avatar: "",
        id: "998877",
        name: "我自己",
        url: "https://www.douban.com/people/998877/",
      },
      createdAt: "2025-10-03 11:00:00",
      id: "c2",
      ipLocation: "上海",
      isAuthor: false,
      liked: false,
      likes: 0,
      nextReplyStart: 0,
      pendingReplies: [],
      reference: null,
      replies: [],
      repliesError: "",
      repliesLoading: false,
      text: "我自己的回应",
      totalReplies: 0,
    },
  ],
  count: 20,
  nextStart: 2,
  start: 0,
  total: 2,
});

const stubRexxar = () => {
  vi.spyOn(rexxarModule, "fetchRexxarCommentPage").mockResolvedValue(
    makeCommentPage()
  );
  vi.spyOn(rexxarModule, "canAddRexxarComment").mockResolvedValue(true);
};

describe(NoteContentModal, () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("renders skeleton while loading without visible loading text, then renders note content without external open button", async () => {
    stubRexxar();
    const deferred = Promise.withResolvers<NoteDetail>();
    vi.spyOn(noteApiModule, "readNotePage").mockReturnValue(deferred.promise);

    const root = renderIntoRoot(
      <NoteContentModal
        isAuthenticated
        note={{
          href: "https://www.douban.com/note/876325659/",
          id: "876325659",
          replyCount: 7,
          title: "前几天去了釜山电影节",
        }}
        onClose={() => {}}
      />
    );

    expect(root.querySelector(".atv-reader-article-skeleton")).not.toBeNull();
    expect(root.querySelector("output.atv-sr-only")?.textContent).toBe(
      "正在加载日记"
    );

    await act(() => {
      deferred.resolve(makeDetail());
    });

    await vi.waitFor(() =>
      expect(root.textContent).toContain("釜山电影节日记正文")
    );
    expect(root.querySelector(".atv-note-meta-pill")?.textContent).toBe(
      "已编辑"
    );
    expect(
      root.querySelector('a[href="https://www.douban.com/note/876325659/"]')
    ).toBeNull();
  });

  it("opens shared PosterModal lightbox when an inline note image is clicked", async () => {
    stubRexxar();
    vi.spyOn(noteApiModule, "readNotePage").mockResolvedValue(makeDetail());

    const root = renderIntoRoot(
      <NoteContentModal
        isAuthenticated
        note={{
          href: "https://www.douban.com/note/876325659/",
          id: "876325659",
          title: "前几天去了釜山电影节",
        }}
        onClose={() => {}}
      />
    );

    await vi.waitFor(() =>
      expect(root.querySelector(".atv-note-modal-body img")).not.toBeNull()
    );
    const img = root.querySelector<HTMLImageElement>(
      ".atv-note-modal-body img"
    );
    await act(() => {
      img?.click();
    });

    const poster = root.querySelector("#atv-poster-modal .atv-modal-img");
    expect(poster?.getAttribute("src")).toBe(
      "https://img1.doubanio.com/view/note/l/public/p123.webp"
    );
    expect(poster?.getAttribute("alt")).toBe("海云台日落");
  });

  it("supports optimistic note like with rollback on error and reshare submission", async () => {
    stubRexxar();
    vi.spyOn(noteApiModule, "readNotePage").mockResolvedValue(makeDetail());
    const reactionSpy = vi
      .spyOn(doulistModule, "setRexxarReaction")
      .mockRejectedValueOnce(new Error("network"));
    const reshareSpy = vi
      .spyOn(noteApiModule, "reshareNote")
      .mockResolvedValue();

    const root = renderIntoRoot(
      <NoteContentModal
        isAuthenticated
        note={{
          href: "https://www.douban.com/note/876325659/",
          id: "876325659",
          title: "前几天去了釜山电影节",
        }}
        onClose={() => {}}
      />
    );

    await vi.waitFor(() =>
      expect(root.textContent).toContain("釜山电影节日记正文")
    );
    const toggle = root.querySelector<HTMLButtonElement>(".atv-reader-toggle");
    await act(() => {
      toggle?.click();
    });

    const likeBtn = root.querySelector<HTMLButtonElement>(
      'button[aria-label^="点赞（18）"]'
    );
    await act(() => {
      likeBtn?.click();
    });

    await vi.waitFor(() =>
      expect(root.textContent).toContain("点赞状态更新失败，请重试")
    );
    expect(reactionSpy).toHaveBeenCalledWith("note/876325659", true);
    expect(
      root
        .querySelector('button[aria-label^="点赞（18）"]')
        ?.getAttribute("aria-pressed")
    ).toBe("false");

    const reshareSummary = root.querySelector<HTMLElement>(
      'summary[aria-label="转发日记（4）"]'
    );
    await act(() => {
      reshareSummary?.click();
    });
    const submitReshare = [
      ...root.querySelectorAll<HTMLButtonElement>("button"),
    ].find((btn) => btn.textContent?.trim() === "转发");
    await act(() => {
      submitReshare?.click();
    });

    await vi.waitFor(() => expect(reshareSpy).toHaveBeenCalledOnce());
    expect(
      root.querySelector('summary[aria-label="转发日记（5）"]')
    ).not.toBeNull();
  });

  it("renders author badge, IP location, comment like, and inline delete for own comments", async () => {
    stubRexxar();
    vi.spyOn(noteApiModule, "readNotePage").mockResolvedValue(makeDetail());
    const reactCommentSpy = vi
      .spyOn(rexxarModule, "reactRexxarComment")
      .mockResolvedValue({ liked: true, likes: 3 });
    const deleteCommentSpy = vi
      .spyOn(rexxarModule, "deleteRexxarComment")
      .mockResolvedValue();

    const root = renderIntoRoot(
      <NoteContentModal
        isAuthenticated
        note={{
          href: "https://www.douban.com/note/876325659/",
          id: "876325659",
          title: "前几天去了釜山电影节",
        }}
        onClose={() => {}}
      />
    );

    await vi.waitFor(() =>
      expect(root.textContent).toContain("釜山电影节日记正文")
    );
    await act(() => {
      root.querySelector<HTMLButtonElement>(".atv-reader-toggle")?.click();
    });
    await vi.waitFor(() =>
      expect(root.textContent).toContain("感谢大家来读这篇日记")
    );

    expect(root.querySelector(".atv-comment-author-badge")?.textContent).toBe(
      "作者"
    );
    expect(root.textContent).toContain("2025-10-03 10:00:00 · 北京");

    const commentLikeBtn = root.querySelector<HTMLButtonElement>(
      'button[aria-label="赞BloodzBoi的回应"]'
    );
    await act(() => {
      commentLikeBtn?.click();
    });
    await vi.waitFor(() => expect(reactCommentSpy).toHaveBeenCalledOnce());

    const deleteButtons = root.querySelectorAll<HTMLButtonElement>(
      'button[aria-label="删除回应"]'
    );
    expect(deleteButtons).toHaveLength(1);
    await act(() => {
      deleteButtons[0]?.click();
    });
    const confirmDelete = root.querySelector<HTMLButtonElement>(
      ".atv-comment-delete-confirm-btn"
    );
    await act(() => {
      confirmDelete?.click();
    });
    await vi.waitFor(() => expect(deleteCommentSpy).toHaveBeenCalledOnce());
  });

  it("does not replay article entrance animation when liking or unliking the note", async () => {
    stubRexxar();
    vi.spyOn(noteApiModule, "readNotePage").mockResolvedValue(makeDetail());
    const entranceSpy = vi.spyOn(springsModule, "playEntrance");
    vi.spyOn(doulistModule, "setRexxarReaction")
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    const root = renderIntoRoot(
      <NoteContentModal
        isAuthenticated
        note={{
          href: "https://www.douban.com/note/876325659/",
          id: "876325659",
          title: "前几天去了釜山电影节",
        }}
        onClose={() => {}}
      />
    );

    await vi.waitFor(() =>
      expect(root.textContent).toContain("釜山电影节日记正文")
    );
    const bodyCallsAfterLoad = entranceSpy.mock.calls.filter(
      ([, config]) => config === springsModule.springConfigs.reviewBodyEntrance
    ).length;
    expect(bodyCallsAfterLoad).toBe(1);

    await act(() => {
      root.querySelector<HTMLButtonElement>(".atv-reader-toggle")?.click();
    });
    await act(() => {
      root
        .querySelector<HTMLButtonElement>('button[aria-label^="点赞（18）"]')
        ?.click();
    });
    await vi.waitFor(() =>
      expect(
        root.querySelector('button[aria-label^="取消点赞（19）"]')
      ).not.toBeNull()
    );
    await act(() => {
      root
        .querySelector<HTMLButtonElement>(
          'button[aria-label^="取消点赞（19）"]'
        )
        ?.click();
    });
    await vi.waitFor(() =>
      expect(
        root.querySelector('button[aria-label^="点赞（18）"]')
      ).not.toBeNull()
    );

    const bodyCallsAfterToggle = entranceSpy.mock.calls.filter(
      ([, config]) => config === springsModule.springConfigs.reviewBodyEntrance
    ).length;
    expect(bodyCallsAfterToggle).toBe(1);
  });
});
