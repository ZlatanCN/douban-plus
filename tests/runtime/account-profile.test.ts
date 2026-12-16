import { describe, expect, it, vi, afterEach } from "vitest";

import {
  invalidateAccountAvatar,
  readAccountProfile,
  resolveAccountProfile,
} from "@/shared/runtime/account-profile";
import { gmGetResponse } from "@/shared/utils/request";

import { buildDoc, createTestDoc } from "../helpers/doc";

const nav = (href: string) =>
  `<div id="db-global-nav"><div class="nav-user-account"><a class="bn-more"><span>阿明的帐号</span></a><a href="${href}">我的豆瓣</a></div></div>`;
vi.mock(import("@/shared/utils/request"), () => ({
  gmGetResponse: vi.fn<typeof gmGetResponse>(),
}));

const avatarUrl = "https://img1.doubanio.com/icon/ul1.jpg";
const html = `<div id="db-usr-profile"><div class="info"><h1>阿明<span id="display">签名</span></h1></div></div><div id="profile"><img class="userface" src="${avatarUrl}"><form action="edit_intro"></form></div>`;
const mine = "https://www.douban.com/mine/";
const href = "https://www.douban.com/people/ming/";
const profile = { avatarUrl: null, href, name: "阿明" };

describe("account profile", () => {
  afterEach(() => {
    vi.resetAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("rejects a response from another session and does not cache it", async () => {
    const account = { ...profile, href: "https://www.douban.com/people/123/" };
    const doc = buildDoc(
      `${nav("/mine/")}<script>window._GLOBAL_NAV = { USER_ID: "123" };</script>`
    );
    vi.mocked(gmGetResponse)
      .mockResolvedValueOnce({
        status: 200,
        finalUrl: account.href,
        responseText: `${html}<script>window._GLOBAL_NAV = { USER_ID: "456" };</script>`,
      })
      .mockRejectedValue(new Error("offline"));
    await expect(resolveAccountProfile(doc, account)).resolves.toStrictEqual(
      account
    );
    await expect(resolveAccountProfile(doc, account)).resolves.toStrictEqual(
      account
    );
    expect(gmGetResponse).toHaveBeenCalledTimes(2);
  });

  it("recognizes a self-only settings control on a custom slug with mine navigation", async () => {
    const own = createTestDoc(
      html.replace(
        '<div class="info">',
        '<a href="/settings/">设置</a><div class="info">'
      ),
      "/people/custom/"
    );
    try {
      await expect(
        resolveAccountProfile(own.doc, { ...profile, href: mine })
      ).resolves.toStrictEqual({
        ...profile,
        href: "https://www.douban.com/people/custom/",
        avatarUrl,
      });
      expect(gmGetResponse).not.toHaveBeenCalled();
    } finally {
      own.cleanup();
    }
  });

  it("reuses a canonical slug for a numeric account and evicts its broken avatar", async () => {
    const doc = buildDoc("");
    const account = { ...profile, href: "https://www.douban.com/people/987/" };
    vi.mocked(gmGetResponse)
      .mockResolvedValueOnce({
        status: 200,
        finalUrl: href,
        responseText: html,
      })
      .mockRejectedValue(new Error("offline"));
    const resolved = await resolveAccountProfile(doc, account);
    expect(resolved.href).toBe(href);
    await expect(resolveAccountProfile(doc, account)).resolves.toStrictEqual(
      resolved
    );
    invalidateAccountAvatar(resolved);
    await expect(resolveAccountProfile(doc, account)).resolves.toStrictEqual(
      account
    );
    expect(gmGetResponse).toHaveBeenCalledTimes(2);
  });

  it("uses memory without GM and evicts images that fail to load", async () => {
    const doc = buildDoc("");
    const account = {
      ...profile,
      href: "https://www.douban.com/people/local/",
    };
    vi.mocked(gmGetResponse)
      .mockResolvedValueOnce({
        status: 200,
        finalUrl: account.href,
        responseText: html,
      })
      .mockRejectedValue(new Error("offline"));
    const resolved = await resolveAccountProfile(doc, account);
    expect(resolved.avatarUrl).toBe(avatarUrl);
    await expect(resolveAccountProfile(doc, account)).resolves.toStrictEqual(
      resolved
    );
    invalidateAccountAvatar(resolved);
    await expect(resolveAccountProfile(doc, account)).resolves.toStrictEqual(
      account
    );
    expect(gmGetResponse).toHaveBeenCalledTimes(2);
  });

  it("seeds GM from the own page, isolates users and refreshes after 24 hours", async () => {
    vi.useFakeTimers();
    const storage = new Map<string, unknown>();
    vi.stubGlobal("GM", {
      getValue: (key: string) => Promise.resolve(storage.get(key)),
      setValue: (key: string, value: unknown) => {
        storage.set(key, value);
        return Promise.resolve();
      },
    });
    const own = createTestDoc(html, "/people/ming/");
    try {
      await expect(
        resolveAccountProfile(own.doc, profile)
      ).resolves.toStrictEqual({
        ...profile,
        avatarUrl,
      });
    } finally {
      own.cleanup();
    }

    const doc = buildDoc("");
    await expect(resolveAccountProfile(doc, profile)).resolves.toStrictEqual({
      ...profile,
      avatarUrl,
    });
    expect(gmGetResponse).not.toHaveBeenCalled();
    const other = { ...profile, href: "https://www.douban.com/people/other/" };
    vi.mocked(gmGetResponse).mockRejectedValue(new Error("offline"));
    await expect(resolveAccountProfile(doc, other)).resolves.toStrictEqual(
      other
    );
    vi.advanceTimersByTime(86_400_001);
    await expect(resolveAccountProfile(doc, profile)).resolves.toStrictEqual(
      profile
    );
    expect(gmGetResponse).toHaveBeenCalledTimes(2);
  });

  it("resolves mine via the redirect and never takes a visitor's avatar", async () => {
    const doc = buildDoc(html.replace("ul1", "visitor"));
    vi.mocked(gmGetResponse).mockResolvedValue({
      status: 200,
      finalUrl: href,
      responseText: html,
    });
    await expect(
      resolveAccountProfile(doc, { href: mine, name: "", avatarUrl: null })
    ).resolves.toStrictEqual({ ...profile, avatarUrl });
    expect(gmGetResponse).toHaveBeenCalledWith(mine);
    vi.mocked(gmGetResponse).mockRejectedValue(new Error("offline"));
    const next = { ...profile, href: mine };
    await expect(resolveAccountProfile(doc, next)).resolves.toStrictEqual(next);
  });

  it("prefers the global navigation user ID over ambiguous mine links", () => {
    const doc = buildDoc(
      `${nav("/mine/")}<script>window._GLOBAL_NAV = { USER_ID: "123", };</script>`
    );
    expect(readAccountProfile(doc)?.href).toBe(
      "https://www.douban.com/people/123/"
    );
  });

  it("reads only the signed-in identity and normalizes native links", () => {
    expect(
      readAccountProfile(buildDoc('<a href="/people/ming/">访客</a>'))
    ).toBeNull();
    expect(
      readAccountProfile(buildDoc(nav("/people/ming?ref=nav")))
    ).toStrictEqual(profile);
    expect(readAccountProfile(buildDoc(nav("/mine/")))).toStrictEqual({
      ...profile,
      href: mine,
    });
  });
});
