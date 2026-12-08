import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BlacklistSettingsPanel } from "@/modules/people/settings/blacklist/panel";

import { mockCookie } from "../../../../helpers/doc";

const listPage = (content: string) =>
  `<div id="content"><h1>黑名单管理</h1><div class="article">${content}</div></div>`;
const EMPTY_PAGE = listPage(
  "<p class='pl2'>你还没有将任何豆瓣成员列入黑名单。</p><br><br>"
);

const member = (id: number, name: string, handle = `${id}`) => `
  <dl class="ob">
    <dt>
      <a href="/people/${handle}/"><img src="https://img1.doubanio.com/icon/u${id}.jpg" /></a>
      <a class="j a_unban" href="/contacts/blacklist?remove=${id}&amp;ck=stale">×</a>
    </dt>
    <dd><a href="/people/${handle}/">${name}</a></dd>
  </dl>`;

const TWO_MEMBERS = listPage(
  member(123, "Ada", "ada-handle") + member(456, "小白")
);
const root = document.createElement("div");
let restoreCookie: (() => void) | undefined;

const mount = async () => {
  const onCountChange = vi.fn<(count: number) => void>();
  const onProfileChanged = vi.fn<() => void>();
  const report = vi.fn<(message: string, error?: boolean) => void>();
  restoreCookie = mockCookie(document, "ck=fresh");
  document.body.append(root);
  await act(() => {
    render(
      <BlacklistSettingsPanel
        doc={document}
        onCountChange={onCountChange}
        onProfileChanged={onProfileChanged}
        profileHref="https://www.douban.com/people/owner/"
        report={report}
      />,
      root
    );
  });
  await vi.waitFor(() => {
    if (root.querySelector('.atv-blacklist-card[aria-busy="true"]')) {
      throw new Error("Blacklist is still loading");
    }
  });
  return { onCountChange, onProfileChanged, report };
};

const button = (label: string) => {
  const match = [...root.querySelectorAll("button")].find(
    (element) =>
      (element.getAttribute("aria-label") ?? element.textContent) === label
  );
  if (!match) {
    throw new Error(`Button not found: ${label}`);
  }
  return match;
};

describe(BlacklistSettingsPanel, () => {
  afterEach(() => {
    render(null, root);
    root.remove();
    restoreCookie?.();
    vi.restoreAllMocks();
  });

  it("loads native members across pages and filters by nickname, ID, and handle", async () => {
    const navigation = '<div class="paginator"><a href="?start=20">2</a></div>';
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(listPage(member(123, "Ada", "ada-handle") + navigation))
      )
      .mockResolvedValueOnce(
        new Response(listPage(member(456, "小白") + navigation))
      );
    const { onCountChange } = await mount();

    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://www.douban.com/contacts/blacklist?start=20",
      expect.objectContaining({ method: "GET" })
    );
    const search = root.querySelector<HTMLInputElement>('input[type="search"]');
    if (!search) {
      throw new Error("Blacklist filter missing");
    }
    for (const query of ["  ADA  ", "123", "ada-handle"]) {
      act(() => {
        search.value = query;
        search.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(root.querySelector(".atv-blacklist-members")?.textContent).toBe(
        "AdaID 123移出黑名单"
      );
    }
    act(() => {
      search.value = "missing";
      search.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(root.textContent).toContain("没有找到匹配「missing」的成员");
    act(() => {
      button("清空筛选").click();
    });
    expect(document.activeElement).toBe(search);
    expect(root.querySelector(".atv-blacklist-members")?.textContent).toContain(
      "小白"
    );
    await vi.waitFor(() =>
      expect(onCountChange).toHaveBeenCalledExactlyOnceWith(2)
    );
  });

  it("optimistically updates the count, then reconciles from the native removal response", async () => {
    const deferred = Promise.withResolvers<Response>();
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(TWO_MEMBERS))
      .mockReturnValueOnce(deferred.promise);
    const { onCountChange, onProfileChanged, report } = await mount();

    act(() => {
      button("移出黑名单（Ada）").click();
    });
    expect({
      count: onCountChange.mock.lastCall,
      footer: root.querySelector("footer")?.textContent,
      members: root.querySelector(".atv-blacklist-members")?.textContent,
      pending: button("移出黑名单（小白）").disabled,
      profileUpdates: onProfileChanged.mock.calls.length,
    }).toStrictEqual({
      count: [1],
      footer: expect.stringContaining("当前共 1 人"),
      members: expect.not.stringContaining("Ada"),
      pending: true,
      profileUpdates: 0,
    });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://www.douban.com/contacts/blacklist?ck=fresh&remove=123",
      { cache: "no-store", credentials: "include", method: "GET" }
    );

    await act(() => {
      deferred.resolve(new Response(EMPTY_PAGE));
    });
    await vi.waitFor(() => {
      expect(onProfileChanged).toHaveBeenCalledOnce();
      expect(onCountChange).toHaveBeenLastCalledWith(0);
    });
    expect({
      text: root.textContent,
      count: onCountChange.mock.lastCall,
      message: report.mock.lastCall,
    }).toStrictEqual({
      text: expect.stringContaining("你还没有将任何豆瓣成员列入黑名单"),
      count: [0],
      message: ["已将「Ada」移出黑名单"],
    });
  });

  it.each([
    [
      "HTTP failure",
      (): Response => new Response("unavailable", { status: 500 }),
    ],
    ["member still on the list", (): Response => new Response(TWO_MEMBERS)],
  ])("rolls back optimistic removal on %s", async (_label, failure) => {
    const deferred = Promise.withResolvers<Response>();
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(TWO_MEMBERS))
      .mockReturnValueOnce(deferred.promise);
    const { onCountChange, onProfileChanged, report } = await mount();

    act(() => {
      button("移出黑名单（Ada）").click();
    });
    expect(onCountChange).toHaveBeenLastCalledWith(1);
    await act(() => {
      deferred.resolve(failure());
    });

    await vi.waitFor(() => {
      expect(report).toHaveBeenCalledWith(
        expect.stringContaining("移出黑名单失败"),
        true
      );
      expect(onCountChange).toHaveBeenLastCalledWith(2);
    });
    expect({
      count: onCountChange.mock.lastCall,
      disabled: button("移出黑名单（Ada）").disabled,
    }).toStrictEqual({ count: [2], disabled: false });
    expect(onProfileChanged).not.toHaveBeenCalled();
  });

  it("ignores a removal result after the settings panel closes", async () => {
    const deferred = Promise.withResolvers<Response>();
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(TWO_MEMBERS))
      .mockReturnValueOnce(deferred.promise);
    const { onProfileChanged, report } = await mount();

    act(() => button("移出黑名单（Ada）").click());
    act(() => render(null, root));
    await act(() => {
      deferred.resolve(new Response(EMPTY_PAGE));
    });

    expect(onProfileChanged).not.toHaveBeenCalled();
    expect(report).not.toHaveBeenCalled();
  });

  it("shows a retryable error for unexpected HTML and recognizes a verified empty list", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(listPage("<p>unexpected</p>")))
      .mockResolvedValueOnce(new Response(EMPTY_PAGE));
    const { onCountChange } = await mount();

    expect(root.querySelector('[role="alert"]')).not.toBeNull();
    expect(onCountChange).not.toHaveBeenCalled();
    await act(() => {
      button("重试").click();
    });
    await vi.waitFor(() => {
      expect(onCountChange).toHaveBeenCalledExactlyOnceWith(0);
    });
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.querySelectorAll(".atv-blacklist-effects li")).toHaveLength(3);
  });
});
