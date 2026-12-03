import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  PeopleArchiveGroup,
  PeopleBoardSection,
  PeopleFriendsSection,
  PeopleIdentity,
  PeopleProfile,
  PeopleStatusesSection,
} from "@/modules/people/domain";
import { AppendixSection } from "@/modules/people/presentation/appendix";
import { PeoplePage } from "@/modules/people/presentation/page";
import { StatusesSection } from "@/modules/people/presentation/statuses";
import * as nativeLoginModule from "@/shared/components/login-modal/native-login-frame";
import * as requestModule from "@/shared/utils/request";

import { createTestDoc } from "../../helpers/doc";
import { renderIntoRoot } from "../../helpers/render";

const flush = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

const BASE_IDENTITY: PeopleIdentity = {
  avatar: "https://img9.doubanio.com/icon/u54654285-86.jpg",
  bioEditAction: null,
  bioParagraphs: [[{ text: "digging music", type: "text" }]],
  bioText: "digging music",
  ck: "1LbU",
  createEntries: [],
  doumailHref: null,
  followGroups: [],
  followersCount: 120,
  followersHref: "https://www.douban.com/people/54654285/rev_contacts",
  followingCount: 45,
  followingHref: "https://www.douban.com/people/54654285/contacts",
  id: "54654285",
  ipLocation: "北京",
  isBlocked: false,
  isFollowing: false,
  joinDate: "2018-09-16",
  location: "北京",
  locationHref: null,
  name: "血男孩",
  perspective: "stranger",
  reportHref: "https://www.douban.com/misc/audit_report?type=account",
  settingsHref: null,
  signature: "full time digger",
  signatureEditAction: null,
  slug: "BloodzBoi",
  unbanHref: null,
};

const SAMPLE_STATUSES: PeopleStatusesSection = {
  allHref: "https://www.douban.com/people/54654285/statuses",
  items: [
    {
      actionPrefix: "听过",
      canDelete: false,
      canLike: true,
      canReshare: true,
      headline: "血男孩 听过 某张专",
      href: "https://www.douban.com/people/54654285/status/501/",
      liked: false,
      likes: 2,
      quote: "今晚循环十遍",
      replyCount: 1,
      sid: "501",
      stars: 4,
      targetHref: "https://music.douban.com/subject/100200/",
      targetTitle: "某张专",
      time: "2小时前",
    },
    {
      actionPrefix: "说",
      canDelete: true,
      canLike: false,
      canReshare: false,
      headline: "血男孩 说:",
      href: "https://www.douban.com/people/54654285/status/502/",
      liked: false,
      likes: 0,
      quote: "测试自删广播",
      replyCount: null,
      sid: "502",
      stars: null,
      targetHref: null,
      targetTitle: null,
      time: "昨天",
    },
  ],
};

const SAMPLE_BOARD: PeopleBoardSection = {
  allHref: "https://www.douban.com/people/54654285/board",
  canPost: true,
  items: [
    {
      author: "ucmg",
      authorHref: "https://www.douban.com/people/ucmg/",
      avatar: "https://img9.doubanio.com/icon/u12-1.jpg",
      canDelete: true,
      cid: "44052041",
      deleteHref:
        "https://www.douban.com/people/54654285/?del_comment=44052041&ck=1LbU",
      text: "旧留言一条",
      time: "2025-11-12 08:25",
    },
  ],
  postAction: "https://www.douban.com/people/54654285/",
};

const SAMPLE_FRIENDS: PeopleFriendsSection = {
  followingCount: 10,
  followingHref: "https://www.douban.com/people/54654285/contacts",
  items: [
    {
      avatar: "https://img3.doubanio.com/icon/up139444387-12.jpg",
      href: "https://www.douban.com/people/139444387/",
      name: "深焦DeepFocus",
    },
    {
      avatar: null,
      href: "https://www.douban.com/people/253594541/",
      name: "无头像友邻",
    },
  ],
  siteCount: 2,
  siteHref: "https://www.douban.com/people/54654285/contact_site",
};

const SAMPLE_ARCHIVES: PeopleArchiveGroup[] = [
  {
    allHref: "https://www.douban.com/people/54654285/groups",
    countText: "1",
    items: [
      {
        href: "https://www.douban.com/group/123/",
        img: "https://img3.doubanio.com/view/group/1.jpg",
        meta: "(468506)",
        title: "韩剧",
      },
    ],
    kind: "group",
    title: "小组",
  },
  {
    allHref: null,
    countText: "0",
    items: [],
    kind: "photo",
    title: "相册",
  },
];

const cleanups: (() => void)[] = [];

describe("StatusesSection & AppendixSection (#122)", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(requestModule, "getCk").mockReturnValue("1LbU");
  });

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
  });

  it("optimistically toggles like and rolls back with error toast on failure", async () => {
    const deferred = Promise.withResolvers<Response>();
    vi.spyOn(globalThis, "fetch").mockReturnValueOnce(deferred.promise);

    const root = renderIntoRoot(
      <StatusesSection
        isAuthenticated
        onRequireLogin={vi.fn<() => void>()}
        perspective="stranger"
        statuses={SAMPLE_STATUSES}
      />
    );
    cleanups.push(() => render(null, root));

    const likeBtn = root.querySelector<HTMLButtonElement>(
      'button[aria-pressed="false"]'
    );

    await act(() => {
      likeBtn?.click();
    });

    expect(likeBtn?.getAttribute("aria-pressed")).toBe("true");
    expect(likeBtn?.textContent).toContain("3");

    deferred.reject(new Error("网络异常"));
    await flush();

    expect(likeBtn?.getAttribute("aria-pressed")).toBe("false");
    expect(likeBtn?.textContent).toContain("2");
    expect(root.querySelector(".atv-people-toast")?.textContent).toContain(
      "网络异常"
    );
  });

  it("loads replies inline, submits optimistically, and keeps draft on reply failure", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        Response.json({
          can_add_comment: true,
          comments: [
            {
              author: {
                name: "友邻乙",
                url: "https://www.douban.com/people/2/",
              },
              create_time: "1小时前",
              id: "c1",
              text: "已有的回应",
            },
          ],
          count: 1,
        })
      )
      .mockResolvedValueOnce(
        Response.json({ code: 1002, msg: "无法提交回应" })
      );

    const root = renderIntoRoot(
      <StatusesSection
        isAuthenticated
        onRequireLogin={vi.fn<() => void>()}
        perspective="stranger"
        statuses={SAMPLE_STATUSES}
      />
    );
    cleanups.push(() => render(null, root));

    const replyBtn = root.querySelector<HTMLButtonElement>(
      'button[aria-label^="回应"]'
    );
    await act(() => {
      replyBtn?.click();
    });
    await flush();

    expect(root.textContent).toContain("已有的回应");

    const input = root.querySelector<HTMLTextAreaElement>(
      'textarea[placeholder="写下回应..."]'
    );
    expect(input).toBeTruthy();
    await act(() => {
      if (input) {
        input.value = "保留我的草稿";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });

    const form = input?.closest("form");
    await act(() => {
      form?.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
    });
    await flush();

    expect(root.querySelector(".atv-people-toast")?.textContent).toContain(
      "无法提交回应"
    );
    expect(
      root.querySelector<HTMLTextAreaElement>(
        'textarea[placeholder="写下回应..."]'
      )?.value
    ).toBe("保留我的草稿");
  });

  it("reshares with optional comment in stranger view and confirms delete in self view", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(Response.json({ r: 0, reshare_id: 777 }))
      .mockResolvedValueOnce(Response.json({ r: 0 }));

    const strangerRoot = renderIntoRoot(
      <StatusesSection
        isAuthenticated
        onRequireLogin={vi.fn<() => void>()}
        perspective="stranger"
        statuses={SAMPLE_STATUSES}
      />
    );

    const reshareBtn = strangerRoot.querySelector<HTMLButtonElement>(
      'button[aria-label="转发广播"]'
    );
    await act(() => {
      reshareBtn?.click();
    });

    const noteBox = strangerRoot.querySelector<HTMLTextAreaElement>(
      'textarea[placeholder="顺便说点什么（可选）"]'
    );
    await act(() => {
      if (noteBox) {
        noteBox.value = "强推";
        noteBox.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });

    const confirmReshare = strangerRoot.querySelector<HTMLButtonElement>(
      'button[aria-label="确认转发"]'
    );
    await act(() => {
      confirmReshare?.click();
    });
    await flush();

    expect(fetchSpy).toHaveBeenNthCalledWith(
      1,
      "/j/status/reshare",
      expect.objectContaining({
        body: new URLSearchParams({ ck: "1LbU", sid: "501", text: "强推" }),
      })
    );
    expect(
      strangerRoot.querySelector(".atv-people-toast")?.textContent
    ).toContain("已转发");
    render(null, strangerRoot);

    const selfRoot = renderIntoRoot(
      <StatusesSection
        isAuthenticated
        onRequireLogin={vi.fn<() => void>()}
        perspective="self"
        statuses={SAMPLE_STATUSES}
      />
    );
    cleanups.push(() => render(null, selfRoot));

    expect(selfRoot.querySelector('button[aria-label="转发广播"]')).toBeNull();
    const deleteBtn = selfRoot.querySelector<HTMLButtonElement>(
      'button[aria-label="删除广播"]'
    );
    await act(() => {
      deleteBtn?.click();
    });
    const confirmDel = [...selfRoot.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "确认删除"
    );
    await act(() => {
      confirmDel?.click();
    });
    await flush();

    expect(selfRoot.textContent).not.toContain("测试自删广播");
  });

  it("hides guestbook form with light hint when canPost is false and shows friends, followers, and non-empty archives", () => {
    const hiddenRoot = renderIntoRoot(
      <AppendixSection
        archives={SAMPLE_ARCHIVES}
        board={{ ...SAMPLE_BOARD, canPost: false }}
        friends={{ ...SAMPLE_FRIENDS, followingCount: null }}
        isAuthenticated
        onRequireLogin={vi.fn<() => void>()}
        profileIdentity={BASE_IDENTITY}
        title="社交与档案"
      />
    );
    cleanups.push(() => render(null, hiddenRoot));

    const text = hiddenRoot.textContent ?? "";
    const section = hiddenRoot.querySelector("#atv-people-appendix");
    expect(section?.firstElementChild?.textContent).toBe("社交与档案");
    expect(section?.querySelector(":scope > .atv-section-h-row")).toBeNull();
    expect(
      section?.querySelector(
        `.atv-people-tray-head a[href="${SAMPLE_BOARD.allHref}"]`
      )?.textContent
    ).toBe("全部");
    expect({
      hasAllFollowing: text.includes("全部关注"),
      hasClosedHint: text.includes("主人已关闭留言板，仅展示历史留言"),
      hasFollowers: text.includes("被关注 120"),
      hasFriend: text.includes("深焦DeepFocus"),
      hasGroupAndMeta: text.includes("韩剧") && text.includes("(468506)"),
      hasHiddenAlbum: text.includes("相册"),
      hasTextarea: Boolean(
        hiddenRoot.querySelector('textarea[placeholder="写下留言..."]')
      ),
    }).toStrictEqual({
      hasAllFollowing: true,
      hasClosedHint: true,
      hasFollowers: true,
      hasFriend: true,
      hasGroupAndMeta: true,
      hasHiddenAlbum: false,
      hasTextarea: false,
    });
  });

  it("posts guestbook message, calibrates items, and rolls back delete failure", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          `<div id="board"><ul class="mbt" id="comments"><li class="mbtrdot comment-item" data-cid="888"><a href="https://www.douban.com/people/184621143/">我自己</a><span class="pl">刚刚</span>新留言校对<div class="delete"><a href="https://www.douban.com/people/54654285/?del_comment=888&ck=1LbU">删除</a></div></li></ul></div>`,
          { status: 200 }
        )
      )
      .mockRejectedValueOnce(new Error("删除请求失败"));

    const activeRoot = renderIntoRoot(
      <AppendixSection
        archives={SAMPLE_ARCHIVES}
        board={SAMPLE_BOARD}
        friends={SAMPLE_FRIENDS}
        isAuthenticated
        onRequireLogin={vi.fn<() => void>()}
        profileIdentity={BASE_IDENTITY}
        title="社交与档案"
      />
    );
    cleanups.push(() => render(null, activeRoot));

    const textarea = activeRoot.querySelector<HTMLTextAreaElement>(
      'textarea[placeholder="写下留言..."]'
    );
    await act(() => {
      if (textarea) {
        textarea.value = "你好血男孩";
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    const form = textarea?.closest("form");
    await act(() => {
      form?.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
    });
    await flush();

    expect(activeRoot.textContent).toContain("新留言校对");
    expect(fetchSpy).toHaveBeenCalledOnce();

    const delBtn = activeRoot.querySelector<HTMLButtonElement>(
      'button[aria-label="删除留言"]'
    );
    await act(() => {
      delBtn?.click();
    });
    const confirmDel = [...activeRoot.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "确认删除"
    );
    await act(() => {
      confirmDel?.click();
    });
    await flush();

    expect(activeRoot.textContent).toContain("新留言校对");
    expect(
      activeRoot.querySelector(".atv-people-toast")?.textContent
    ).toContain("删除请求失败");
  });

  it("mounts StatusesSection & AppendixSection in PeoplePage and resumes action after login", async () => {
    let notifyLogin:
      | ((state: nativeLoginModule.NativeLoginAdoptionState) => void)
      | undefined;
    vi.spyOn(nativeLoginModule, "mountNativeLoginFrame").mockImplementation(
      (_host, onStateChange) => {
        notifyLogin = onStateChange;
        onStateChange({ kind: "ready" });
        return () => {};
      }
    );
    const getCkSpy = vi.spyOn(requestModule, "getCk").mockReturnValue("");
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ r: 0 }));

    const profile: PeopleProfile = {
      archives: SAMPLE_ARCHIVES,
      board: SAMPLE_BOARD,
      common: null,
      doulists: null,
      friends: SAMPLE_FRIENDS,
      identity: { ...BASE_IDENTITY, ck: null },
      notes: null,
      reviews: null,
      shelves: [],
      statuses: SAMPLE_STATUSES,
    };

    const { cleanup: docCleanup, doc } = createTestDoc(
      "<div id='db-usr-profile'></div>",
      "/people/BloodzBoi/"
    );
    cleanups.push(docCleanup);

    const root = renderIntoRoot(<PeoplePage doc={doc} profile={profile} />);
    cleanups.push(() => render(null, root));

    expect(root.textContent).not.toMatch(/条近期广播/u);
    const likeBtn = root.querySelector<HTMLButtonElement>(
      '#atv-people-statuses button[aria-pressed="false"]'
    );
    act(() => {
      likeBtn?.click();
    });

    await vi.waitFor(() => {
      expect(
        root.querySelector("#atv-login-modal-desc")?.textContent
      ).toContain("点赞该广播");
    });
    expect(fetchSpy).not.toHaveBeenCalled();

    getCkSpy.mockReturnValue("fresh-ck");
    act(() => {
      notifyLogin?.({ kind: "authenticated" });
    });

    await vi.waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        "/j/status/like",
        expect.objectContaining({
          body: new URLSearchParams({ ck: "fresh-ck", sid: "501" }),
        })
      );
    });
  });
});
