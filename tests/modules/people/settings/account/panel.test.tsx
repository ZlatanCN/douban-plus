import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  advanceDeletion,
  parseAppGrants,
  parseDeletionStep,
} from "@/modules/people/settings/account/forms";
import {
  accountPost,
  loadAccount,
  loadRegions,
} from "@/modules/people/settings/account/native";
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
const regionResponse = (id: string, locations: unknown[]) =>
  response(
    `https://accounts.douban.com/j/location/${id}/`,
    JSON.stringify({ r: true, locations })
  );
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
  root.querySelector<HTMLInputElement>('input[name="nickname"]')?.value;

describe(AccountSettingsPanel, () => {
  afterEach(() => {
    act(() => render(null, root));
    root.remove();
    vi.resetAllMocks();
  });

  it("loads the worldwide list and opens a country's nested cities", async () => {
    await mount();
    vi.mocked(gmGetResponse)
      .mockResolvedValueOnce(regionResponse("directly", []))
      .mockResolvedValueOnce(
        regionResponse("world", [
          {
            id: "100000",
            name: "World",
            children: [{ id: "108169", name: "Japan" }],
          },
        ])
      )
      .mockResolvedValueOnce(
        regionResponse("108169", [
          {
            id: "108169",
            name: "Japan",
            children: [{ id: "101486", name: "Osaka", habitable: true }],
          },
        ])
      );
    await act(() => button("常居地：未设置").click());
    const select = root.querySelector<HTMLSelectElement>(
      'select[aria-label="地区分类"]'
    );
    if (!select) {
      throw new Error("Missing region category");
    }
    await act(() => {
      const world = [...select.options].find(
        (option) => option.text === "国家和地区"
      );
      select.value = world?.value ?? "";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(gmGetResponse).toHaveBeenLastCalledWith(
      "https://accounts.douban.com/j/location/world/",
      settingsUrl,
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    await vi.waitFor(() => expect(button("Japan")).toBeTruthy());
    await act(() => button("Japan").click());
    await vi.waitFor(() => expect(button("Osaka")).toBeTruthy());
    await act(() => button("Osaka").click());
    expect(button("常居地：Osaka").getAttribute("aria-expanded")).toBe("false");
    expect(gmPostResponse).not.toHaveBeenCalled();
  });

  it("saves a draft and calibrates the displayed profile from Douban", async () => {
    const { onProfileChanged, report } = await mount();
    input('input[name="nickname"]', " 新昵称 ");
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

  it("preserves profile edits after a Douban error until the user discards them", async () => {
    const { report, onProfileChanged } = await mount();
    input('input[name="nickname"]', "新昵称");
    vi.mocked(gmPostResponse).mockResolvedValueOnce(
      response(
        settingsUrl,
        '{"status":"failed","description":"昵称暂时无法修改"}'
      )
    );
    await act(() => button("保存更改").click());
    await vi.waitFor(() =>
      expect(report).toHaveBeenCalledWith("昵称暂时无法修改", true)
    );
    expect(nickname()).toBe("新昵称");
    expect(onProfileChanged).not.toHaveBeenCalled();
    act(() => button("撤销").click());
    expect(nickname()).toBe("原昵称");
  });

  it("retries only the retained avatar after the profile has already saved", async () => {
    const { report, onProfileChanged } = await mount();
    input('input[name="nickname"]', "新昵称");
    const file = new File(["avatar"], "avatar.png", { type: "image/png" });
    const picker = root.querySelector<HTMLInputElement>('input[type="file"]');
    if (!picker) {
      throw new Error("Missing avatar picker");
    }
    Object.defineProperty(picker, "files", { value: [file] });
    act(() => {
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    });

    vi.mocked(gmPostResponse)
      .mockResolvedValueOnce(response(settingsUrl, '{"status":"success"}'))
      .mockRejectedValueOnce(new Error("上传失败"))
      .mockRejectedValueOnce(new Error("再次上传失败"));
    await act(() => button("保存更改").click());
    await vi.waitFor(() =>
      expect(report).toHaveBeenCalledWith(
        "基本资料已保存，头像更新失败。上传失败",
        true
      )
    );
    expect(nickname()).toBe("新昵称");
    expect(onProfileChanged).toHaveBeenCalledOnce();

    await act(() => button("保存更改").click());
    await vi.waitFor(() =>
      expect(report).toHaveBeenCalledWith("再次上传失败", true)
    );
    const posts = vi.mocked(gmPostResponse).mock.calls;
    expect(posts.map(([url]) => url.split("/").at(-1))).toStrictEqual([
      "update_profile",
      "upload_avatar",
      "upload_avatar",
    ]);
    const body = posts.at(-1)?.[1];
    expect({
      avatar: body instanceof FormData && body.get("avatar"),
      nickname: nickname(),
      saved: button("保存更改").disabled,
    }).toStrictEqual({ avatar: file, nickname: "新昵称", saved: false });
    act(() => button("撤销").click());
    expect(button("保存更改").disabled).toBeTruthy();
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

  it("associates visible field labels and inline errors with password and profile inputs", async () => {
    await mount();
    act(() => button("修改密码").click());
    const newPassword = root.querySelector<HTMLInputElement>(
      'input[aria-label="新密码"], input[autocomplete="new-password"]'
    );
    expect(newPassword?.labels?.[0]?.textContent).toContain("新密码");
    input('input[autocomplete="new-password"]', "short");
    expect({
      invalid: newPassword?.getAttribute("aria-invalid"),
      description: document.querySelector(
        `#${newPassword?.getAttribute("aria-describedby")}`
      )?.textContent,
    }).toStrictEqual({
      invalid: "true",
      description: expect.stringContaining("至少 8 位"),
    });
    input('input[autocomplete="new-password"]', "Valid123");
    const [, confirmation] = root.querySelectorAll<HTMLInputElement>(
      'input[autocomplete="new-password"]'
    );
    if (!confirmation) {
      throw new Error("Missing password confirmation");
    }
    act(() => {
      confirmation.value = "Different123";
      confirmation.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect({
      label: confirmation.labels?.[0]?.textContent,
      description: document.querySelector(
        `#${confirmation.getAttribute("aria-describedby")}`
      )?.textContent,
    }).toStrictEqual({
      label: expect.stringContaining("确认新密码"),
      description: expect.stringContaining("两次输入的密码不一致"),
    });
  });

  it("associates the domain error and identifies the current region", async () => {
    await mount();

    input('input[maxlength="15"]', "#");
    const domain = root.querySelector('input[maxlength="15"]');
    expect(domain?.getAttribute("aria-invalid")).toBe("true");
    const descriptions =
      domain?.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(
      descriptions.map((id) => document.querySelector(`#${id}`)?.textContent)
    ).toContain("域名格式有误");
    act(() => button("常居地：未设置").click());
    expect(root.querySelector('option[value="directly"]')?.textContent).toBe(
      "热门城市"
    );
  });

  it("uses the native phone rebind page and lets the user correct the destination", async () => {
    const { report } = await mount();
    vi.mocked(gmPostResponse).mockResolvedValue(
      response(settingsUrl, '{"status":"success"}')
    );
    act(() => button("换绑手机").click());
    input('input[type="tel"]', "13800002222");
    await act(() => button("下一步").click());
    expect(gmPostResponse).toHaveBeenCalledWith(
      "https://accounts.douban.com/j/mobile/rebind/check_old_phone",
      "area_code=%2B86&number=13800002222&ck=fixture",
      "https://accounts.douban.com/passport/unbind_phone",
      undefined,
      { acceptErrorStatus: true }
    );
    await vi.waitFor(() => expect(button("获取验证码")).toBeDefined());
    input('input[type="tel"]', "13900003333");
    await act(() => button("获取验证码").click());
    await vi.waitFor(() =>
      expect(report).toHaveBeenCalledWith("短信验证码已发送")
    );
    input('input[inputmode="numeric"]', "1234");
    act(() => button("修改手机号").click());
    expect(button("获取验证码").disabled).toBeFalsy();
    input('input[type="tel"]', "13900004444");
    await act(() => button("获取验证码").click());
    await vi.waitFor(() => expect(button("完成验证").disabled).toBeTruthy());
    input('input[inputmode="numeric"]', "5678");
    await act(() => button("完成验证").click());
    expect(gmPostResponse).toHaveBeenLastCalledWith(
      "https://accounts.douban.com/j/mobile/rebind/complete",
      "area_code=%2B86&number=13900004444&old_phone=%2B8613800002222&code=5678&ck=fixture",
      "https://accounts.douban.com/passport/unbind_phone",
      undefined,
      { acceptErrorStatus: true }
    );
  });

  it("offers the native page and focuses the sandboxed challenge when a save needs verification", async () => {
    await mount();
    input('input[name="nickname"]', "新昵称");
    vi.mocked(gmPostResponse).mockResolvedValueOnce(
      response(
        settingsUrl,
        JSON.stringify({
          message: "captcha_required",
          payload: {
            tc_app_id: 123,
            touch_cap_url: "https://turing.captcha.qcloud.com/TCaptcha.js",
          },
        })
      )
    );
    await act(() => button("保存更改").click());
    const frame = await vi.waitFor(() => {
      const iframe = root.querySelector("iframe");
      expect(iframe).not.toBeNull();
      return iframe;
    });
    expect(frame?.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame?.getAttribute("srcdoc")).toContain(
      `}, ${JSON.stringify(document.location.origin)});`
    );
    expect(document.activeElement?.textContent).toBe("豆瓣安全验证");
    expect(
      root.querySelector(
        'a[href="https://accounts.douban.com/passport/setting"]'
      )?.textContent
    ).toContain("前往豆瓣");
    act(() => button("取消验证").click());
    expect({
      nickname: nickname(),
      disabled: button("保存更改").disabled,
    }).toStrictEqual({ nickname: "新昵称", disabled: false });
  });

  it("requires fresh confirmation after an unknown deletion result", async () => {
    await mount();
    act(() => button("注销账号").click());
    input(".atv-account-card.is-danger input", "原昵称");
    vi.mocked(gmGetResponse).mockResolvedValueOnce(
      response(
        "https://accounts.douban.com/suicide/2",
        '<form method="post" action="/suicide/3"><button>确认注销</button></form>'
      )
    );
    vi.mocked(gmPostResponse).mockRejectedValueOnce(new Error("网络中断"));
    await act(() => button("继续注销账号").click());
    await vi.waitFor(() => expect(button("确认注销").disabled).toBeFalsy());
    await act(() => button("确认注销").click());
    await vi.waitFor(() =>
      expect(root.textContent).toContain("未能确认注销结果")
    );
    expect(gmPostResponse).toHaveBeenCalledOnce();
    act(() => button("收起").click());
    act(() => button("注销账号").click());
    expect(button("继续注销账号").disabled).toBeTruthy();
    expect(gmPostResponse).toHaveBeenCalledOnce();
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
  it.each([
    [
      "/passport/login?redir=setting",
      "<html>登录</html>",
      "登录状态已失效，请重新登录后重试。",
    ],
    [
      "/j/mobile/user/update_profile",
      "<html>服务异常</html>",
      "豆瓣返回了无法识别的响应，请确认已登录后重试。",
    ],
  ])(
    "reports a recoverable error for a native write response at %s",
    async (path, body, message) => {
      vi.mocked(gmPostResponse).mockResolvedValueOnce(
        response(`https://accounts.douban.com${path}`, body)
      );
      await expect(
        accountPost("user/update_profile", "fixture", {})
      ).rejects.toThrow(message);
    }
  );

  it("reports a recoverable error for malformed native account settings and region responses", async () => {
    vi.mocked(gmGetResponse)
      .mockResolvedValueOnce(
        response(settingsUrl, "<script>window._CONFIG = {invalid};</script>")
      )
      .mockResolvedValueOnce(
        response(
          "https://accounts.douban.com/j/location/directly/",
          "<html>错误</html>"
        )
      );
    const message = "豆瓣返回了无法识别的响应，请确认已登录后重试。";
    await expect(loadAccount()).rejects.toThrow(message);
    await expect(
      loadRegions("directly", new AbortController().signal)
    ).rejects.toThrow(message);
  });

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
