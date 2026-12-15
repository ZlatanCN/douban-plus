import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AccountTrigger } from "@/shared/components/layout/account-trigger";

const profile = {
  href: "https://www.douban.com/people/123/",
  name: "林间",
  avatarUrl: "https://img.example/avatar.jpg",
};
const onLogin = vi.fn<() => void>();
const onImageError = vi.fn<() => void>();
describe(AccountTrigger, () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement("div");
    document.body.append(root);
  });
  afterEach(() => {
    render(null, root);
    root.remove();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });
  const show = (
    user:
      | (Omit<typeof profile, "avatarUrl"> & { avatarUrl: string | null })
      | null,
    loading = false,
    self = false
  ) => {
    act(() =>
      render(
        <AccountTrigger
          account={{ profile: user, loading, onImageError }}
          onLogin={onLogin}
          self={self}
        />,
        root
      )
    );
  };

  it("resets avatar readiness and replaces a failed image with the initial", () => {
    show(profile);
    act(() => {
      const img = root.querySelector("img");
      if (img) {
        Object.defineProperties(img, {
          naturalWidth: { value: 36 },
          naturalHeight: { value: 36 },
        });
        img.dispatchEvent(new Event("load"));
      }
    });
    show({ ...profile, avatarUrl: "https://img.example/new.jpg" });
    expect(root.querySelector(".atv-account-skeleton")).toBeTruthy();
    act(() => {
      root.querySelector("img")?.dispatchEvent(new Event("error"));
    });
    expect(onImageError).toHaveBeenCalledOnce();
    expect(root.querySelector("img")).toBeNull();
    expect(root.querySelector("a")?.textContent).toMatch(/^林/u);
    show({ ...profile, avatarUrl: null, name: "" });
    expect(root.querySelector("a svg")).toBeTruthy();
  });

  it.each([true, false])(
    "scrolls on own page respecting reduced motion %s",
    (reduced) => {
      const scrollTo = vi.fn<() => void>();
      vi.stubGlobal("scrollTo", scrollTo);
      vi.stubGlobal("matchMedia", () => ({ matches: reduced }));
      show(profile, false, true);
      const button = root.querySelector("button");
      expect(button?.getAttribute("aria-current")).toBe("page");
      act(() => {
        button?.click();
      });
      expect(scrollTo).toHaveBeenCalledWith({
        top: 0,
        behavior: reduced ? "instant" : "smooth",
      });
      expect(button?.classList.contains("is-nudging")).toBe(!reduced);
    }
  );

  it("keeps focus across login and exposes a native link before avatar load", () => {
    show(null);
    const login = root.querySelector("button");
    expect(login?.getAttribute("aria-haspopup")).toBe("dialog");
    login?.focus();
    login?.click();
    expect(onLogin).toHaveBeenCalledOnce();
    show(null, true);
    expect(root.querySelector("output.atv-sr-only")).toBeTruthy();
    show(profile);
    const link = root.querySelector("a");
    expect(link?.href).toBe(profile.href);
    expect(document.activeElement).toBe(link);
  });

  it("shows the skeleton until the avatar loads", () => {
    show(profile, true);
    expect(root.querySelector(".atv-account-skeleton")).toBeTruthy();
    show(profile);
    const link = root.querySelector("a");
    expect(link?.getAttribute("aria-busy")).toBe("true");
    act(() => {
      const img = root.querySelector("img");
      if (img) {
        Object.defineProperties(img, {
          naturalWidth: { value: 36 },
          naturalHeight: { value: 36 },
        });
        img.dispatchEvent(new Event("load"));
      }
    });
    expect(root.querySelector(".atv-account-skeleton")).toBeNull();
    expect(link?.getAttribute("aria-current")).toBeNull();
    expect(link?.textContent).toContain("我的主页 · 林间");
  });
});
