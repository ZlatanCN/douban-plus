import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LoginModal } from "@/shared/components/login-modal";
import * as passportApi from "@/shared/components/login-modal/passport-api";
import { PassportCaptchaError } from "@/shared/components/login-modal/passport-captcha-error";

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

const renderModal = (
  props: Partial<{
    onAuthenticated: () => void;
    onClose: () => void;
  }> = {}
) => {
  const host = document.createElement("div");
  document.body.append(host);
  const onAuthenticated = vi.fn<() => void>(props.onAuthenticated);
  const onClose = vi.fn<() => void>(props.onClose);
  render(
    <LoginModal onAuthenticated={onAuthenticated} onClose={onClose} />,
    host
  );
  return {
    cleanup: () => {
      render(null, host);
      host.remove();
    },
    host,
    onAuthenticated,
    onClose,
  };
};

const clickTab = (host: HTMLElement, label: string) => {
  const btn = [
    ...host.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
  ].find((el) => el.textContent?.trim() === label);
  if (!btn) {
    throw new Error(`Missing tab: ${label}`);
  }
  btn.click();
};

const clickButton = (host: HTMLElement, text: string) => {
  const btn = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
    (el) => el.textContent?.trim() === text
  );
  if (!btn) {
    throw new Error(`Missing button: ${text}`);
  }
  btn.click();
};

const setInputValue = (input: HTMLInputElement | null, value: string) => {
  if (!input) {
    throw new Error("Expected input element");
  }
  input.value = value;
  input.dispatchEvent(new Event("input", { bubbles: true }));
};

describe(LoginModal, () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it("renders QR skeleton without visible loading text, then crisp SVG QR without iframes, and completes on scan+login", async () => {
    vi.useFakeTimers();
    const qrDeferred =
      Promise.withResolvers<
        Awaited<ReturnType<typeof passportApi.createQrLogin>>
      >();
    vi.spyOn(passportApi, "createQrLogin").mockReturnValue(qrDeferred.promise);
    const pollSpy = vi
      .spyOn(passportApi, "pollQrLoginStatus")
      .mockResolvedValueOnce("scanned")
      .mockResolvedValueOnce("authenticated");

    const { cleanup, host, onAuthenticated, onClose } = renderModal();
    try {
      expect({
        hasIframe: Boolean(host.querySelector("iframe")),
        hasSkeleton: Boolean(host.querySelector(".atv-skeleton-block")),
        hasVisibleLoadingText:
          host.textContent?.includes("加载中") ||
          host.textContent?.includes("正在加载"),
      }).toStrictEqual({
        hasIframe: false,
        hasSkeleton: true,
        hasVisibleLoadingText: false,
      });

      qrDeferred.resolve({
        code: "qr_abc",
        imageUrl: "",
        loginUrl:
          "https://accounts.douban.com/accounts/login_qrcode?code=qr_abc",
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20);
      });
      await flush();

      expect(
        host.querySelector('svg[aria-label="豆瓣登录二维码"]')
      ).not.toBeNull();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      await flush();
      expect(pollSpy).toHaveBeenCalledWith("qr_abc", expect.any(AbortSignal));
      expect(host.textContent).toContain("请在手机豆瓣 App 中点击确认登录");

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      await flush();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(500);
      });
      vi.useRealTimers();
      await vi.waitFor(() => expect(onClose).toHaveBeenCalledOnce());
      expect({
        authCalls: onAuthenticated.mock.calls.length,
        closeCalls: onClose.mock.calls.length,
      }).toStrictEqual({ authCalls: 1, closeCalls: 1 });
    } finally {
      cleanup();
    }
  });

  it("handles expired QR refresh and QR error diagnostics with SMS switch", async () => {
    vi.useFakeTimers();
    const createSpy = vi
      .spyOn(passportApi, "createQrLogin")
      .mockRejectedValueOnce(new Error("网络请求超时"))
      .mockResolvedValueOnce({
        code: "qr_1",
        imageUrl: "",
        loginUrl: "https://accounts.douban.com/accounts/login_qrcode?code=qr_1",
      })
      .mockResolvedValueOnce({
        code: "qr_2",
        imageUrl: "",
        loginUrl: "https://accounts.douban.com/accounts/login_qrcode?code=qr_2",
      });
    vi.spyOn(passportApi, "pollQrLoginStatus").mockResolvedValue("expired");

    const { cleanup, host } = renderModal();
    try {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20);
      });
      await flush();
      expect(host.textContent).toContain("二维码暂时不可用");
      clickButton(host, "查看诊断信息");
      await flush();
      expect(host.textContent).toContain("网络请求超时");

      clickButton(host, "重新载入");
      await act(async () => {
        await vi.advanceTimersByTimeAsync(20);
      });
      await flush();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3000);
      });
      await flush();

      const refreshBtn = host.querySelector<HTMLButtonElement>(
        'button[aria-label="二维码已过期，点击刷新"]'
      );
      expect(refreshBtn).not.toBeNull();
      act(() => {
        refreshBtn?.click();
      });
      await flush();
      expect(createSpy).toHaveBeenCalledTimes(3);
    } finally {
      cleanup();
    }
  });

  it("supports SMS login with unambiguous +1 CA selection, Escape-scoped subviews, and TencentCaptcha auto-retry", async () => {
    vi.spyOn(passportApi, "createQrLogin").mockResolvedValue({
      code: "qr_bg",
      imageUrl: "",
      loginUrl: "https://accounts.douban.com/accounts/login_qrcode?code=qr_bg",
    });
    const smsReqSpy = vi
      .spyOn(passportApi, "requestSmsCode")
      .mockRejectedValueOnce(
        new PassportCaptchaError(
          {
            tc_app_id: "200123",
            touch_cap_url: "https://turing.captcha.qcloud.com/TCaptcha.js",
          },
          "https://accounts.douban.com/passport/login_popup?source=movie"
        )
      )
      .mockResolvedValueOnce();
    const verifySpy = vi
      .spyOn(passportApi, "verifySmsLogin")
      .mockResolvedValueOnce({ accountId: "1001" });

    const { cleanup, host, onAuthenticated, onClose } = renderModal();
    try {
      await flush();
      act(() => clickTab(host, "短信登录"));
      await flush();

      act(() => {
        host
          .querySelector<HTMLButtonElement>(".atv-login-area-trigger")
          ?.click();
      });
      await flush();
      act(() => {
        setInputValue(
          host.querySelector<HTMLInputElement>(".atv-login-area-search"),
          "加拿大"
        );
      });
      await flush();
      const caOption = host.querySelector<HTMLButtonElement>(
        '.atv-login-area-option[role="option"]'
      );
      act(() => caOption?.click());
      await flush();

      act(() => {
        host
          .querySelector<HTMLButtonElement>(".atv-login-area-trigger")
          ?.click();
      });
      await flush();
      const selectedOptions = host.querySelectorAll(
        '.atv-login-area-option[aria-selected="true"]'
      );
      const onlyCaSelected =
        selectedOptions.length === 1 &&
        Boolean(selectedOptions[0]?.textContent?.includes("加拿大"));
      act(() => {
        host
          .querySelector("#atv-login-modal")
          ?.dispatchEvent(
            new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
          );
      });
      await flush();

      act(() => {
        setInputValue(
          host.querySelector<HTMLInputElement>(
            'input[autocomplete="tel-national"]'
          ),
          "91234567"
        );
      });

      act(() => clickButton(host, "收不到验证码？"));
      await flush();
      const helpTitle = host.querySelector(
        "#atv-login-modal-title"
      )?.textContent;
      act(() => {
        host
          .querySelector("#atv-login-modal")
          ?.dispatchEvent(
            new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
          );
      });
      await flush();
      expect({
        closeCalls: onClose.mock.calls.length,
        helpTitle,
        onlyCaSelected,
        preservedPhone: host.querySelector<HTMLInputElement>(
          'input[autocomplete="tel-national"]'
        )?.value,
      }).toStrictEqual({
        closeCalls: 0,
        helpTitle: "收不到验证码",
        onlyCaSelected: true,
        preservedPhone: "91234567",
      });

      act(() => clickButton(host, "获取验证码"));
      await flush();

      const iframe = host.querySelector<HTMLIFrameElement>(
        ".atv-login-captcha-frame"
      );
      expect(iframe?.getAttribute("sandbox")).toBe("allow-scripts");
      act(() => {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: {
              accountCaptcha: true,
              randstr: "@abc",
              ret: 0,
              ticket: "t_valid",
            },
            origin: "null",
            source: iframe?.contentWindow ?? undefined,
          })
        );
      });
      await flush();
      expect(smsReqSpy).toHaveBeenLastCalledWith({
        areaCode: "+1",
        captcha: { randstr: "@abc", tc_app_id: "200123", ticket: "t_valid" },
        phone: "91234567",
      });

      act(() => {
        setInputValue(
          host.querySelector<HTMLInputElement>(
            'input[autocomplete="one-time-code"]'
          ),
          "654321"
        );
      });
      act(() => {
        host.querySelector<HTMLFormElement>("form")?.requestSubmit();
      });
      await flush();
      expect({
        authCalls: onAuthenticated.mock.calls.length,
        verifiedArgs: verifySpy.mock.calls[0]?.[0],
      }).toStrictEqual({
        authCalls: 1,
        verifiedArgs: { areaCode: "+1", code: "654321", phone: "91234567" },
      });
    } finally {
      cleanup();
    }
  });

  it("supports password overseas mode, uncommon_loc_login fallback, and 3-step password recovery with edit target & captcha", async () => {
    vi.spyOn(passportApi, "createQrLogin").mockResolvedValue({
      code: "qr_pw",
      imageUrl: "",
      loginUrl: "https://accounts.douban.com/accounts/login_qrcode?code=qr_pw",
    });
    const loginSpy = vi
      .spyOn(passportApi, "loginWithPassword")
      .mockRejectedValueOnce(
        new passportApi.PassportError("登录环境异常，建议扫码验证", {
          code: "uncommon_loc_login",
          switchToQr: true,
        })
      );
    vi.spyOn(passportApi, "requestRecoveryCode").mockResolvedValue();
    const verifyRecSpy = vi
      .spyOn(passportApi, "verifyRecoveryCode")
      .mockRejectedValueOnce(
        new PassportCaptchaError(
          {
            tc_app_id: "200456",
            touch_cap_url: "https://turing.captcha.qcloud.com/TCaptcha.js",
          },
          "https://accounts.douban.com/passport/get_password"
        )
      )
      .mockResolvedValueOnce({ vtoken: "vt_ok" });
    vi.spyOn(passportApi, "completeRecovery").mockResolvedValueOnce();

    const { cleanup, host } = renderModal();
    try {
      await flush();
      act(() => clickTab(host, "密码登录"));
      await flush();

      act(() => clickButton(host, "海外手机登录"));
      await flush();

      const initialType = host.querySelector<HTMLInputElement>(
        'input[autocomplete="current-password"]'
      )?.type;
      act(() => {
        host
          .querySelector<HTMLButtonElement>('button[aria-label="显示密码"]')
          ?.click();
      });
      await flush();
      const toggledType = host.querySelector<HTMLInputElement>(
        'input[autocomplete="current-password"]'
      )?.type;

      act(() => {
        setInputValue(
          host.querySelector<HTMLInputElement>(
            'input[autocomplete="tel-national"]'
          ),
          "91234567"
        );
        setInputValue(
          host.querySelector<HTMLInputElement>(
            'input[autocomplete="current-password"]'
          ),
          "oldpass123"
        );
      });
      act(() => {
        host.querySelector<HTMLFormElement>("form")?.requestSubmit();
      });
      await flush();
      expect({
        initialType,
        loginArgs: loginSpy.mock.calls[0]?.[0],
        showsSwitch: host.textContent?.includes("切换扫码登录"),
        toggledType,
      }).toStrictEqual({
        initialType: "password",
        loginArgs: { account: "+8691234567", password: "oldpass123" },
        showsSwitch: true,
        toggledType: "text",
      });

      act(() => clickButton(host, "忘记密码？"));
      await flush();
      const recoveryTitle = host.querySelector(
        "#atv-login-modal-title"
      )?.textContent;

      act(() => {
        host.querySelector<HTMLFormElement>("form")?.requestSubmit();
      });
      await flush();

      act(() => clickButton(host, "修改接收方式"));
      await flush();
      const returnedToIdentify = Boolean(
        host.querySelector('button[role="tab"]')
      );
      act(() => {
        host.querySelector<HTMLFormElement>("form")?.requestSubmit();
      });
      await flush();

      act(() => {
        setInputValue(
          host.querySelector<HTMLInputElement>(
            'input[autocomplete="one-time-code"]'
          ),
          "112233"
        );
      });
      act(() => {
        host.querySelector<HTMLFormElement>("form")?.requestSubmit();
      });
      await flush();

      const capFrame = host.querySelector<HTMLIFrameElement>(
        ".atv-login-captcha-frame"
      );
      act(() => {
        window.dispatchEvent(
          new MessageEvent("message", {
            data: {
              accountCaptcha: true,
              randstr: "@rec",
              ret: 0,
              ticket: "t_rec",
            },
            origin: "null",
            source: capFrame?.contentWindow ?? undefined,
          })
        );
      });
      await flush();
      expect(verifyRecSpy).toHaveBeenLastCalledWith({
        areaCode: "+86",
        captcha: { randstr: "@rec", tc_app_id: "200456", ticket: "t_rec" },
        channel: "phone",
        code: "112233",
        target: "91234567",
      });

      const passFields = host.querySelectorAll<HTMLInputElement>(
        'input[autocomplete="new-password"]'
      );
      act(() => {
        setInputValue(passFields[0] ?? null, "StrongPass!99");
        setInputValue(passFields[1] ?? null, "StrongPass!99");
      });
      act(() => {
        host.querySelector<HTMLFormElement>("form")?.requestSubmit();
      });
      await flush();
      const doneText = host.textContent ?? "";

      act(() => clickButton(host, "前往密码登录"));
      await flush();
      expect({
        prefilledAccount: host.querySelector<HTMLInputElement>(
          'input[autocomplete="username"]'
        )?.value,
        recoveryTitle,
        resetDone: doneText.includes("密码已重设"),
        returnedToIdentify,
      }).toStrictEqual({
        prefilledAccount: "91234567",
        recoveryTitle: "重设密码",
        resetDone: true,
        returnedToIdentify: true,
      });
    } finally {
      cleanup();
    }
  });

  it("opens legal reader preserving headings and OAuth popup in-modal with zero top-frame redirects", async () => {
    vi.spyOn(passportApi, "createQrLogin").mockResolvedValue({
      code: "qr_o",
      imageUrl: "",
      loginUrl: "https://accounts.douban.com/accounts/login_qrcode?code=qr_o",
    });
    vi.spyOn(passportApi, "fetchAgreementSections").mockResolvedValueOnce({
      privacy: [
        { heading: true, text: "隐私标题" },
        { text: "隐私政策第一段内容。" },
      ],
      terms: [
        { heading: true, text: "协议标题" },
        { text: "使用协议第一段内容。" },
      ],
    });
    const openSpy = vi.spyOn(window, "open").mockReturnValueOnce(null);

    const { cleanup, host } = renderModal();
    try {
      await flush();
      act(() => clickButton(host, "豆瓣使用协议"));
      await flush();
      const hasHeadingTag = Boolean(
        host.querySelector(".atv-login-legal-scroll h3")
      );
      const termsText = host.textContent ?? "";
      act(() => clickTab(host, "个人信息保护政策"));
      await flush();
      const privacyText = host.textContent ?? "";

      act(() => {
        host
          .querySelector<HTMLButtonElement>('button[aria-label="返回登录"]')
          ?.click();
      });
      await flush();

      act(() => {
        host
          .querySelector<HTMLButtonElement>(
            'button[aria-label="使用微信账号登录"]'
          )
          ?.click();
      });
      await flush();
      expect({
        hasBlockedNotice: host.textContent?.includes("未成功打开微信授权窗口"),
        hasHeadingTag,
        hasPrivacy: privacyText.includes("隐私政策第一段内容。"),
        hasTerms: termsText.includes("使用协议第一段内容。"),
        openArgs: openSpy.mock.calls[0]?.slice(0, 2),
      }).toStrictEqual({
        hasBlockedNotice: true,
        hasHeadingTag: true,
        hasPrivacy: true,
        hasTerms: true,
        openArgs: [
          expect.stringContaining(
            "https://www.douban.com/accounts/connect/wechat/"
          ),
          "douban_oauth",
        ],
      });
    } finally {
      cleanup();
    }
  });

  it("mounts the dialog overlay and surface with the shared modal base classes", () => {
    vi.spyOn(passportApi, "createQrLogin").mockReturnValue(
      Promise.withResolvers<
        Awaited<ReturnType<typeof passportApi.createQrLogin>>
      >().promise
    );
    const { cleanup, host } = renderModal();
    try {
      const dialog = host.querySelector("dialog#atv-login-modal");
      const surface = dialog?.querySelector(".atv-login-surface");
      expect({
        hasModalBase: Boolean(surface?.classList.contains("atv-modal")),
        hasOverlayBase: Boolean(
          dialog?.classList.contains("atv-modal-overlay")
        ),
        hasOverlayVariant: Boolean(
          dialog?.classList.contains("atv-login-overlay")
        ),
        hasSurfaceVariant: Boolean(
          surface?.classList.contains("atv-login-surface")
        ),
      }).toStrictEqual({
        hasModalBase: true,
        hasOverlayBase: true,
        hasOverlayVariant: true,
        hasSurfaceVariant: true,
      });
    } finally {
      cleanup();
    }
  });
});
