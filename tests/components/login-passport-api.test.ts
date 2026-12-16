import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildOAuthUrl,
  completeRecovery,
  createQrLogin,
  fetchAgreementSections,
  loginWithPassword,
  PassportError,
  pollQrLoginStatus,
  requestRecoveryCode,
  requestSmsCode,
  verifyRecoveryCode,
  verifySmsLogin,
} from "@/shared/components/login-modal/passport-api";
import { PassportCaptchaError } from "@/shared/components/login-modal/passport-captcha-error";
import * as requestModule from "@/shared/utils/request";

const okJson = (payload: unknown, url = "https://accounts.douban.com/") => ({
  finalUrl: url,
  responseText: JSON.stringify(payload),
  status: 200,
});

describe("passport-api", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates and polls QR login codes across all Douban states", async () => {
    const postSpy = vi
      .spyOn(requestModule, "gmPostResponse")
      .mockResolvedValueOnce(
        okJson({
          payload: {
            code: "qr_token_123",
            login_url:
              "https://accounts.douban.com/accounts/login_qrcode?code=qr_token_123",
          },
          status: "success",
        })
      );

    const qr = await createQrLogin();
    expect(qr).toStrictEqual({
      code: "qr_token_123",
      imageUrl: "",
      loginUrl:
        "https://accounts.douban.com/accounts/login_qrcode?code=qr_token_123",
    });
    expect(postSpy).toHaveBeenCalledWith(
      "https://accounts.douban.com/j/mobile/login/qrlogin_code",
      expect.any(String),
      "https://accounts.douban.com/passport/login_popup?source=movie",
      undefined,
      expect.objectContaining({ acceptErrorStatus: true })
    );

    vi.spyOn(requestModule, "gmGetResponse")
      .mockResolvedValueOnce(
        okJson({ payload: { login_status: "" }, status: "success" })
      )
      .mockResolvedValueOnce(
        okJson({ payload: { login_status: "scan" }, status: "success" })
      )
      .mockResolvedValueOnce(
        okJson({ payload: { login_status: "invalid" }, status: "success" })
      )
      .mockResolvedValueOnce(
        okJson({ payload: { login_status: "cancel" }, status: "success" })
      )
      .mockResolvedValueOnce(
        okJson({ payload: { login_status: "login" }, status: "success" })
      );

    const statuses = [
      await pollQrLoginStatus("qr_token_123"),
      await pollQrLoginStatus("qr_token_123"),
      await pollQrLoginStatus("qr_token_123"),
      await pollQrLoginStatus("qr_token_123"),
      await pollQrLoginStatus("qr_token_123"),
    ];
    expect(statuses).toStrictEqual([
      "pending",
      "scanned",
      "expired",
      "cancelled",
      "authenticated",
    ]);
  });

  it("handles SMS OTP request and verification including captcha challenge", async () => {
    vi.spyOn(requestModule, "gmPostResponse")
      .mockResolvedValueOnce(
        okJson({
          message: "captcha_required",
          payload: {
            tc_app_id: 200_123,
            touch_cap_url: "https://turing.captcha.qcloud.com/TCaptcha.js",
          },
          status: "failed",
        })
      )
      .mockResolvedValueOnce(okJson({ payload: {}, status: "success" }))
      .mockResolvedValueOnce(
        okJson({
          payload: { account_info: { id: "98765" } },
          status: "success",
        })
      );

    await expect(
      requestSmsCode({ areaCode: "+86", phone: "13800138000" })
    ).rejects.toBeInstanceOf(PassportCaptchaError);

    await expect(
      requestSmsCode({
        areaCode: "+86",
        captcha: { randstr: "@r", tc_app_id: "200123", ticket: "t_ok" },
        phone: "13800138000",
      })
    ).resolves.toBeUndefined();

    const verified = await verifySmsLogin({
      areaCode: "+86",
      code: "123456",
      phone: "13800138000",
    });
    expect(verified).toStrictEqual({ accountId: "98765" });
  });

  it("handles password login and uncommon_loc_login QR fallback flag", async () => {
    const postSpy = vi
      .spyOn(requestModule, "gmPostResponse")
      .mockResolvedValueOnce(
        okJson({
          description: "当前登录环境异常，请扫码验证",
          message: "uncommon_loc_login",
          status: "failed",
        })
      )
      .mockResolvedValueOnce(okJson({ payload: {}, status: "success" }));

    await expect(
      loginWithPassword({
        account: "+85291234567",
        password: "secret",
      })
    ).rejects.toSatisfy(
      (err: unknown) => err instanceof PassportError && err.switchToQr
    );

    await expect(
      loginWithPassword({ account: "user@example.com", password: "secret" })
    ).resolves.toBeUndefined();
    expect(postSpy).toHaveBeenLastCalledWith(
      "https://accounts.douban.com/j/mobile/login/basic",
      expect.stringContaining("remember=true"),
      "https://accounts.douban.com/passport/login_popup?source=movie",
      undefined,
      expect.objectContaining({ acceptErrorStatus: true })
    );
  });

  it("completes 3-step password recovery and handles require_phone_reset", async () => {
    vi.spyOn(requestModule, "gmPostResponse")
      .mockResolvedValueOnce(okJson({ payload: {}, status: "success" }))
      .mockResolvedValueOnce(
        okJson({
          description: "该账号需使用绑定手机号找回",
          message: "require_phone_reset",
          status: "failed",
        })
      )
      .mockResolvedValueOnce(
        okJson({ payload: { vtoken: "vt_999" }, status: "success" })
      )
      .mockResolvedValueOnce(okJson({ payload: {}, status: "success" }));

    await requestRecoveryCode({
      areaCode: "+86",
      channel: "email",
      target: "user@example.com",
    });

    await expect(
      verifyRecoveryCode({
        areaCode: "+86",
        channel: "email",
        code: "123456",
        target: "user@example.com",
      })
    ).rejects.toMatchObject({ switchToPhone: true });

    const verified = await verifyRecoveryCode({
      areaCode: "+86",
      channel: "phone",
      code: "654321",
      target: "13800138000",
    });
    expect(verified).toStrictEqual({ vtoken: "vt_999" });

    await expect(
      completeRecovery({
        areaCode: "+86",
        channel: "phone",
        password: "NewPassword!23",
        target: "13800138000",
        vtoken: "vt_999",
      })
    ).resolves.toBeUndefined();
  });

  it("parses agreement HTML safely into terms and privacy sections and builds OAuth URLs", async () => {
    vi.spyOn(requestModule, "gmGetResponse").mockResolvedValueOnce({
      finalUrl: "https://accounts.douban.com/passport/agreement?hide_accept=1",
      responseText: `
        <div class="agreement-content">
          <h2>豆瓣使用协议</h2>
          <p>第一条 协议条款正文。</p>
          <h2>个人信息保护政策</h2>
          <p>我们严格保护用户信息。</p>
          <script>alert(1)</script>
        </div>
      `,
      status: 200,
    });

    const parsed = await fetchAgreementSections();
    expect({
      hasHeading: parsed.terms.some((entry) => entry.heading),
      hasPrivacy: parsed.privacy.length > 0,
      hasTerms: parsed.terms.length > 0,
      sanitized: !parsed.terms
        .map((e) => e.text)
        .join(" ")
        .includes("alert"),
    }).toStrictEqual({
      hasHeading: true,
      hasPrivacy: true,
      hasTerms: true,
      sanitized: true,
    });

    expect({
      qq: buildOAuthUrl("qq"),
      wechat: buildOAuthUrl("wechat"),
      weibo: buildOAuthUrl("weibo"),
    }).toStrictEqual({
      qq: expect.stringContaining(
        "https://www.douban.com/accounts/connect/qq/"
      ),
      wechat: expect.stringContaining(
        "https://www.douban.com/accounts/connect/wechat/"
      ),
      weibo: expect.stringContaining(
        "https://www.douban.com/accounts/connect/sina_weibo/"
      ),
    });
  });
});
