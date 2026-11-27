import { describe, expect, it } from "vitest";

import {
  installLoginFrameTheme,
  isDoubanLoginFrame,
} from "@/shared/components/login-modal/login-frame-theme";

describe("login frame theme", () => {
  it.each([
    [
      "https://accounts.douban.com/passport/login_popup?source=movie",
      true,
      true,
    ],
    [
      "https://accounts.douban.com/passport/login_popup?source=movie",
      false,
      true,
    ],
    ["https://accounts.douban.com/passport/login", false, true],
    ["https://accounts.douban.com/passport/login", true, false],
    ["http://accounts.douban.com/passport/login_popup", true, false],
    ["https://accounts.douban.com:444/passport/login_popup", true, false],
    ["https://accounts.douban.com/passport/login_popup_extra", true, false],
    ["https://accounts.douban.com/passport/register", true, false],
    ["https://movie.douban.com/subject/1292052/", true, false],
  ])("matches %s with embedded=%s as %s", (url, inFrame, expected) => {
    expect(isDoubanLoginFrame(new URL(url), inFrame)).toBe(expected);
  });

  it("installs one scoped ATV login style tag", () => {
    installLoginFrameTheme();
    installLoginFrameTheme();

    const styles = document.querySelectorAll("#atv-login-frame-theme");
    expect(styles).toHaveLength(1);
    expect(styles[0]?.textContent).toContain(".account-tab-scan");
    expect(styles[0]?.textContent).toContain(".global-phone-input-input");
    expect(styles[0]?.textContent).toContain(".account-quick");
    expect(styles[0]?.textContent).toContain("--atv-login-accent");
  });

  it("installed style tag excludes JS-like patterns", () => {
    installLoginFrameTheme();

    const styles = document.querySelectorAll("#atv-login-frame-theme");
    expect(styles[0]?.textContent).not.toContain("password.value");
    expect(styles[0]?.textContent).not.toContain("addEventListener");
    expect(styles[0]?.textContent).not.toContain("body > #wrapper");
  });
});
