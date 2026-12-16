import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { classifyDiscussions } from "@/domains/subject-discussions";
import { useDiscussionDrawerSession } from "@/modules/subject/discussions/subject-discussions-drawer";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

vi.mock(import("@/modules/subject/discussions/discussion-modal"), () => ({
  DiscussionModal: ({ onClose }: { onClose: () => void }) => (
    <ModalShell
      ariaLabel="话题测试"
      className=""
      id="mock-topic"
      onClose={onClose}
      surfaceClassName=""
      surfaceMotion="drawer"
    >
      <MockTopicClose />
    </ModalShell>
  ),
}));

const membershipApi = vi.hoisted(() => ({
  postGroupAction: vi.fn<(id: string, action: string) => Promise<void>>(),
  postJoin:
    vi.fn<(id: string, type: string, reason?: string) => Promise<void>>(),
  readGroupMembership: vi.fn<
    () => Promise<{
      canFollow: boolean;
      followed: boolean;
      joined: boolean;
      requested: boolean;
      joinType: string;
      quizUrl: string | undefined;
    }>
  >(),
  readJoinRequirement: vi.fn<() => Promise<{ approve_join_apply: string }>>(),
}));

vi.mock(
  import("@/modules/subject/discussions/group-membership-api"),
  () => membershipApi
);

const MockTopicClose = () => (
  <ModalCloseButton ariaLabel="关闭话题" onClick={useModalClose()} size={18} />
);

type Request = {
  data?: string;
  url: string;
  onload: (response: {
    finalUrl: string;
    responseText: string;
    status: number;
  }) => void;
};

const groupHref = "https://www.douban.com/group/653616/";
const forumHref = "https://movie.douban.com/subject/1292052/discussion/";
const groupInfo = '<div id="group-info"><h1>测试小组</h1></div>';
const needsJoin = '<div id="group-new-topic-bar">请先加入小组</div>';
const canPost =
  '<div id="group-new-topic-bar"><a href="new_topic">发起讨论</a></div>';
const page = (id: number, next?: number) => `
  <table class="olt"><tr><td><a href="https://www.douban.com/group/topic/${id}/">话题 ${id}</a></td></tr></table>
  ${next ? `<div class="paginator"><a rel="next" href="?start=${next}">下一页</a></div>` : ""}
`;

const abort = () => ({ abort: vi.fn<() => void>() });
const request = vi.hoisted(() => {
  const mock = vi.fn<(options: Request) => { abort: () => void }>();
  vi.stubGlobal("GM_xmlhttpRequest", mock);
  return mock;
});
const send = ({ onload, url }: Request, responseText: string) =>
  onload({ finalUrl: url, responseText, status: 200 });
const respond = (html: string) => {
  request.mockImplementationOnce((options) => {
    send(options, html);
    return abort();
  });
};

const onLoginRequired = vi.fn<(action: string, resume?: () => void) => void>();
const forumEntry =
  "https://www.douban.com/topic/create?subject_id=1292052&subtype=subject_discussion";
const forumPost = `<a class="bn-new-post" href="${forumEntry}">发起讨论</a>`;
const resumePosting = async (href: string, label: string) => {
  await go(label);
  const resume = onLoginRequired.mock.lastCall?.[1];
  expect(resume).toBeDefined();
  await act(() => resume?.());
  await mount(href, 1);
  await vi.waitFor(() => expect(request.mock.calls[1]).toBeDefined());
  const refresh = request.mock.calls[1]?.[0];
  if (!refresh) {
    throw new Error("Missing permission refresh");
  }
  return (html: string) => act(() => send(refresh, html));
};

const Harness = ({
  href,
  authRevision,
  startDiscussionHref,
}: {
  href: string;
  authRevision: number;
  startDiscussionHref?: string | undefined;
}) => {
  const drawer = useDiscussionDrawerSession();
  const source = classifyDiscussions(href);
  return (
    <>
      <a
        href={href}
        onClick={(event) => {
          event.preventDefault();
          if (source) {
            drawer.open({ source, trigger: event.currentTarget });
          }
        }}
      >
        查看全部
      </a>
      {drawer.render({
        authRevision,
        doc: document,
        loggedIn: authRevision > 0,
        loginModal: null,
        startDiscussionHref,
        onLoginRequired,
      })}
    </>
  );
};

const root = document.createElement("div");
const mount = (href: string, authRevision = 0, startDiscussionHref?: string) =>
  act(() =>
    render(
      <Harness
        authRevision={authRevision}
        href={href}
        startDiscussionHref={startDiscussionHref}
      />,
      root
    )
  );
const go = (label: string) =>
  act(() => {
    const control = [
      ...root.querySelectorAll<HTMLAnchorElement | HTMLButtonElement>(
        "a, button"
      ),
    ].find(
      (item) =>
        (item.getAttribute("aria-label") ?? item.textContent?.trim()) === label
    );
    expect(control).toBeDefined();
    control?.click();
  });
const open = async (href: string, authRevision = 0) => {
  await mount(href, authRevision);
  await go("查看全部");
};
const groupFilters = `
  <ul class="group-custom-tabs">
    <li><a href="${groupHref}#tabs">全部</a></li>
    <li><a href="${groupHref}?tab=2585#tabs">资讯动态</a></li>
  </ul>
  <ul class="tags-episode-dropdown-menu">
    <li><div class="tags-episode-group-full"><span class="tags-episode-item"><a href="${groupHref}#tabs">整部剧</a></span></div></li>
    <li><div class="tags-episode-group-full">
      <span class="tags-episode-item"><a href="${groupHref}?episode=28563#tabs">第一季</a></span>
      <span class="tags-episode-item"><a href="${groupHref}?episode=26690#tabs">S1E1</a></span>
    </div></li>
  </ul>`;
const withDate = (html: string, date: string) =>
  html.replace(
    "</td></tr>",
    `</td><td>作者</td><td>145</td><td>${date}</td></tr>`
  );
const selectFilter = async (label: string, value: string) => {
  const control = root.querySelector<HTMLSelectElement>(
    `select[aria-label="${label}"]`
  );
  if (!control) {
    throw new Error(`Missing ${label} select`);
  }
  await act(() => {
    control.value = value;
    control.dispatchEvent(new Event("change", { bubbles: true }));
  });
};

const joinButton = () =>
  root.querySelector<HTMLButtonElement>('button[aria-label="加入小组"]');
const groupSort = () => root.querySelector('[aria-label="小组讨论视图"]');
const row = (id: number) =>
  root.querySelector<HTMLAnchorElement>(`a[href$="/topic/${id}/"]`);

describe("subject discussion drawer", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      addEventListener: () => {},
      matches: query === "(prefers-reduced-motion: reduce)",
      media: query,
      removeEventListener: () => {},
    }));
    document.body.append(root);
    membershipApi.readGroupMembership.mockRejectedValue(
      new Error("test membership unavailable")
    );
  });

  afterEach(() => {
    render(null, root);
    root.remove();
    vi.unstubAllGlobals();
    vi.stubGlobal("GM_xmlhttpRequest", request);
    request.mockReset();
    onLoginRequired.mockClear();
    for (const mock of Object.values(membershipApi)) {
      mock.mockReset();
    }
  });

  it("offers only the two native forum sorts and uses their native URLs", async () => {
    respond(page(1));
    respond(page(2));
    await open(forumHref);
    const sort = root.querySelector('[aria-label="讨论排序"]');
    expect(
      Array.from(
        sort?.querySelectorAll("button") ?? [],
        (button) => button.textContent
      )
    ).toStrictEqual(["最多回应", "最新回应"]);
    expect(root.querySelector('[aria-label="讨论筛选"]')).toBeNull();
    await go("最多回应");
    expect(request.mock.calls.map(([options]) => options.url)).toStrictEqual([
      `${forumHref}?sort_by=time`,
      `${forumHref}?sort_by=vote`,
    ]);
  });

  it.each([groupHref, forumHref])(
    "opens login from the guest banner at %s",
    async (href) => {
      const html =
        href === groupHref
          ? page(1)
          : page(1).replace("/group/topic/", "/topic/");
      respond(`${groupInfo}${needsJoin}${html}`);
      await open(href);
      await vi.waitFor(() => expect(row(1)).toBeTruthy());
      expect(root.querySelector('a[aria-label="加入小组"]')).toBeNull();
      expect(root.textContent).not.toContain("已加入");
      await go("登录豆瓣");
      expect(onLoginRequired).toHaveBeenCalledWith("发布讨论");
    }
  );

  it("retries failed posting permission checks without replaying the list", async () => {
    respond(page(1));
    request.mockImplementation(abort);
    await open(forumHref);
    await resumePosting(forumHref, "发起讨论");
    const refresh = request.mock.calls[1]?.[0];
    await act(() =>
      refresh?.onload({ finalUrl: refresh.url, responseText: "", status: 500 })
    );
    await vi.waitFor(() => expect(root.textContent).toContain("请重试"));
    respond(`${forumPost}${page(99)}`);
    await go("发起讨论");
    await vi.waitFor(() =>
      expect(request.mock.lastCall?.[0].url).toBe(forumEntry)
    );
    expect(request).toHaveBeenCalledTimes(4);
  });

  it("keeps the login intent until the subject supplies a valid entry", async () => {
    respond(page(1));
    request.mockImplementation(abort);
    await open(forumHref);
    const finish = await resumePosting(forumHref, "发起讨论");
    await finish(page(2));
    await vi.waitFor(() =>
      expect(root.querySelector('[aria-label="发起讨论"]')).toBeNull()
    );
    await mount(forumHref, 1, `${forumEntry}&subject_id=5`);
    expect(request).toHaveBeenCalledTimes(2);
    await mount(forumHref, 1, forumEntry);
    await vi.waitFor(() =>
      expect(request.mock.lastCall?.[0].url).toBe(forumEntry)
    );
  });

  it("resumes once when the forum entry arrives after login without replacing the list", async () => {
    respond(page(1).replace("https://www.douban.com/group/topic/", forumHref));
    request.mockImplementation(abort);
    await open(forumHref);
    const first = await vi.waitFor(() => {
      const link = root.querySelector(`a[href$="/discussion/1/"]`);
      expect(link).toBeTruthy();
      return link;
    });
    const finish = await resumePosting(forumHref, "发起讨论");
    expect(request).toHaveBeenCalledTimes(2);
    await finish(`${forumPost}${page(99)}`);
    await vi.waitFor(() =>
      expect(request.mock.lastCall?.[0].url).toBe(forumEntry)
    );
    await mount(forumHref, 1);
    await act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    await vi.waitFor(() =>
      expect(root.querySelector("#atv-discussion-compose")).toBeNull()
    );
    await act(() => onLoginRequired.mock.lastCall?.[1]?.());
    expect(request).toHaveBeenCalledTimes(3);
    expect(first?.isConnected).toBeTruthy();
  });

  it("drops a pending post when the user opens a topic", async () => {
    respond(page(1).replace("https://www.douban.com/group/topic/", forumHref));
    request.mockImplementation(abort);
    await open(forumHref);
    const topic = await vi.waitUntil(() =>
      root.querySelector<HTMLAnchorElement>('a[href$="/discussion/1/"]')
    );
    const finish = await resumePosting(forumHref, "发起讨论");
    await act(() => topic.click());
    await finish(`${forumPost}${page(99)}`);
    expect(root.querySelector("#mock-topic")).toBeTruthy();
    await act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    await vi.waitFor(() =>
      expect(root.querySelector("#mock-topic")).toBeNull()
    );
    expect(root.querySelector("#atv-discussion-compose")).toBeNull();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("keeps a membership response received during a failed join", async () => {
    type State = Awaited<ReturnType<typeof membershipApi.readGroupMembership>>;
    const initial = Promise.withResolvers<State>();
    const join = Promise.withResolvers<State>();
    membershipApi.readGroupMembership
      .mockReturnValueOnce(initial.promise)
      .mockReturnValueOnce(join.promise);
    respond(`${groupInfo}${needsJoin}${page(1)}`);
    await open(groupHref, 1);
    await vi.waitFor(() => expect(row(1)).toBeTruthy());
    await go("加入小组");
    await act(() =>
      initial.resolve({
        canFollow: true,
        followed: false,
        joined: false,
        requested: false,
        joinType: "A",
        quizUrl: undefined,
      })
    );
    await act(() => join.reject(new Error("无法加入")));
    await vi.waitFor(() => expect(root.textContent).toContain("无法加入"));
    await go("小组发言");
    await vi.waitFor(() =>
      expect(root.textContent).toContain("加入小组后才能发言")
    );
  });

  it("ignores a previous login's join result after membership refresh", async () => {
    type State = Awaited<ReturnType<typeof membershipApi.readGroupMembership>>;
    const join = Promise.withResolvers<State>();
    const member = {
      canFollow: true,
      followed: false,
      joined: true,
      requested: false,
      joinType: "A",
      quizUrl: undefined,
    };
    membershipApi.readGroupMembership
      .mockResolvedValueOnce({ ...member, joined: false })
      .mockReturnValueOnce(join.promise)
      .mockResolvedValueOnce({ ...member, joined: false });
    respond(`${groupInfo}${needsJoin}${page(1)}`);
    await open(groupHref, 1);
    await vi.waitFor(() => expect(row(1)).toBeTruthy());
    await go("加入小组");
    respond(`${groupInfo}${needsJoin}${page(99)}`);
    await mount(groupHref, 2);
    await vi.waitFor(() =>
      expect(membershipApi.readGroupMembership).toHaveBeenCalledTimes(3)
    );
    await act(() => join.resolve(member));
    await go("小组发言");
    await vi.waitFor(() =>
      expect(root.textContent).toContain("加入小组后才能发言")
    );
    expect(request).toHaveBeenCalledTimes(2);
    expect(row(1)).toBeTruthy();
  });

  it("cancels a pending post when the forum sort changes", async () => {
    respond(page(1));
    request.mockImplementation(abort);
    await open(forumHref);
    const finish = await resumePosting(forumHref, "发起讨论");
    respond(
      forumPost +
        page(2).replace("https://www.douban.com/group/topic/", forumHref)
    );
    await go("最多回应");
    await finish(forumPost + page(3));
    await vi.waitFor(() =>
      expect(root.querySelector('a[href$="/discussion/2/"]')).toBeTruthy()
    );
    expect(request).toHaveBeenCalledTimes(3);
    await go("发起讨论");
    await vi.waitFor(() =>
      expect(request.mock.lastCall?.[0].url).toBe(forumEntry)
    );
    expect(request).toHaveBeenCalledTimes(4);
  });

  const resumeGroupPosting = async (joined: boolean) => {
    const membership =
      Promise.withResolvers<
        Awaited<ReturnType<typeof membershipApi.readGroupMembership>>
      >();
    membershipApi.readGroupMembership.mockReturnValue(membership.promise);
    respond(`${groupInfo}${needsJoin}${page(1)}`);
    request.mockImplementation(abort);
    await open(groupHref);
    await vi.waitFor(() => expect(row(1)).toBeTruthy());
    const finish = await resumePosting(groupHref, "小组发言");
    await finish(`${groupInfo}${canPost}${page(99)}`);
    expect(request).toHaveBeenCalledTimes(2);
    await act(() =>
      membership.resolve({
        canFollow: true,
        followed: false,
        joined,
        requested: false,
        joinType: "A",
        quizUrl: undefined,
      })
    );
  };

  it("opens once for a member confirmed after the group entry arrives", async () => {
    await resumeGroupPosting(true);
    await vi.waitFor(() =>
      expect(request.mock.lastCall?.[0].url).toBe(`${groupHref}new_topic`)
    );
    expect(request).toHaveBeenCalledTimes(3);
  });

  it("shows the join prompt for a late nonmember without opening or joining", async () => {
    await resumeGroupPosting(false);
    await vi.waitFor(() =>
      expect(root.textContent).toContain("加入小组后才能发言")
    );
    expect(joinButton()).toBeTruthy();
    expect(request).toHaveBeenCalledTimes(2);
    expect(membershipApi.postJoin).not.toHaveBeenCalled();
  });

  it("joins, quits and follows without navigating away from the discussion list", async () => {
    const membership = {
      canFollow: true,
      followed: false,
      joined: false,
      requested: false,
      joinType: "A",
      quizUrl: undefined,
    };
    membershipApi.readGroupMembership.mockResolvedValue(membership);
    membershipApi.readJoinRequirement.mockResolvedValue({
      approve_join_apply: "",
    });
    membershipApi.postJoin.mockImplementation(() => {
      membership.joined = true;
      membershipApi.readGroupMembership.mockResolvedValue({ ...membership });
      return Promise.resolve();
    });
    membershipApi.postGroupAction.mockImplementation((_id, action) => {
      if (action === "quit") {
        membership.joined = false;
      } else {
        membership.followed = action === "subscribe";
      }
      membershipApi.readGroupMembership.mockResolvedValue({ ...membership });
      return Promise.resolve();
    });
    respond(`${groupInfo}${needsJoin}${page(1)}`);
    await open(groupHref, 1);
    await vi.waitFor(() => expect(row(1)).toBeTruthy());
    await go("关注小组");
    await vi.waitFor(() =>
      expect(root.querySelector('[aria-label="取消关注"]')).toBeTruthy()
    );
    respond(`${groupInfo}${canPost}${page(99)}`);
    await go("加入小组");
    await vi.waitFor(() =>
      expect(root.querySelector('[aria-label="退出小组"]')).toBeTruthy()
    );
    expect([
      root.querySelector('[aria-label="取消关注"]'),
      root.querySelector('[aria-label="推荐小组"]')?.tagName,
    ]).toStrictEqual([null, "BUTTON"]);
    await go("退出小组");
    expect(membershipApi.postGroupAction).not.toHaveBeenCalledWith(
      "653616",
      "quit"
    );
    respond(`${groupInfo}${needsJoin}${page(99)}`);
    await go("确认退出");
    await vi.waitFor(() => expect(joinButton()).toBeTruthy());
    expect([row(1)?.textContent?.includes("话题 1"), row(99)]).toStrictEqual([
      true,
      null,
    ]);
    expect(membershipApi.postGroupAction).toHaveBeenLastCalledWith(
      "653616",
      "quit"
    );
  });

  it("submits the shared recommendation composer with the native group form fields", async () => {
    const shareUrl = "https://www.douban.com/share/recommend";
    respond(`${groupInfo}${canPost}${page(1)}`);
    respond(
      `<a class="lnk-douban-sharing" href="${shareUrl}?href=${encodeURIComponent(groupHref)}">推荐</a>`
    );
    respond(`<form method="post" action="${shareUrl}">
      <textarea name="text"></textarea>
      <input type="hidden" name="href" value="${groupHref}">
      <input type="hidden" name="redir" value="${groupHref}">
      <input type="hidden" name="ck" value="native-ck">
      <input type="hidden" name="sanity_key" value="native-key">
    </form>`);
    request.mockImplementationOnce((options) => {
      options.onload({
        finalUrl: groupHref,
        responseText: groupInfo,
        status: 200,
      });
      return abort();
    });
    await open(groupHref, 1);
    await vi.waitFor(() => expect(row(1)).toBeTruthy());
    await go("推荐小组");
    const input = await vi.waitFor(() => {
      const field = root.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="推荐附言（选填）"]'
      );
      expect(field).toBeTruthy();
      return field;
    });
    await act(() => {
      if (input) {
        input.value = "值得看看";
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    expect([
      root.querySelectorAll("dialog[open]").length,
      row(1) !== null,
    ]).toStrictEqual([1, true]);
    await go("推荐");
    const last = request.mock.lastCall?.[0];
    expect(last?.url).toBe(shareUrl);
    expect(Object.fromEntries(new URLSearchParams(last?.data))).toStrictEqual({
      ck: "native-ck",
      href: groupHref,
      redir: groupHref,
      sanity_key: "native-key",
      text: "值得看看",
    });
    await vi.waitFor(() =>
      expect([
        root.querySelector(".atv-group-recommendation"),
        root.textContent?.includes("已推荐小组"),
      ]).toStrictEqual([null, true])
    );
  });

  it("retries a failed group page without replacing the loaded topics", async () => {
    respond(`${groupInfo}${needsJoin}${page(1, 25)}`);
    request.mockImplementationOnce(({ onload, url }) => {
      onload({ finalUrl: url, responseText: "", status: 500 });
      return abort();
    });
    respond(page(2));
    await open(groupHref);
    await vi.waitFor(() => expect(row(1)).toBeTruthy());
    const first = row(1);
    await go("加载更多");
    await vi.waitFor(() => expect(root.textContent).toContain("重新加载"));
    expect(row(1)).toBe(first);
    await go("重新加载");
    await vi.waitFor(() => expect(row(2)).toBeTruthy());
    expect(row(1)).toBe(first);
    const cursor = `${groupHref}?start=25`;
    expect(
      request.mock.calls.slice(1).map(([options]) => options.url)
    ).toStrictEqual([cursor, cursor]);
  });

  it("preserves the list, scroll and cursor when closing a page-two topic during login refresh", async () => {
    respond(`${groupInfo}${needsJoin}${page(1, 25)}`);
    respond(page(2, 50));
    request.mockImplementationOnce(abort);
    await open(groupHref);
    await vi.waitFor(() => expect(row(1)).toBeTruthy());
    await go("加载更多");
    await vi.waitFor(() => expect(row(2)).toBeTruthy());
    const trigger = row(2);
    const scroll = root.querySelector<HTMLElement>('[aria-label="讨论列表"]');
    if (scroll) {
      scroll.scrollTop = 120;
    }
    await act(() => trigger?.click());
    await mount(groupHref, 1);
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(3));
    await act(() => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    expect(scroll?.scrollTop).toBe(120);

    const refresh = request.mock.calls[2]?.[0];
    await act(() => {
      if (refresh) {
        send(refresh, `${groupInfo}${canPost}${page(99, 90)}`);
      }
    });
    expect(row(2)).toBe(trigger);
    expect(row(99)).toBeNull();
    respond(page(3));
    await go("加载更多");
    await vi.waitFor(() => expect(row(3)).toBeTruthy());
    expect(request.mock.calls[3]?.[0].url).toBe(`${groupHref}?start=50`);
  });

  it.each(["最热讨论", "精华讨论"])(
    "shows %s without taxonomy controls or a repeated heading",
    async (view) => {
      respond(
        `${groupInfo}${groupFilters}${canPost}${withDate(page(1), "2024-09-01")}`
      );
      respond(withDate(page(2), "2024-09-02"));
      respond(withDate(page(3), "2024-09-03"));
      await open(groupHref, 1);
      await vi.waitFor(() => expect(row(1)).toBeTruthy());
      const identity = root.querySelector(".atv-discussions-group");
      expect(
        root.querySelector(".atv-comments-drawer-month")?.textContent
      ).toBe("2024年9月");
      expect(root.querySelectorAll(".atv-drawer-select")).toHaveLength(2);
      await go(view);
      await vi.waitFor(() => expect(row(2)).toBeTruthy());
      expect(root.querySelector(".atv-discussions-group")).toBe(identity);
      expect(
        root.querySelector(
          ".atv-discussions-group-filters, .atv-comments-drawer-month"
        )
      ).toBeNull();
      await go("最近讨论");
      await vi.waitFor(() => expect(row(3)).toBeTruthy());
      expect(root.querySelectorAll(".atv-drawer-select")).toHaveLength(2);
    }
  );

  it("combines native category and episode IDs and preserves them when paging", async () => {
    respond(`${groupInfo}${groupFilters}${page(1)}`);
    respond(page(2));
    respond(
      page(3, 50).replace("?start=50", "?start=50&tab=2585&episode=26690")
    );
    respond(page(4));
    await open(groupHref);
    await vi.waitFor(() => expect(row(1)).toBeTruthy());
    await selectFilter("分类", "2585");
    await vi.waitFor(() => expect(row(2)).toBeTruthy());
    await selectFilter("选集", "26690");
    await vi.waitFor(() => expect(row(3)).toBeTruthy());
    await go("加载更多");
    await vi.waitFor(() => expect(row(4)).toBeTruthy());
    expect(
      request.mock.calls
        .slice(1)
        .map(([options]) =>
          Object.fromEntries(new URL(options.url).searchParams)
        )
    ).toStrictEqual([
      { tab: "2585" },
      { tab: "2585", episode: "26690" },
      { start: "50", tab: "2585", episode: "26690" },
    ]);
  });

  it("restores the sort controls only after clearing both native filters", async () => {
    respond(`${groupInfo}${groupFilters}${page(1)}`);
    respond(page(2));
    respond(page(3));
    respond(page(4));
    respond(page(5));
    await open(groupHref);
    await vi.waitFor(() => expect(row(1)).toBeTruthy());
    expect(groupSort()).toBeTruthy();
    await selectFilter("分类", "2585");
    expect(groupSort()).toBeNull();
    await vi.waitFor(() => expect(row(2)).toBeTruthy());
    await selectFilter("选集", "26690");
    await vi.waitFor(() => expect(row(3)).toBeTruthy());
    await selectFilter("分类", "");
    expect(groupSort()).toBeNull();
    await vi.waitFor(() => expect(row(4)).toBeTruthy());
    await selectFilter("选集", "");
    expect(groupSort()).toBeTruthy();
    await vi.waitFor(() => expect(row(5)).toBeTruthy());
  });

  it("focuses the scroll region when the topic row is no longer rendered", async () => {
    respond(page(1));
    await open(groupHref);
    await vi.waitFor(() => expect(row(1)).toBeTruthy());
    await act(() => row(1)?.click());
    const search = root.querySelector<HTMLInputElement>('input[type="search"]');
    await act(() => {
      if (search) {
        search.value = "其他话题";
        search.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    expect(row(1)).toBeNull();
    await go("关闭话题");
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        root.querySelector('[aria-label="讨论列表"]')
      )
    );
  });
});
