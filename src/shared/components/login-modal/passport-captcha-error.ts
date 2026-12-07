const readAppId = (value: unknown): string => {
  if (typeof value === "string") {
    return value.trim();
  }
  if (typeof value === "number") {
    return String(value);
  }
  return "";
};

class PassportCaptchaError extends Error {
  readonly appId: string;
  readonly nativeUrl: string;
  readonly scriptUrl: string;

  constructor(payload: Record<string, unknown>, nativeUrl: string) {
    super("请完成安全验证后继续。");
    this.name = "PassportCaptchaError";
    this.appId = readAppId(payload.tc_app_id);
    this.scriptUrl =
      typeof payload.touch_cap_url === "string"
        ? payload.touch_cap_url.trim()
        : "";
    this.nativeUrl = nativeUrl;
  }
}

export { PassportCaptchaError };
