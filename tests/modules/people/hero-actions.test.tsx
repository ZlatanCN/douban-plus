import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchPeopleFollowGroups,
  fetchPeopleIdentity,
  PeopleAuthRequiredError,
  resolvePeopleCk,
  savePeopleBio,
  savePeopleSignature,
  setPeopleBlacklist,
  togglePeopleFollow,
  togglePeopleFollowGroup,
} from "@/modules/people/api/hero-actions";
import { extractPeopleProfile } from "@/modules/people/extract/profile";
import { PeopleHero } from "@/modules/people/presentation/hero";
import { mountPeople } from "@/modules/people/runtime/mount";
import * as loginSessionModule from "@/shared/components/login-modal/login-session";
import * as request from "@/shared/utils/request";

import { createTestDoc, mockCookie } from "../../helpers/doc";
import { renderIntoRoot } from "../../helpers/render";

vi.mock(
  import("@/shared/components/login-modal/login-session"),
  async (importOriginal) => {
    const actual = await importOriginal();
    return {
      ...actual,
      watchLoginSession: vi.fn<typeof loginSessionModule.watchLoginSession>(
        actual.watchLoginSession
      ),
    };
  }
);

const createRedirectResponse = (url: string): Response => {
  const response = new Response("<html>login</html>", { status: 200 });
  Object.defineProperty(response, "url", { value: url });
  return response;
};

const SELF_UI_HTML = `
  <div id="wrapper">
    <div id="db-usr-profile">
      <div class="info">
        <h1>
          窑山村霸
          <div id="edit_signature">
            <span id="display"></span>
            <span id="edi">(<a class="sign-text" href="#">添加签名档</a>)</span>
            <form action="/j/people/184621143/edit_signature" method="post">
              <input type="hidden" name="ck" value="1LbU" />
            </form>
          </div>
        </h1>
        <ul><li><a href="https://www.douban.com/settings/">设置</a></li></ul>
      </div>
    </div>
    <div id="profile">
      <div class="user-info"><div class="pl">184621143</div></div>
      <div class="user-intro">
        <span id="intro_display">( <a href="#">添加自我介绍</a> )</span>
        <form action="/j/people/184621143/edit_intro" method="post"></form>
      </div>
    </div>
  </div>
`;

const STRANGER_UI_HTML = `
  <div id="wrapper">
    <div id="db-usr-profile">
      <div class="info"><h1>血男孩</h1></div>
    </div>
    <div id="profile">
      <div class="user-info"><div class="pl">54654285 (BloodzBoi)</div></div>
      <div class="user-opt">
        <a class="j a_add_contact" href="#">关注此人</a>
        <a href="https://www.douban.com/doumail/write?to=54654285">发豆邮</a>
      </div>
    </div>
  </div>
`;

const STRANGER_FOLLOWING_HTML = `
  <div id="wrapper">
    <div id="db-usr-profile">
      <div class="info"><h1>血男孩</h1></div>
    </div>
    <div id="profile">
      <div class="user-info"><div class="pl">54654285 (BloodzBoi)</div></div>
      <div class="user-opt">
        <span class="a_remove_contact">已关注</span>
        <div class="set-group-list">
          <ul>
            <li><label><input type="checkbox" value="101" checked /> 影迷好友</label></li>
            <li><label><input type="checkbox" value="102" /> 同城豆友</label></li>
          </ul>
        </div>
        <a href="https://www.douban.com/doumail/write?to=54654285">发豆邮</a>
      </div>
    </div>
  </div>
`;

const renderSelfHero = (html = SELF_UI_HTML) => {
  const { cleanup, doc } = createTestDoc(html, "/people/184621143/");
  const profile = extractPeopleProfile(doc);
  cleanup();
  if (!profile) {
    throw new Error("Expected self profile");
  }
  const onOpenSettings = vi.fn<(trigger: HTMLElement) => void>();
  const onRequireLogin = vi.fn<(action: string) => void>();
  const root = renderIntoRoot(
    <PeopleHero
      doc={document}
      onOpenSettings={onOpenSettings}
      onRequireLogin={onRequireLogin}
      profile={profile}
    />
  );
  document.body.append(root);
  return { onOpenSettings, onRequireLogin, profile, root };
};

const renderStrangerHero = (html = STRANGER_UI_HTML) => {
  const { cleanup, doc } = createTestDoc(html, "/people/BloodzBoi/");
  const profile = extractPeopleProfile(doc);
  cleanup();
  if (!profile) {
    throw new Error("Expected stranger profile");
  }
  const onRequireLogin = vi.fn<(action: string) => void>();
  const root = renderIntoRoot(
    <PeopleHero
      doc={document}
      onRequireLogin={onRequireLogin}
      profile={profile}
    />
  );
  document.body.append(root);
  return { onRequireLogin, profile, root };
};

const findButtonByText = (root: ParentNode, label: string) =>
  [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (btn) => btn.textContent === label
  );

describe("people hero-actions API", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("resolves ck from cookie first and falls back to extracted ck", () => {
    const restore = mockCookie(document, "foo=1; ck=cookieCk");
    expect(resolvePeopleCk("domCk")).toBe("cookieCk");
    restore();

    const restoreEmpty = mockCookie(document, "");
    expect([resolvePeopleCk("domCk"), resolvePeopleCk(null)]).toStrictEqual([
      "domCk",
      "",
    ]);
    restoreEmpty();
  });

  it("throws PeopleAuthRequiredError when ck is missing on write calls", async () => {
    const restore = mockCookie(document, "");
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    await expect(
      savePeopleSignature({ id: "184621143", signature: "新签名" })
    ).rejects.toBeInstanceOf(PeopleAuthRequiredError);
    expect(fetchSpy).not.toHaveBeenCalled();

    restore();
  });

  it("posts signature and bio updates with X-Requested-With and accepts Douban string r='0'", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ r: "0", signature: "新签名" }))
      .mockResolvedValueOnce(Response.json({ intro: "新简介", r: "0" }))
      .mockResolvedValueOnce(
        Response.json({ err: "invalid", msg: "简介保存失败", r: "1" })
      );
    vi.stubGlobal("fetch", fetchMock);

    await savePeopleSignature({
      actionUrl: "/j/people/184621143/edit_signature",
      ck: "1LbU",
      id: "184621143",
      signature: "新签名",
    });
    await savePeopleBio({
      bio: "新简介",
      ck: "1LbU",
      id: "184621143",
    });

    const [sigUrl, sigInit] = fetchMock.mock.calls[0] ?? [];
    expect({
      body: sigInit?.body?.toString(),
      credentials: sigInit?.credentials,
      headers: sigInit?.headers,
      method: sigInit?.method,
      url: sigUrl,
    }).toStrictEqual({
      body: "ck=1LbU&signature=%E6%96%B0%E7%AD%BE%E5%90%8D",
      credentials: "include",
      headers: { "X-Requested-With": "XMLHttpRequest" },
      method: "POST",
      url: "/j/people/184621143/edit_signature",
    });

    await expect(
      savePeopleBio({
        bio: "新简介",
        ck: "1LbU",
        id: "184621143",
      })
    ).rejects.toThrow("简介保存失败");
  });

  it("toggles follow/unfollow and surfaces need_captcha / readonly messages", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ result: true }))
      .mockResolvedValueOnce(
        Response.json({ msg: "need_captcha", result: false })
      )
      .mockResolvedValueOnce(Response.json({ msg: "readonly", result: false }))
      .mockResolvedValueOnce(Response.json({ result: true }));
    vi.stubGlobal("fetch", fetchMock);

    await togglePeopleFollow({
      ck: "abc",
      id: "54654285",
      nextFollowing: true,
    });
    expect({
      params: Object.fromEntries(
        new URLSearchParams(String(fetchMock.mock.calls[0]?.[1]?.body ?? ""))
      ),
      url: fetchMock.mock.calls[0]?.[0],
    }).toStrictEqual({
      params: { ck: "abc", people: "54654285" },
      url: "/j/contact/addcontact",
    });

    await expect(
      togglePeopleFollow({ ck: "abc", id: "54654285", nextFollowing: true })
    ).rejects.toThrow(/安全验证|验证码/u);

    await expect(
      togglePeopleFollow({ ck: "abc", id: "54654285", nextFollowing: true })
    ).rejects.toThrow(/只读/u);

    await togglePeopleFollow({
      ck: "abc",
      id: "54654285",
      nextFollowing: false,
    });
    expect(fetchMock.mock.calls[3]?.[0]).toBe("/j/contact/removecontact");
  });

  it("fetches follow groups best-effort and toggles group membership", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          `<div id="profile"><div class="user-opt"><ul class="set-group-list"><li><label><input type="checkbox" value="10" checked /> 影迷</label></li><li class="last"><input type="checkbox" value="99" /> 跳过</li></ul></div></div>`
        )
      )
      .mockResolvedValueOnce(new Response("error", { status: 500 }))
      .mockResolvedValueOnce(Response.json({ result: true }))
      .mockResolvedValueOnce(Response.json({ result: false }));
    vi.stubGlobal("fetch", fetchMock);

    const groups = await fetchPeopleFollowGroups({ id: "54654285" });
    expect(groups).toStrictEqual([{ checked: true, id: "10", name: "影迷" }]);

    await expect(
      fetchPeopleFollowGroups({ id: "54654285" })
    ).resolves.toStrictEqual([]);

    await togglePeopleFollowGroup({
      ck: "abc",
      groupId: "10",
      id: "54654285",
      nextChecked: true,
    });
    expect({
      params: Object.fromEntries(
        new URLSearchParams(String(fetchMock.mock.calls[2]?.[1]?.body ?? ""))
      ),
      url: fetchMock.mock.calls[2]?.[0],
    }).toStrictEqual({
      params: { ck: "abc", people: "54654285", tag: "10" },
      url: "/j/contact/addtotag",
    });

    await expect(
      togglePeopleFollowGroup({
        ck: "abc",
        groupId: "10",
        id: "54654285",
        nextChecked: false,
      })
    ).rejects.toThrow("关注分组更新失败");
    expect(fetchMock.mock.calls[3]?.[0]).toBe("/j/contact/removefromtag");
  });

  it("handles blacklist and unban via GET /contacts/blacklist?remove= or POST /j/contact/unban", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ result: true }))
      .mockResolvedValueOnce(new Response("ok", { status: 200 }))
      .mockResolvedValueOnce(Response.json({ result: true }));
    vi.stubGlobal("fetch", fetchMock);

    await setPeopleBlacklist({ ck: "abc", id: "54654285", nextBlocked: true });
    expect({
      params: Object.fromEntries(
        new URLSearchParams(String(fetchMock.mock.calls[0]?.[1]?.body ?? ""))
      ),
      url: fetchMock.mock.calls[0]?.[0],
    }).toStrictEqual({
      params: { ck: "abc", people: "54654285" },
      url: "/j/contact/addtoblacklist",
    });

    await setPeopleBlacklist({
      ck: "abc",
      id: "54654285",
      nextBlocked: false,
      unbanHref: "https://www.douban.com/contacts/blacklist?remove=54654285",
    });
    expect({
      method: fetchMock.mock.calls[1]?.[1]?.method,
      url: fetchMock.mock.calls[1]?.[0],
    }).toStrictEqual({
      method: "GET",
      url: "https://www.douban.com/contacts/blacklist?remove=54654285",
    });

    await setPeopleBlacklist({
      ck: "abc",
      id: "54654285",
      nextBlocked: false,
    });
    expect({
      method: fetchMock.mock.calls[2]?.[1]?.method,
      url: fetchMock.mock.calls[2]?.[0],
    }).toStrictEqual({
      method: "POST",
      url: "/j/contact/unban",
    });
  });

  it("throws PeopleAuthRequiredError on 401/403, login redirects, and HTML login responses on form posts and follow groups", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("unauthorized", { status: 401 }))
      .mockResolvedValueOnce(new Response("forbidden", { status: 403 }))
      .mockResolvedValueOnce(
        createRedirectResponse(
          "https://accounts.douban.com/passport/login?source=main"
        )
      )
      .mockResolvedValueOnce(
        createRedirectResponse("https://www.douban.com/passport/login")
      )
      .mockResolvedValueOnce(
        new Response(
          '<!DOCTYPE html><html><head><title>登录豆瓣</title></head><body><form action="https://accounts.douban.com/passport/login"></form></body></html>',
          { status: 200 }
        )
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      savePeopleSignature({ ck: "abc", id: "1", signature: "test" })
    ).rejects.toBeInstanceOf(PeopleAuthRequiredError);

    await expect(
      togglePeopleFollow({ ck: "abc", id: "1", nextFollowing: true })
    ).rejects.toBeInstanceOf(PeopleAuthRequiredError);

    await expect(fetchPeopleFollowGroups({ id: "1" })).rejects.toBeInstanceOf(
      PeopleAuthRequiredError
    );

    await expect(fetchPeopleFollowGroups({ id: "1" })).rejects.toBeInstanceOf(
      PeopleAuthRequiredError
    );

    await expect(
      savePeopleBio({ bio: "test", ck: "abc", id: "1" })
    ).rejects.toBeInstanceOf(PeopleAuthRequiredError);
  });

  it("throws PeopleAuthRequiredError on 401/403, login redirects, and HTML login responses on GET /contacts/blacklist?remove=", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("unauthorized", { status: 401 }))
      .mockResolvedValueOnce(
        createRedirectResponse("https://accounts.douban.com/passport/login")
      )
      .mockResolvedValueOnce(
        new Response("<html><body>请先登录豆瓣</body></html>", { status: 200 })
      );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      setPeopleBlacklist({
        ck: "abc",
        id: "54654285",
        nextBlocked: false,
        unbanHref: "https://www.douban.com/contacts/blacklist?remove=54654285",
      })
    ).rejects.toBeInstanceOf(PeopleAuthRequiredError);

    await expect(
      setPeopleBlacklist({
        ck: "abc",
        id: "54654285",
        nextBlocked: false,
        unbanHref: "https://www.douban.com/contacts/blacklist?remove=54654285",
      })
    ).rejects.toBeInstanceOf(PeopleAuthRequiredError);

    await expect(
      setPeopleBlacklist({
        ck: "abc",
        id: "54654285",
        nextBlocked: false,
        unbanHref: "https://www.douban.com/contacts/blacklist?remove=54654285",
      })
    ).rejects.toBeInstanceOf(PeopleAuthRequiredError);
  });

  it("rejects untrusted unbanHref origins and never sends credentialed fetch to external URLs", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ result: true }))
      .mockResolvedValueOnce(Response.json({ result: true }));
    vi.stubGlobal("fetch", fetchMock);

    await setPeopleBlacklist({
      ck: "abc",
      id: "54654285",
      nextBlocked: false,
      unbanHref: "https://evil.example/contacts/blacklist?remove=54654285",
    });

    await setPeopleBlacklist({
      ck: "abc",
      id: "54654285",
      nextBlocked: false,
      unbanHref:
        "https://accounts.douban.com/contacts/blacklist?remove=54654285",
    });

    expect(fetchMock.mock.calls.map((call) => call[0])).toStrictEqual([
      "/j/contact/unban",
      "/j/contact/unban",
    ]);
  });
});

describe("PeopleHero self perspective interactions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("edits signature inline optimistically, supports Escape cancel, and rolls back on failure", async () => {
    const deferred = Promise.withResolvers<Response>();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ r: 0 }))
      .mockReturnValueOnce(deferred.promise);
    vi.stubGlobal("fetch", fetchMock);

    const { root } = renderSelfHero();
    expect({
      hasNativeParens: root.textContent?.includes("(添加签名档)"),
      placeholder: root.querySelector(".atv-people-signature")?.textContent,
    }).toStrictEqual({
      hasNativeParens: false,
      placeholder: "添加签名档…",
    });

    act(() => {
      root
        .querySelector<HTMLButtonElement>('button[aria-label="编辑签名档"]')
        ?.click();
    });
    const input = root.querySelector<HTMLInputElement>(
      '.atv-people-inline-editor input[maxlength="30"]'
    );
    expect(input).not.toBeNull();
    act(() => {
      input?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
      );
    });
    expect(root.querySelector(".atv-people-inline-editor")).toBeNull();

    act(() => {
      root
        .querySelector<HTMLButtonElement>('button[aria-label="编辑签名档"]')
        ?.click();
    });
    const nextInput = root.querySelector<HTMLInputElement>(
      '.atv-people-inline-editor input[maxlength="30"]'
    );
    act(() => {
      if (nextInput) {
        nextInput.value = "午夜放映厅";
        nextInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    act(() => {
      findButtonByText(root, "保存")?.click();
    });
    await vi.waitFor(() =>
      expect(root.querySelector(".atv-people-toast")?.textContent).toContain(
        "签名档已更新"
      )
    );
    expect({
      calls: fetchMock.mock.calls.length,
      signature: root.querySelector(".atv-people-signature")?.textContent,
    }).toStrictEqual({
      calls: 1,
      signature: "午夜放映厅",
    });

    act(() => {
      root
        .querySelector<HTMLButtonElement>('button[aria-label="编辑签名档"]')
        ?.click();
    });
    const failInput = root.querySelector<HTMLInputElement>(
      '.atv-people-inline-editor input[maxlength="30"]'
    );
    act(() => {
      if (failInput) {
        failInput.value = "失败签名";
        failInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    act(() => {
      findButtonByText(root, "保存")?.click();
    });
    expect(root.querySelector(".atv-people-signature")?.textContent).toBe(
      "失败签名"
    );

    act(() => {
      deferred.reject(new Error("网络异常"));
    });
    await vi.waitFor(() =>
      expect({
        alertText: root.querySelector('.atv-people-toast[role="alert"]')
          ?.textContent,
        signature: root.querySelector(".atv-people-signature")?.textContent,
      }).toStrictEqual({
        alertText: "网络异常",
        signature: "午夜放映厅",
      })
    );
  });

  it("edits bio inline optimistically preserving links, supports cancel/Escape, and rolls back on failure", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ r: 0 }))
      .mockResolvedValueOnce(Response.json({ msg: "简介违规", r: 1 }));
    vi.stubGlobal("fetch", fetchMock);

    const { root } = renderSelfHero();
    expect(root.querySelector(".atv-people-bio-empty")?.textContent).toBe(
      "暂无个人简介"
    );

    act(() => {
      findButtonByText(root, "编辑简介")?.click();
    });
    expect(
      root.querySelector('.atv-people-inline-editor textarea[rows="4"]')
    ).not.toBeNull();
    act(() => {
      findButtonByText(root, "取消")?.click();
    });
    expect(root.querySelector(".atv-people-inline-editor")).toBeNull();

    act(() => {
      findButtonByText(root, "编辑简介")?.click();
    });
    const activeTextarea = root.querySelector<HTMLTextAreaElement>(
      '.atv-people-inline-editor textarea[rows="4"]'
    );
    act(() => {
      if (activeTextarea) {
        activeTextarea.value = "第一行\n主页 https://boxd.it/cllKb";
        activeTextarea.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    act(() => {
      findButtonByText(root, "保存")?.click();
    });
    await vi.waitFor(() =>
      expect(root.querySelector(".atv-people-toast")?.textContent).toContain(
        "个人简介已更新"
      )
    );
    expect(
      root
        .querySelector<HTMLAnchorElement>(".atv-people-bio-text a")
        ?.getAttribute("href")
    ).toBe("https://boxd.it/cllKb");

    act(() => {
      findButtonByText(root, "编辑简介")?.click();
    });
    const secondTextarea = root.querySelector<HTMLTextAreaElement>(
      '.atv-people-inline-editor textarea[rows="4"]'
    );
    act(() => {
      if (secondTextarea) {
        secondTextarea.value = "要被回滚的内容";
        secondTextarea.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    act(() => {
      findButtonByText(root, "保存")?.click();
    });
    await vi.waitFor(() =>
      expect(
        root.querySelector('.atv-people-toast[role="alert"]')?.textContent
      ).toContain("简介违规")
    );
    expect(root.querySelector(".atv-people-bio-text")?.textContent).toContain(
      "https://boxd.it/cllKb"
    );
  });

  it("toggles + quick-create popover and closes on Escape (restoring focus) and outside click", () => {
    const { root } = renderSelfHero();
    const createBtn = root.querySelector<HTMLButtonElement>(
      'button[aria-label="新建"]'
    );
    expect({
      expanded: createBtn?.getAttribute("aria-expanded"),
      haspopup: createBtn?.getAttribute("aria-haspopup"),
    }).toStrictEqual({
      expanded: "false",
      haspopup: "menu",
    });

    act(() => {
      createBtn?.click();
    });
    const items = [
      ...root.querySelectorAll<HTMLAnchorElement>(
        ".atv-people-popover .atv-people-popover-item"
      ),
    ];
    expect({
      expanded: createBtn?.getAttribute("aria-expanded"),
      entries: items.map((item) => [
        item.textContent,
        item.tagName,
        item.hasAttribute("href"),
      ]),
    }).toStrictEqual({
      expanded: "true",
      entries: [
        ["写日记", "BUTTON", false],
        ["发照片 / 相册", "BUTTON", false],
        ["创建豆列", "BUTTON", false],
      ],
    });
    act(() => {
      document.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
      );
    });
    expect({
      expanded: createBtn?.getAttribute("aria-expanded"),
      focused: document.activeElement === createBtn,
      popover: root.querySelector(".atv-people-popover"),
    }).toStrictEqual({
      expanded: "false",
      focused: true,
      popover: null,
    });

    act(() => {
      createBtn?.click();
    });
    expect(root.querySelector(".atv-people-popover")).not.toBeNull();

    act(() => {
      document.body.dispatchEvent(
        new PointerEvent("pointerdown", { bubbles: true })
      );
    });
    expect(root.querySelector(".atv-people-popover")).toBeNull();
  });

  it("opens account settings and supports keyboard nav and focusout on create popover", () => {
    const { onOpenSettings, root } = renderSelfHero();
    const settingsButton = root.querySelector<HTMLButtonElement>(
      'button[aria-label="账号设置"]'
    );
    settingsButton?.click();
    expect(onOpenSettings).toHaveBeenCalledExactlyOnceWith(settingsButton);

    const createBtn = root.querySelector<HTMLButtonElement>(
      'button[aria-label="新建"]'
    );
    act(() => {
      createBtn?.click();
    });
    const createPopover = root.querySelector(".atv-people-popover");
    expect({
      hasMobileStart: createPopover?.classList.contains("is-mobile-start"),
      titleRole: createPopover
        ?.querySelector(".atv-people-popover-title")
        ?.getAttribute("role"),
    }).toStrictEqual({
      hasMobileStart: true,
      titleRole: "presentation",
    });

    const menuItems = [
      ...root.querySelectorAll<HTMLAnchorElement>(
        '.atv-people-popover [role="menuitem"]'
      ),
    ];
    const focusHistory: (Element | null)[] = [];
    act(() => {
      createBtn?.focus();
      document.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "ArrowDown" })
      );
      focusHistory.push(document.activeElement);
      document.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "End" })
      );
      focusHistory.push(document.activeElement);
      document.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "ArrowUp" })
      );
      focusHistory.push(document.activeElement);
      document.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "Home" })
      );
      focusHistory.push(document.activeElement);
    });
    expect(focusHistory).toStrictEqual([
      menuItems[0],
      menuItems[2],
      menuItems[1],
      menuItems[0],
    ]);

    act(() => {
      settingsButton?.click();
    });
    expect(root.querySelector(".atv-people-popover")).toBeNull();

    // Focusout leaving .atv-people-actions closes open popover
    act(() => {
      createBtn?.click();
    });
    const outsideBtn = findButtonByText(root, "编辑简介");
    act(() => {
      createBtn?.dispatchEvent(
        new FocusEvent("focusout", {
          bubbles: true,
          relatedTarget: outsideBtn,
        })
      );
    });
    expect(root.querySelector(".atv-people-popover")).toBeNull();
  });

  it("closes bio inline editor on Escape and restores focus to 编辑简介 button", () => {
    const { root } = renderSelfHero();
    act(() => {
      findButtonByText(root, "编辑简介")?.click();
    });
    const bioTextarea = root.querySelector<HTMLTextAreaElement>(
      '.atv-people-inline-editor textarea[rows="4"]'
    );
    expect(bioTextarea).not.toBeNull();
    act(() => {
      bioTextarea?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
      );
    });
    expect({
      activeLabel: document.activeElement?.textContent,
      editor: root.querySelector(".atv-people-inline-editor"),
    }).toStrictEqual({
      activeLabel: "编辑简介",
      editor: null,
    });
  });

  it("disables edit triggers while saving and opens LoginModal on 401/403 in self mutations", async () => {
    const sigDeferred = Promise.withResolvers<Response>();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(sigDeferred.promise)
      .mockResolvedValueOnce(new Response("unauthorized", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    const { onRequireLogin, root } = renderSelfHero();
    act(() => {
      root
        .querySelector<HTMLButtonElement>('button[aria-label="编辑签名档"]')
        ?.click();
    });
    const sigInput = root.querySelector<HTMLInputElement>(
      '.atv-people-inline-editor input[maxlength="30"]'
    );
    act(() => {
      if (sigInput) {
        sigInput.value = "暂存签名";
        sigInput.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    act(() => {
      findButtonByText(root, "保存")?.click();
    });

    expect({
      bioEditDisabled: findButtonByText(root, "编辑简介")?.disabled,
      sigEditDisabled: root.querySelector<HTMLButtonElement>(
        'button[aria-label="编辑签名档"]'
      )?.disabled,
    }).toStrictEqual({
      bioEditDisabled: true,
      sigEditDisabled: true,
    });

    act(() => {
      sigDeferred.resolve(new Response("forbidden", { status: 403 }));
    });
    await vi.waitFor(() =>
      expect(onRequireLogin).toHaveBeenCalledWith("编辑签名档")
    );
    expect({
      alertToast: root.querySelector('.atv-people-toast[role="alert"]'),
      signature: root.querySelector(".atv-people-signature")?.textContent,
    }).toStrictEqual({
      alertToast: null,
      signature: "添加签名档…",
    });

    act(() => {
      findButtonByText(root, "编辑简介")?.click();
    });
    const bioTextarea = root.querySelector<HTMLTextAreaElement>(
      '.atv-people-inline-editor textarea[rows="4"]'
    );
    act(() => {
      if (bioTextarea) {
        bioTextarea.value = "将被回滚的简介";
        bioTextarea.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    act(() => {
      findButtonByText(root, "保存")?.click();
    });
    await vi.waitFor(() =>
      expect(onRequireLogin).toHaveBeenCalledWith("编辑个人简介")
    );
    expect({
      alertToast: root.querySelector('.atv-people-toast[role="alert"]'),
      bioEmpty: root.querySelector(".atv-people-bio-empty")?.textContent,
    }).toStrictEqual({
      alertToast: null,
      bioEmpty: "暂无个人简介",
    });
  });
});

describe("PeopleHero stranger perspective & LoginModal integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("toggles follow optimistically, loads follow groups after fresh follow, and rolls back with captcha error", async () => {
    const restoreCookie = mockCookie(document, "ck=visitorCk");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ result: true }))
      .mockResolvedValueOnce(
        new Response(
          `<div id="profile"><div class="user-opt"><ul class="set-group-list"><li><label><input type="checkbox" value="55" /> 特别关注</label></li></ul></div></div>`
        )
      )
      .mockResolvedValueOnce(
        Response.json({ msg: "need_captcha", result: false })
      );
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { root } = renderStrangerHero();
      expect(root.querySelector('button[aria-label="关注分组"]')).toBeNull();

      const followBtn = root.querySelector<HTMLButtonElement>(
        ".atv-people-pill-btn.is-primary"
      );
      expect(followBtn?.textContent).toBe("关注");

      act(() => {
        followBtn?.click();
      });
      const pendingFollow = root.querySelector(
        ".atv-people-pill-btn.is-following"
      );
      expect({
        busy: pendingFollow?.getAttribute("aria-busy"),
        label: pendingFollow?.querySelector(".atv-busy-btn-label")?.textContent,
        spinner: Boolean(pendingFollow?.querySelector(".atv-loading-spinner")),
      }).toStrictEqual({ busy: "true", label: "已关注", spinner: true });

      await vi.waitFor(() =>
        expect({
          calls: fetchMock.mock.calls.length,
          hasTagBtn: Boolean(
            root.querySelector('button[aria-label="关注分组"]')
          ),
          toast: root.querySelector(".atv-people-toast")?.textContent,
        }).toStrictEqual({
          calls: 2,
          hasTagBtn: true,
          toast: "已关注 血男孩",
        })
      );

      act(() => {
        root
          .querySelector<HTMLButtonElement>(".atv-people-pill-btn.is-following")
          ?.click();
      });
      await vi.waitFor(() =>
        expect(
          root.querySelector('.atv-people-toast[role="alert"]')?.textContent
        ).toMatch(/安全验证|失败/u)
      );
      expect(
        root.querySelector(".atv-people-pill-btn.is-following")?.textContent
      ).toBe("已关注");
    } finally {
      restoreCookie();
    }
  });

  it("toggles follow groups optimistically and rolls back on failure", async () => {
    const restoreCookie = mockCookie(document, "ck=visitorCk");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ result: true }))
      .mockResolvedValueOnce(Response.json({ result: false }));
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { root } = renderStrangerHero(STRANGER_FOLLOWING_HTML);
      act(() => {
        root
          .querySelector<HTMLButtonElement>('button[aria-label="关注分组"]')
          ?.click();
      });

      const groupButtons = [
        ...root.querySelectorAll<HTMLButtonElement>(
          '.atv-people-popover [role="menuitemcheckbox"]'
        ),
      ];
      expect(
        groupButtons.map((btn) => btn.classList.contains("is-checked"))
      ).toStrictEqual([true, false]);

      act(() => {
        groupButtons[1]?.click();
      });
      expect(
        root
          .querySelectorAll<HTMLButtonElement>(
            '.atv-people-popover [role="menuitemcheckbox"]'
          )[1]
          ?.classList.contains("is-checked")
      ).toBeTruthy();

      await vi.waitFor(() =>
        expect(root.querySelector(".atv-people-toast")?.textContent).toContain(
          "同城豆友"
        )
      );

      act(() => {
        root
          .querySelectorAll<HTMLButtonElement>(
            '.atv-people-popover [role="menuitemcheckbox"]'
          )[1]
          ?.click();
      });
      await vi.waitFor(() =>
        expect(
          root.querySelector('.atv-people-toast[role="alert"]')
        ).not.toBeNull()
      );
      expect(
        root
          .querySelectorAll<HTMLButtonElement>(
            '.atv-people-popover [role="menuitemcheckbox"]'
          )[1]
          ?.classList.contains("is-checked")
      ).toBeTruthy();
    } finally {
      restoreCookie();
    }
  });

  it("opens blacklist confirmation modal from more menu and 已拉黑 pill, and confirms block/unblock with rollback", async () => {
    const restoreCookie = mockCookie(document, "ck=visitorCk");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ result: true }))
      .mockResolvedValueOnce(new Response("server error", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { root } = renderStrangerHero(STRANGER_FOLLOWING_HTML);

      act(() => {
        root
          .querySelector<HTMLButtonElement>('button[aria-label="更多"]')
          ?.click();
      });
      const reportLink = root.querySelector<HTMLAnchorElement>(
        '.atv-people-popover a[role="menuitem"]'
      );
      expect({
        href: reportLink?.getAttribute("href"),
        text: reportLink?.textContent,
      }).toStrictEqual({
        href: "https://www.douban.com/misc/audit_report?url=https%3A%2F%2Fwww.douban.com%2Fpeople%2FBloodzBoi%2F&type=account",
        text: "报告不良信息",
      });

      act(() => {
        root
          .querySelector<HTMLButtonElement>(
            ".atv-people-popover button.is-danger"
          )
          ?.click();
      });
      expect(root.querySelector("#atv-people-blacklist-modal")).not.toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();

      act(() => {
        root
          .querySelector<HTMLButtonElement>(
            "#atv-people-blacklist-modal .is-danger-solid"
          )
          ?.click();
      });
      expect({
        blockedText: root.querySelector(".atv-people-pill-btn.is-blocked")
          ?.textContent,
        tagBtn: root.querySelector('button[aria-label="关注分组"]'),
      }).toStrictEqual({
        blockedText: "已拉黑",
        tagBtn: null,
      });

      await vi.waitFor(() =>
        expect(root.querySelector(".atv-people-toast")?.textContent).toContain(
          "加入黑名单"
        )
      );

      act(() => {
        root
          .querySelector<HTMLButtonElement>(".atv-people-pill-btn.is-blocked")
          ?.click();
      });
      act(() => {
        root
          .querySelector<HTMLButtonElement>(
            "#atv-people-blacklist-modal .is-danger-solid"
          )
          ?.click();
      });
      await vi.waitFor(() =>
        expect(
          root.querySelector('.atv-people-toast[role="alert"]')?.textContent
        ).toContain("移出黑名单失败")
      );
      expect(
        root.querySelector(".atv-people-pill-btn.is-blocked")?.textContent
      ).toBe("已拉黑");
    } finally {
      restoreCookie();
    }
  });

  it("retains the numeric profile identity when a fresh response redirects to a custom slug", async () => {
    const response = new Response(SELF_UI_HTML);
    Object.defineProperty(response, "url", {
      value: "https://www.douban.com/people/new-profile-slug/",
    });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(response);
    try {
      await expect(
        fetchPeopleIdentity({ id: "184621143" })
      ).resolves.toMatchObject({
        id: "184621143",
        perspective: "self",
        slug: "new-profile-slug",
      });
    } finally {
      fetchMock.mockRestore();
    }
  });

  it("opens the shared note studio from the self menu and previews privately before posting", async () => {
    const { cleanup, doc } = createTestDoc(SELF_UI_HTML, "/people/184621143/");
    const href = "https://www.douban.com/topic/create?subtype=note";
    vi.spyOn(request, "getCk").mockReturnValue("fixture");
    vi.spyOn(request, "gmGetResponse").mockResolvedValue({
      status: 200,
      finalUrl: href,
      responseText: `<script>var __INIT_STATE__={user:{"id":"184621143"},group:null,topic:null,upload_auth_token:'fixture',is_personal:true}</script>`,
    });
    const post = vi.spyOn(request, "gmPostResponse").mockResolvedValue({
      status: 200,
      finalUrl: href,
      responseText: '{"url":"https://www.douban.com/note/98/"}',
    });
    const click = (label: string) =>
      act(() => {
        const node = [
          ...doc.querySelectorAll<HTMLElement>("button,label"),
        ].find(
          (el) =>
            el.getAttribute("aria-label") === label ||
            el.textContent.trim() === label
        );
        if (!node) {
          throw new Error(`未找到${label}`);
        }
        node.click();
      });
    try {
      mountPeople(doc);
      click("新建");
      click("写日记");
      const title = await vi.waitFor(() => {
        const field = doc.querySelector<HTMLTextAreaElement>(
          '[aria-label="日记标题"]'
        );
        if (!field) {
          throw new Error(doc.body.textContent.slice(-240));
        }
        return field;
      });
      act(() => {
        title.value = "我的日记";
        title.dispatchEvent(new Event("input", { bubbles: true }));
      });
      act(() => {
        const block = doc.querySelector("[data-text-id]");
        if (!block) {
          throw new Error("正文");
        }
        block.textContent = "今天去了海边";
        block.dispatchEvent(new InputEvent("input", { bubbles: true }));
      });
      click("发布设置");
      click("仅我关注的可回复");
      click("私密");
      expect(doc.body.textContent).not.toContain("同步到动态");
      click("关闭设置");
      click("排版预览");
      expect(doc.querySelector(".atv-rc-measure")?.textContent).toContain(
        "今天去了海边"
      );
      expect(post).not.toHaveBeenCalled();
      click("发布日记");
      await vi.waitFor(() =>
        expect(doc.body.textContent).toContain("发布成功")
      );
      expect(JSON.parse(String(post.mock.calls[0]?.[1]))).toMatchObject({
        title: "我的日记",
        subtype: "note",
        accessible: "private",
        send_status: false,
        reply_limit: "N",
      });
    } finally {
      cleanup();
    }
  });

  it("opens account settings from the self profile and switches panels with the keyboard", async () => {
    const { cleanup, doc } = createTestDoc(SELF_UI_HTML, "/people/184621143/");
    const read = vi
      .spyOn(request, "gmGetResponse")
      .mockRejectedValue(new Error("Offline fixture"));

    try {
      mountPeople(doc);
      const trigger = doc.querySelector<HTMLButtonElement>(
        'button[aria-label="账号设置"]'
      );
      expect(trigger).not.toBeNull();
      act(() => trigger?.click());

      const dialog = await vi.waitFor(() => {
        const modal = doc.querySelector("#atv-account-settings");
        expect(modal).not.toBeNull();
        return modal;
      });
      const tabs = dialog?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      expect({
        count: tabs?.length,
        initial: tabs?.[0]?.getAttribute("aria-selected"),
        liveRegions: dialog?.querySelectorAll(
          ':scope > .atv-sr-only:is(output, [role="alert"])'
        ).length,
      }).toStrictEqual({ count: 7, initial: "true", liveRegions: 2 });
      act(() => {
        tabs?.[0]?.dispatchEvent(
          new KeyboardEvent("keydown", { key: "End", bubbles: true })
        );
      });
      expect(tabs?.[6]?.getAttribute("aria-selected")).toBe("true");
      expect(
        [
          ...(dialog?.querySelectorAll('[role="tabpanel"]:not([hidden])') ??
            []),
        ].map(({ id }) => id)
      ).toStrictEqual([tabs?.[6]?.getAttribute("aria-controls")]);
      const backwards = new KeyboardEvent("keydown", {
        bubbles: true,
        cancelable: true,
        key: "Tab",
        shiftKey: true,
      });
      act(() => {
        tabs?.[6]?.focus();
        tabs?.[6]?.dispatchEvent(backwards);
      });
      expect({
        staysInside: dialog?.contains(doc.activeElement),
        wrapped: backwards.defaultPrevented,
      }).toStrictEqual({ staysInside: true, wrapped: true });
      act(() =>
        dialog
          ?.querySelector<HTMLButtonElement>('button[aria-label="关闭设置"]')
          ?.click()
      );
      await vi.waitFor(() =>
        expect(doc.querySelector("#atv-account-settings")).toBeNull()
      );
    } finally {
      read.mockRestore();
      cleanup();
    }
  });

  it("triggers LoginModal when unauthenticated user clicks follow or blacklist on mounted PeoplePage", async () => {
    const restoreCookie = mockCookie(document, "");
    const { cleanup, doc } = createTestDoc(
      STRANGER_UI_HTML,
      "/people/BloodzBoi/"
    );

    try {
      mountPeople(doc);

      act(() => {
        doc
          .querySelector<HTMLButtonElement>(".atv-people-pill-btn.is-primary")
          ?.click();
      });

      await vi.waitFor(() =>
        expect(doc.querySelector("#atv-login-modal")).not.toBeNull()
      );
      expect(doc.querySelector("#atv-login-modal-title")?.textContent).toBe(
        "登录豆瓣"
      );

      act(() => {
        doc.querySelector<HTMLButtonElement>(".atv-login-modal-close")?.click();
      });
      await vi.waitFor(() =>
        expect(doc.querySelector("#atv-login-modal")).toBeNull()
      );

      act(() => {
        doc
          .querySelector<HTMLButtonElement>(
            '.atv-people-actions button[aria-label="更多"]'
          )
          ?.click();
      });
      act(() => {
        doc
          .querySelector<HTMLButtonElement>(
            ".atv-people-popover button.is-danger"
          )
          ?.click();
      });
      await vi.waitFor(() =>
        expect(doc.querySelector("#atv-login-modal")).not.toBeNull()
      );
    } finally {
      restoreCookie();
      cleanup();
    }
  });

  it("shows empty follow-groups hint, skips API when blacklist modal is cancelled, and dismisses toast cleanly", async () => {
    const restoreCookie = mockCookie(document, "ck=visitorCk");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ result: true }));
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { cleanup, doc } = createTestDoc(
        STRANGER_FOLLOWING_HTML.replace(
          /<div class="set-group-list">[\s\S]*?<\/div>/u,
          ""
        ),
        "/people/BloodzBoi/"
      );
      const profile = extractPeopleProfile(doc);
      cleanup();
      if (!profile) {
        throw new Error("Expected profile");
      }

      const root = renderIntoRoot(
        <PeopleHero doc={document} profile={profile} />
      );
      document.body.append(root);

      act(() => {
        root
          .querySelector<HTMLButtonElement>('button[aria-label="关注分组"]')
          ?.click();
      });
      expect(root.querySelector(".atv-people-popover-empty")?.textContent).toBe(
        "暂无自定义分组"
      );

      act(() => {
        root
          .querySelector<HTMLButtonElement>('button[aria-label="更多"]')
          ?.click();
      });
      act(() => {
        root
          .querySelector<HTMLButtonElement>(
            ".atv-people-popover button.is-danger"
          )
          ?.click();
      });
      expect(root.querySelector("#atv-people-blacklist-modal")).not.toBeNull();
      act(() => {
        root
          .querySelector<HTMLButtonElement>(
            "#atv-people-blacklist-modal .atv-people-pill-btn.is-ghost"
          )
          ?.click();
      });
      await vi.waitFor(() =>
        expect(root.querySelector("#atv-people-blacklist-modal")).toBeNull()
      );
      expect(fetchMock).not.toHaveBeenCalled();

      act(() => {
        root
          .querySelector<HTMLButtonElement>(".atv-people-pill-btn.is-following")
          ?.click();
      });
      await vi.waitFor(() =>
        expect(root.querySelector(".atv-people-toast")).not.toBeNull()
      );
      act(() => {
        root
          .querySelector<HTMLButtonElement>(".atv-people-toast-close")
          ?.click();
      });
      expect(root.querySelector(".atv-people-toast")).toBeNull();
    } finally {
      restoreCookie();
    }
  });

  it("clears stale followGroups checked state on unfollow -> re-follow and supports Escape closing groups/more popovers", async () => {
    const restoreCookie = mockCookie(document, "ck=visitorCk");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ result: true }))
      .mockResolvedValueOnce(Response.json({ result: true }));
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { root } = renderStrangerHero(STRANGER_FOLLOWING_HTML);

      // Escape closes 关注分组 popover and keeps is-mobile-start
      const groupsBtn = root.querySelector<HTMLButtonElement>(
        'button[aria-label="关注分组"]'
      );
      act(() => {
        groupsBtn?.click();
      });
      const groupsPopover = root.querySelector(".atv-people-popover");
      expect(groupsPopover?.classList.contains("is-mobile-start")).toBeTruthy();
      act(() => {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
        );
      });
      expect({
        focused: document.activeElement === groupsBtn,
        popover: root.querySelector(".atv-people-popover"),
      }).toStrictEqual({
        focused: true,
        popover: null,
      });

      // Escape closes 更多 popover and does NOT apply is-mobile-start to right-aligned 更多
      const moreBtn = root.querySelector<HTMLButtonElement>(
        'button[aria-label="更多"]'
      );
      act(() => {
        moreBtn?.click();
      });
      const morePopover = root.querySelector(".atv-people-popover");
      expect(morePopover?.classList.contains("is-mobile-start")).toBeFalsy();
      act(() => {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
        );
      });
      expect({
        focused: document.activeElement === moreBtn,
        popover: root.querySelector(".atv-people-popover"),
      }).toStrictEqual({
        focused: true,
        popover: null,
      });

      // Unfollow clears checked groups; re-following shows unchecked groups
      act(() => {
        root
          .querySelector<HTMLButtonElement>(".atv-people-pill-btn.is-following")
          ?.click();
      });
      await vi.waitFor(() =>
        expect(root.querySelector(".atv-people-toast")?.textContent).toContain(
          "已取消关注"
        )
      );

      act(() => {
        root
          .querySelector<HTMLButtonElement>(".atv-people-pill-btn.is-primary")
          ?.click();
      });
      await vi.waitFor(() =>
        expect(
          root.querySelector('button[aria-label="关注分组"]')
        ).not.toBeNull()
      );

      act(() => {
        root
          .querySelector<HTMLButtonElement>('button[aria-label="关注分组"]')
          ?.click();
      });
      const checkedStates = [
        ...root.querySelectorAll<HTMLButtonElement>(
          '.atv-people-popover [role="menuitemcheckbox"]'
        ),
      ].map((btn) => btn.classList.contains("is-checked"));
      expect(checkedStates).toStrictEqual([false, false]);
    } finally {
      restoreCookie();
    }
  });

  it("handles concurrent follow-group toggles with aria-disabled and isolated failure rollback", async () => {
    const restoreCookie = mockCookie(document, "ck=visitorCk");
    const firstDeferred = Promise.withResolvers<Response>();
    const secondDeferred = Promise.withResolvers<Response>();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(firstDeferred.promise)
      .mockReturnValueOnce(secondDeferred.promise);
    vi.stubGlobal("fetch", fetchMock);

    try {
      const { root } = renderStrangerHero(STRANGER_FOLLOWING_HTML);
      act(() => {
        root
          .querySelector<HTMLButtonElement>('button[aria-label="关注分组"]')
          ?.click();
      });

      const getGroupBtns = () => [
        ...root.querySelectorAll<HTMLButtonElement>(
          '.atv-people-popover [role="menuitemcheckbox"]'
        ),
      ];

      // Toggle group 101 (true -> false) and group 102 (false -> true) concurrently
      act(() => {
        getGroupBtns()[0]?.focus();
        getGroupBtns()[0]?.click();
        getGroupBtns()[1]?.click();
      });

      // Double-click group 101 while pending should be ignored
      act(() => {
        getGroupBtns()[0]?.click();
      });
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect({
        firstAriaDisabled: getGroupBtns()[0]?.getAttribute("aria-disabled"),
        firstNativeDisabled: getGroupBtns()[0]?.disabled,
        secondAriaDisabled: getGroupBtns()[1]?.getAttribute("aria-disabled"),
      }).toStrictEqual({
        firstAriaDisabled: "true",
        firstNativeDisabled: false,
        secondAriaDisabled: "true",
      });

      // First group fails, second group succeeds
      act(() => {
        firstDeferred.resolve(Response.json({ result: false }));
        secondDeferred.resolve(Response.json({ result: true }));
      });

      await vi.waitFor(() =>
        expect(getGroupBtns()[0]?.getAttribute("aria-disabled")).toBeNull()
      );
      expect({
        firstChecked: getGroupBtns()[0]?.classList.contains("is-checked"),
        secondChecked: getGroupBtns()[1]?.classList.contains("is-checked"),
      }).toStrictEqual({
        firstChecked: true,
        secondChecked: true,
      });
    } finally {
      restoreCookie();
    }
  });

  it("completes unblock flow restoring 关注 pill, closes blacklist modal on Escape, and blocks Escape while submitting", async () => {
    const restoreCookie = mockCookie(document, "ck=visitorCk");
    const unblockDeferred = Promise.withResolvers<Response>();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(unblockDeferred.promise);
    vi.stubGlobal("fetch", fetchMock);

    const BLOCKED_HTML = STRANGER_UI_HTML.replace(
      '<a class="j a_add_contact" href="#">关注此人</a>',
      '<a class="a_unban" href="https://www.douban.com/contacts/blacklist?remove=54654285">移出黑名单</a>'
    );

    try {
      const { root } = renderStrangerHero(BLOCKED_HTML);
      const blockedPill = root.querySelector<HTMLButtonElement>(
        ".atv-people-pill-btn.is-blocked"
      );
      expect(blockedPill?.textContent).toBe("已拉黑");

      // Open modal and close via Escape
      act(() => {
        blockedPill?.click();
      });
      expect(root.querySelector("#atv-people-blacklist-modal")).not.toBeNull();
      act(() => {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
        );
      });
      await vi.waitFor(() =>
        expect(root.querySelector("#atv-people-blacklist-modal")).toBeNull()
      );

      // Re-open, confirm unblock, Escape blocked while submitting
      act(() => {
        root
          .querySelector<HTMLButtonElement>(".atv-people-pill-btn.is-blocked")
          ?.click();
      });
      act(() => {
        root
          .querySelector<HTMLButtonElement>(
            "#atv-people-blacklist-modal .is-danger-solid"
          )
          ?.click();
      });
      act(() => {
        document.dispatchEvent(
          new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
        );
      });
      expect(root.querySelector("#atv-people-blacklist-modal")).not.toBeNull();

      act(() => {
        unblockDeferred.resolve(new Response("ok", { status: 200 }));
      });
      await vi.waitFor(() =>
        expect(root.querySelector("#atv-people-blacklist-modal")).toBeNull()
      );
      expect({
        followLabel: root.querySelector(".atv-people-pill-btn.is-primary")
          ?.textContent,
        toast: root.querySelector(".atv-people-toast")?.textContent,
      }).toStrictEqual({
        followLabel: "关注",
        toast: "已将 血男孩 移出黑名单",
      });
    } finally {
      restoreCookie();
    }
  });

  it("rolls back stranger mutations and triggers LoginModal on 401/403, then refreshes live identity via /people/<id>/ after authentication", async () => {
    const restoreCookie = mockCookie(document, "ck=expiredCk");
    let triggerAuth: (() => void) | undefined;
    vi.mocked(loginSessionModule.watchLoginSession).mockImplementationOnce(
      (_doc, onAuthenticated) => {
        triggerAuth = onAuthenticated;
        return () => {};
      }
    );

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("unauthorized", { status: 401 }))
      .mockResolvedValueOnce(
        new Response(STRANGER_FOLLOWING_HTML, { status: 200 })
      )
      .mockResolvedValueOnce(new Response("forbidden", { status: 403 }))
      .mockResolvedValueOnce(new Response("unauthorized", { status: 401 }));
    vi.stubGlobal("fetch", fetchMock);

    const { cleanup, doc } = createTestDoc(
      STRANGER_UI_HTML,
      "/people/BloodzBoi/"
    );

    try {
      mountPeople(doc);

      act(() => {
        doc
          .querySelector<HTMLButtonElement>(".atv-people-pill-btn.is-primary")
          ?.click();
      });

      // 401 rolls back optimistic follow and opens LoginModal (no alert toast)
      await vi.waitFor(() =>
        expect(doc.querySelector("#atv-login-modal")).not.toBeNull()
      );
      expect({
        alertToast: doc.querySelector('.atv-people-toast[role="alert"]'),
        followLabel: doc.querySelector(".atv-people-pill-btn.is-primary")
          ?.textContent,
      }).toStrictEqual({
        alertToast: null,
        followLabel: "关注",
      });

      // The dialog can mount before its session watcher subscribes.
      await vi.waitFor(() => expect(triggerAuth).toBeTypeOf("function"));
      // Simulate Douban login completing and setting a valid ck cookie
      const restoreFreshCookie = mockCookie(document, "ck=freshCk");
      try {
        act(() => {
          triggerAuth?.();
        });

        await vi.waitFor(() =>
          expect(doc.querySelector("#atv-login-modal")).toBeNull()
        );

        await vi.waitFor(() =>
          expect(
            doc.querySelector(".atv-people-pill-btn.is-following")?.textContent
          ).toBe("已关注")
        );
        expect(
          doc.querySelector('button[aria-label="关注分组"]')
        ).not.toBeNull();

        // 403 on follow-group toggle rolls back group checkbox and re-opens LoginModal
        act(() => {
          doc
            .querySelector<HTMLButtonElement>('button[aria-label="关注分组"]')
            ?.click();
        });
        act(() => {
          doc
            .querySelectorAll<HTMLButtonElement>(
              '.atv-people-popover [role="menuitemcheckbox"]'
            )[1]
            ?.click();
        });
        await vi.waitFor(() =>
          expect(doc.querySelector("#atv-login-modal")).not.toBeNull()
        );
        expect(
          doc
            .querySelectorAll<HTMLButtonElement>(
              '.atv-people-popover [role="menuitemcheckbox"]'
            )[1]
            ?.classList.contains("is-checked")
        ).toBeFalsy();

        act(() => {
          doc
            .querySelector<HTMLButtonElement>(".atv-login-modal-close")
            ?.click();
        });
        await vi.waitFor(() =>
          expect(doc.querySelector("#atv-login-modal")).toBeNull()
        );

        // 401 on blacklist confirmation rolls back blocked state and opens LoginModal
        act(() => {
          doc
            .querySelector<HTMLButtonElement>('button[aria-label="更多"]')
            ?.click();
        });
        act(() => {
          doc
            .querySelector<HTMLButtonElement>(
              ".atv-people-popover button.is-danger"
            )
            ?.click();
        });
        act(() => {
          doc
            .querySelector<HTMLButtonElement>(
              "#atv-people-blacklist-modal .is-danger-solid"
            )
            ?.click();
        });
        await vi.waitFor(() =>
          expect(doc.querySelector("#atv-login-modal")).not.toBeNull()
        );
        expect(
          doc.querySelector(".atv-people-pill-btn.is-following")?.textContent
        ).toBe("已关注");
      } finally {
        restoreFreshCookie();
      }
    } finally {
      restoreCookie();
      cleanup();
    }
  });
});
