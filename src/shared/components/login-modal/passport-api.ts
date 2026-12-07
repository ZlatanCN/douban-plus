import type { CaptchaProof } from "@/shared/components/captcha/tencent-captcha-frame";
import { getCk, gmGetResponse, gmPostResponse } from "@/shared/utils/request";

import { PassportCaptchaError } from "./passport-captcha-error";

const PASSPORT_ORIGIN = "https://accounts.douban.com";
const PASSPORT_REFERER = `${PASSPORT_ORIGIN}/passport/login_popup?source=movie`;
const RESET_PASSWORD_REFERER = `${PASSPORT_ORIGIN}/passport/get_password`;
const AGREEMENT_URL = `${PASSPORT_ORIGIN}/passport/agreement?hide_accept=1`;

type QrPollState =
  | "pending"
  | "scanned"
  | "authenticated"
  | "expired"
  | "cancelled";

type QrLoginSession = {
  code: string;
  imageUrl: string;
  loginUrl: string;
};

type OAuthProvider = "wechat" | "weibo" | "qq";

type RecoveryChannel = "phone" | "email";

type AgreementEntry = {
  heading?: boolean;
  text: string;
};

type AgreementSectionContent = {
  privacy: AgreementEntry[];
  terms: AgreementEntry[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const readString = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

class PassportError extends Error {
  readonly code: string;
  readonly switchToPhone: boolean;
  readonly switchToQr: boolean;

  constructor(
    message: string,
    options: {
      code?: string;
      switchToPhone?: boolean;
      switchToQr?: boolean;
    } = {}
  ) {
    super(message);
    this.name = "PassportError";
    this.code = options.code ?? "passport_error";
    this.switchToQr = options.switchToQr ?? false;
    this.switchToPhone = options.switchToPhone ?? false;
  }
}

const parseJsonPayload = (text: string): Record<string, unknown> => {
  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) ? parsed : {};
  } catch {
    throw new PassportError("豆瓣返回了无法解析的响应。", {
      code: "invalid_json",
    });
  }
};

const parsePassportResult = (
  responseText: string,
  nativeUrl = PASSPORT_REFERER
): Record<string, unknown> => {
  const data = parseJsonPayload(responseText);
  const code = readString(data.message) || readString(data.msg);
  if (code === "captcha_required") {
    throw new PassportCaptchaError(
      isRecord(data.payload) ? data.payload : {},
      nativeUrl
    );
  }
  if (data.status !== "success") {
    const description =
      readString(data.description) ||
      readString(data.localized_message) ||
      "操作未能完成，请检查输入后重试。";
    throw new PassportError(description, {
      code: code || "request_failed",
      switchToPhone: code === "require_phone_reset",
      switchToQr: code === "uncommon_loc_login",
    });
  }
  return isRecord(data.payload) ? data.payload : {};
};

const passportPost = async (
  path: string,
  fields: Record<string, string>,
  options: {
    captcha?: CaptchaProof | undefined;
    referer?: string | undefined;
    signal?: AbortSignal | undefined;
  } = {}
): Promise<Record<string, unknown>> => {
  const body = new URLSearchParams(fields);
  const ck = getCk();
  if (ck) {
    body.set("ck", ck);
  }
  if (options.captcha) {
    body.set("ticket", options.captcha.ticket);
    body.set("randstr", options.captcha.randstr);
    body.set("tc_app_id", options.captcha.tc_app_id);
  }
  const referer = options.referer ?? PASSPORT_REFERER;
  const response = await gmPostResponse(
    `${PASSPORT_ORIGIN}/j/mobile/${path}`,
    body.toString(),
    referer,
    undefined,
    {
      acceptErrorStatus: true,
      ...(options.signal ? { signal: options.signal } : {}),
    }
  );
  return parsePassportResult(response.responseText, referer);
};

const createQrLogin = async (signal?: AbortSignal): Promise<QrLoginSession> => {
  const payload = await passportPost(
    "login/qrlogin_code",
    { source: "movie" },
    { signal }
  );
  const code = readString(payload.code);
  const loginUrl = readString(payload.login_url);
  const imageUrl = readString(payload.img);
  if (!(code && (loginUrl || imageUrl))) {
    throw new PassportError("未能生成登录二维码，请稍后重试。", {
      code: "qr_missing",
    });
  }
  return { code, imageUrl, loginUrl };
};

const mapQrStatus = (raw: string): QrPollState => {
  switch (raw) {
    case "login": {
      return "authenticated";
    }
    case "scan": {
      return "scanned";
    }
    case "invalid": {
      return "expired";
    }
    case "cancel": {
      return "cancelled";
    }
    default: {
      return "pending";
    }
  }
};

const pollQrLoginStatus = async (
  code: string,
  signal?: AbortSignal
): Promise<QrPollState> => {
  const url = `${PASSPORT_ORIGIN}/j/mobile/login/qrlogin_status?code=${encodeURIComponent(code)}`;
  const response = await gmGetResponse(url, PASSPORT_REFERER, {
    acceptErrorStatus: true,
    ...(signal ? { signal } : {}),
  });
  const payload = parsePassportResult(response.responseText);
  return mapQrStatus(readString(payload.login_status));
};

const requestSmsCode = async ({
  areaCode,
  captcha,
  phone,
  signal,
}: {
  areaCode: string;
  captcha?: CaptchaProof | undefined;
  phone: string;
  signal?: AbortSignal | undefined;
}): Promise<void> => {
  await passportPost(
    "login/request_phone_code",
    {
      analytics: "analytics_log",
      area_code: areaCode,
      number: phone,
    },
    { captcha, signal }
  );
};

const verifySmsLogin = async ({
  areaCode,
  captcha,
  code,
  phone,
  signal,
}: {
  areaCode: string;
  captcha?: CaptchaProof | undefined;
  code: string;
  phone: string;
  signal?: AbortSignal | undefined;
}): Promise<{ accountId: string }> => {
  const payload = await passportPost(
    "login/verify_phone_code",
    {
      area_code: areaCode,
      code,
      number: phone,
    },
    { captcha, signal }
  );
  const info = isRecord(payload.account_info) ? payload.account_info : {};
  return { accountId: readString(info.id) };
};

const loginWithPassword = async ({
  account,
  captcha,
  password,
  signal,
}: {
  account: string;
  captcha?: CaptchaProof | undefined;
  password: string;
  signal?: AbortSignal | undefined;
}): Promise<void> => {
  await passportPost(
    "login/basic",
    {
      name: account,
      password,
      remember: "true",
    },
    { captcha, signal }
  );
};

const requestRecoveryCode = async ({
  areaCode,
  captcha,
  channel,
  signal,
  target,
}: {
  areaCode: string;
  captcha?: CaptchaProof | undefined;
  channel: RecoveryChannel;
  signal?: AbortSignal | undefined;
  target: string;
}): Promise<void> => {
  const fields: Record<string, string> =
    channel === "phone"
      ? { analytics: "analytics_log", area_code: areaCode, number: target }
      : { analytics: "analytics_log", email: target };
  const path =
    channel === "phone"
      ? "reset_password/request_phone_code"
      : "reset_password/request_email_code";
  await passportPost(path, fields, {
    captcha,
    referer: RESET_PASSWORD_REFERER,
    signal,
  });
};

const verifyRecoveryCode = async ({
  areaCode,
  captcha,
  channel,
  code,
  signal,
  target,
}: {
  areaCode: string;
  captcha?: CaptchaProof | undefined;
  channel: RecoveryChannel;
  code: string;
  signal?: AbortSignal | undefined;
  target: string;
}): Promise<{ vtoken: string }> => {
  const fields: Record<string, string> =
    channel === "phone"
      ? { area_code: areaCode, code, number: target }
      : { code, email: target };
  const path =
    channel === "phone"
      ? "reset_password/verify_phone_code"
      : "reset_password/verify_email_code";
  const payload = await passportPost(path, fields, {
    captcha,
    referer: RESET_PASSWORD_REFERER,
    signal,
  });
  const vtoken = readString(payload.vtoken);
  if (!vtoken) {
    throw new PassportError("验证码校验未返回有效凭证。", {
      code: "missing_vtoken",
    });
  }
  return { vtoken };
};

const completeRecovery = async ({
  areaCode,
  captcha,
  channel,
  password,
  signal,
  target,
  vtoken,
}: {
  areaCode: string;
  captcha?: CaptchaProof | undefined;
  channel: RecoveryChannel;
  password: string;
  signal?: AbortSignal | undefined;
  target: string;
  vtoken: string;
}): Promise<void> => {
  const fields: Record<string, string> =
    channel === "phone"
      ? { area_code: areaCode, number: target, password, vtoken }
      : { email: target, password, vtoken };
  await passportPost("reset_password/complete", fields, {
    captcha,
    referer: RESET_PASSWORD_REFERER,
    signal,
  });
};

const fetchAgreementSections = async (
  signal?: AbortSignal
): Promise<AgreementSectionContent> => {
  const response = await gmGetResponse(
    AGREEMENT_URL,
    PASSPORT_REFERER,
    signal ? { signal } : undefined
  );
  const parsedDoc = new DOMParser().parseFromString(
    response.responseText,
    "text/html"
  );
  const root =
    parsedDoc.querySelector(".agreement-content, .article, main") ??
    parsedDoc.body;
  const terms: AgreementEntry[] = [];
  const privacy: AgreementEntry[] = [];
  let bucket: "terms" | "privacy" = "terms";

  for (const node of root.querySelectorAll("h1, h2, h3, p, li")) {
    const text = (node.textContent ?? "").replaceAll(/\s+/gu, " ").trim();
    if (!text) {
      continue;
    }
    const isHeading = /^H[1-3]$/u.test(node.tagName);
    if (isHeading && /隐私|个人信息/u.test(text)) {
      bucket = "privacy";
    } else if (isHeading && /使用协议|服务协议/u.test(text)) {
      bucket = "terms";
    }
    const entry: AgreementEntry = isHeading
      ? { heading: true, text }
      : { text };
    if (bucket === "privacy") {
      privacy.push(entry);
    } else {
      terms.push(entry);
    }
  }

  return {
    privacy: privacy.length > 0 ? privacy : terms,
    terms: terms.length > 0 ? terms : privacy,
  };
};

const buildOAuthUrl = (provider: OAuthProvider, redir = "/"): string => {
  const pathMap: Record<OAuthProvider, string> = {
    qq: "qq",
    weibo: "sina_weibo",
    wechat: "wechat",
  };
  const encodedRedir = encodeURIComponent(redir);
  const fallback = provider === "weibo" ? "&fallback=" : "";
  return `https://www.douban.com/accounts/connect/${pathMap[provider]}/?from=movie&redir=${encodedRedir}${fallback}`;
};

export {
  buildOAuthUrl,
  completeRecovery,
  createQrLogin,
  fetchAgreementSections,
  loginWithPassword,
  PassportCaptchaError,
  PassportError,
  pollQrLoginStatus,
  requestRecoveryCode,
  requestSmsCode,
  verifyRecoveryCode,
  verifySmsLogin,
};
export type {
  AgreementEntry,
  AgreementSectionContent,
  OAuthProvider,
  QrLoginSession,
  QrPollState,
  RecoveryChannel,
};
