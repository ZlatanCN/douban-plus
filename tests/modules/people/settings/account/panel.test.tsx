import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  advanceDeletion,
  parseAppGrants,
  parseDeletionStep,
} from "@/modules/people/settings/account/forms";
import { AccountSettingsPanel } from "@/modules/people/settings/account/panel";
import { gmGetResponse, gmPostResponse } from "@/shared/utils/request";

vi.mock(import("@/shared/utils/request"), () => ({
  gmGetResponse: vi.fn<typeof gmGetResponse>(),
  gmPostResponse: vi.fn<typeof gmPostResponse>(),
}));

const settingsUrl = "https://accounts.douban.com/passport/setting";
const grantsUrl = "https://www.douban.com/accounts/apptokens";
const accountPage = (nick: string) =>
  `<script>window._CONFIG = ${JSON.stringify({ birthday: "2000-01-01", birthday_privacy: "private", ck: "fixture", has_password: true, hometown_privacy: "only_local", nick, phone_masked: "138****2222", uid_is_numeric: true })};</script>`;
const grantsPage = (content: string) =>
  `<div id="content"><div class="content"><h1>第三方应用授权</h1>${content}</div></div>`;
const emptyGrants = grantsPage("<p>你还没有授权任何第三方应用。</p>");
const singleGrant = grantsPage(
  '<ul><li><span class="name">示例应用</span><form method="post" action="/accounts/apptokens"><input type="hidden" name="token" value="demo"><button type="submit" name="revoke" value="yes">取消授权</button></form></li></ul>'
);
const response = (finalUrl: string, responseText: string) => ({
  finalUrl,
  responseText,
  status: 200,
});
const root = document.createElement("div");

const mount = async (grants = emptyGrants) => {
  const report = vi.fn<(message: string, error?: boolean) => void>();
  const onProfileChanged = vi.fn<() => void>();
  vi.mocked(gmGetResponse).mockImplementation((url) =>
    Promise.resolve(
      response(url, url === grantsUrl ? grants : accountPage("原昵称"))
    )
  );
  document.body.append(root);
  await act(() =>
    render(
      <AccountSettingsPanel
        doc={document}
        onProfileChanged={onProfileChanged}
        report={report}
      />,
      root
    )
  );
  await vi.waitFor(() => expect(root.textContent).toContain("第三方应用授权"));
  return { onProfileChanged, report };
};

const button = (name: string) => {
  const element = [...root.querySelectorAll("button")].find(
    (item) => (item.getAttribute("aria-label") ?? item.textContent) === name
  );
  if (!element) {
    throw new Error(`Missing button ${name}`);
  }
  return element;
};
const input = (selector: string, value: string) => {
  const element = root.querySelector<HTMLInputElement>(selector);
  if (!element) {
    throw new Error(`Missing input ${selector}`);
  }
  act(() => {
    element.value = value;
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const nickname = () =>
  root.querySelector<HTMLInputElement>('input[aria-label="昵称"]')?.value;

describe(AccountSettingsPanel, () => {
  afterEach(() => {
    act(() => render(null, root));
    root.remove();
    vi.resetAllMocks();
  });

  it("saves a draft and calibrates the displayed profile from Douban", async () => {
    const { onProfileChanged, report } = await mount();
    input('input[aria-label="昵称"]', " 新昵称 ");
    act(() => button("清除生日").click());
    vi.mocked(gmPostResponse).mockResolvedValueOnce(
      response(`${settingsUrl}/save`, '{"status":"success"}')
    );
    vi.mocked(gmGetResponse).mockResolvedValueOnce(
      response(settingsUrl, accountPage("校准昵称"))
    );
    await act(() => button("保存更改").click());
    expect(gmPostResponse).toHaveBeenCalledWith(
      "https://accounts.douban.com/j/mobile/user/update_profile",
      expect.stringContaining("birthday=&birthday_privacy=private"),
      settingsUrl,
      undefined,
      { acceptErrorStatus: true }
    );
    await vi.waitFor(() => expect(nickname()).toBe("校准昵称"));
    expect(onProfileChanged).toHaveBeenCalledOnce();
    expect(report).toHaveBeenCalledWith("资料已保存");
  });

  it("rolls back profile edits after a Douban error", async () => {
    const { report, onProfileChanged } = await mount();
    input('input[aria-label="昵称"]', "新昵称");
    vi.mocked(gmPostResponse).mockResolvedValueOnce(
      response(
        settingsUrl,
        '{"status":"failed","description":"昵称暂时无法修改"}'
      )
    );
    await act(() => button("保存更改").click());
    await vi.waitFor(() => expect(nickname()).toBe("原昵称"));
    expect(report).toHaveBeenCalledWith("昵称暂时无法修改", true);
    expect(onProfileChanged).not.toHaveBeenCalled();
  });

  it("loads the native deletion notice only after an exact nickname match", async () => {
    await mount();
    act(() => button("注销账号").click());
    input(".atv-account-card.is-danger input", "原昵称 ");
    expect(button("继续注销账号").disabled).toBeTruthy();
    input(".atv-account-card.is-danger input", "原昵称");
    expect(button("继续注销账号").disabled).toBeFalsy();
    vi.mocked(gmGetResponse).mockResolvedValueOnce(
      response(
        "https://accounts.douban.com/suicide/1",
        '<form method="post" action="/accounts/suicide/2"><input type="hidden" name="notice" value="yes"><button>继续</button></form>'
      )
    );
    await act(async () => {
      button("继续注销账号").click();
      await Promise.resolve();
    });
    expect(button("继续注销（8 秒）").disabled).toBeTruthy();
    expect(gmPostResponse).not.toHaveBeenCalled();
  });

  it("restores a grant when revoke fails after optimistic removal", async () => {
    const { report } = await mount(singleGrant);
    await vi.waitFor(() => expect(root.textContent).toContain("示例应用"));
    const request =
      Promise.withResolvers<Awaited<ReturnType<typeof gmPostResponse>>>();
    vi.mocked(gmPostResponse).mockReturnValueOnce(request.promise);
    act(() => button("取消 示例应用 的授权").click());
    expect(root.textContent).not.toContain("示例应用");
    await act(async () => {
      request.reject(new Error("取消授权失败"));
      await Promise.resolve();
    });
    await vi.waitFor(() => expect(root.textContent).toContain("示例应用"));
    expect(report).toHaveBeenCalledWith("取消授权失败", true);
  });
});

describe("Douban account forms", () => {
  it("extracts only native authorization actions", () => {
    expect(parseAppGrants(emptyGrants)).toStrictEqual([]);
    expect(parseAppGrants(singleGrant)[0]?.fields?.toString()).toBe(
      "token=demo&revoke=yes"
    );
    expect(() =>
      parseAppGrants(
        grantsPage(
          '<ul><li>示例应用 <a href="https://example.org/accounts/apptokens">取消授权</a></li></ul>'
        )
      )
    ).toThrow("豆瓣返回的授权列表无法解析。");
  });

  it("distinguishes a confirmed deletion from an unknown terminal response", async () => {
    const url = "https://accounts.douban.com/suicide/2";
    const step = parseDeletionStep(
      '<form method="post" action="/suicide/3"><button type="submit">继续</button></form>',
      url
    );
    const terminal = "https://accounts.douban.com/suicide/3";
    vi.mocked(gmPostResponse)
      .mockResolvedValueOnce(response(terminal, "<h1>豆瓣账号已注销</h1>"))
      .mockResolvedValueOnce(response(terminal, "<h1>请进行安全验证</h1>"));
    await expect(advanceDeletion(step, step.hidden)).resolves.toBe("completed");
    await expect(advanceDeletion(step, step.hidden)).resolves.toBe(
      "unconfirmed"
    );
  });

  it("rejects deletion forms posting outside the native flow", () => {
    expect(() =>
      parseDeletionStep(
        '<form method="post" action="/passport/setting"><button>继续</button></form>',
        "https://accounts.douban.com/suicide/2"
      )
    ).toThrow("豆瓣未返回可识别的注销步骤。");
  });
});
