import { describe, expect, it, vi, onTestFinished } from "vitest";

import { StickyNav } from "@/shared/components/layout/sticky-nav";
import * as loginSession from "@/shared/components/login-modal/login-session";
import * as profiles from "@/shared/runtime/account-profile";
import { stickyNavPreference } from "@/shared/runtime/sticky-nav-preference";

import { makeProps, renderNavigation } from "./sticky-nav-test-support";

describe(StickyNav, () => {
  it("opens shared login on standalone pages and preserves the auto nav until completion", async () => {
    onTestFinished(() => {
      vi.restoreAllMocks();
    });
    vi.spyOn(stickyNavPreference, "getMode").mockReturnValue("auto");
    const ready = Promise.withResolvers<() => void>();
    vi.spyOn(loginSession, "watchLoginSession").mockImplementation(
      (_doc, done) => {
        ready.resolve(done);
        return () => {};
      }
    );
    vi.spyOn(profiles, "resolveAccountProfile").mockResolvedValue({
      name: "我",
      href: "https://www.douban.com/people/123/",
      avatarUrl: null,
    });
    const root = renderNavigation(<StickyNav {...makeProps()} />);
    expect(root.querySelector("nav")?.hasAttribute("inert")).toBeTruthy();
    const nav = root.querySelector("nav");
    root
      .querySelector<HTMLButtonElement>("button.atv-account-trigger")
      ?.click();
    const finish = await ready.promise;
    expect(nav?.hasAttribute("inert")).toBeFalsy();
    expect(root.querySelectorAll("#atv-login-modal")).toHaveLength(1);
    finish();
    await vi.waitFor(() =>
      expect(
        root.querySelector("a.atv-account-trigger")?.getAttribute("href")
      ).toBe("https://www.douban.com/people/123/")
    );
    expect(nav?.hasAttribute("inert")).toBeTruthy();
  });

  it("renders the title from data.title.primary", () => {
    const root = renderNavigation(<StickyNav {...makeProps()} />);
    expect(root.querySelector(".atv-stickynav-title")?.textContent).toBe(
      "肖申克的救赎"
    );
  });

  it("removes hidden navigation from the keyboard focus order", () => {
    const root = renderNavigation(<StickyNav {...makeProps()} />);

    expect(root.querySelector("nav")?.hasAttribute("inert")).toBeTruthy();
  });

  it("falls back to data.title.full when primary is empty", () => {
    const root = renderNavigation(
      <StickyNav
        {...makeProps({
          title: { full: "Fallback Title", primary: "" },
        })}
      />
    );
    expect(root.querySelector(".atv-stickynav-title")?.textContent).toBe(
      "Fallback Title"
    );
  });

  it("renders each section link with href and label", () => {
    const root = renderNavigation(<StickyNav {...makeProps()} />);
    const links = root.querySelectorAll<HTMLAnchorElement>(
      ".atv-stickynav-jumps a"
    );
    expect(links).toHaveLength(3);
    expect(links[0].textContent).toBe("演职员");
    expect(links[0].getAttribute("href")).toBe("#atv-cast");
    expect(links[1].textContent).toBe("剧照");
    expect(links[1].getAttribute("href")).toBe("#atv-photos");
  });

  it("renders third section link with label and href", () => {
    const root = renderNavigation(<StickyNav {...makeProps()} />);
    const links = root.querySelectorAll<HTMLAnchorElement>(
      ".atv-stickynav-jumps a"
    );
    expect(links[2].textContent).toBe("短评");
    expect(links[2].getAttribute("href")).toBe("#atv-comments");
  });

  it("renders no section links when sections array is empty", () => {
    const root = renderNavigation(
      <StickyNav {...makeProps({ sections: [] })} />
    );
    expect(root.querySelectorAll(".atv-stickynav-jumps a")).toHaveLength(0);
    expect(root.querySelector(".atv-stickynav-title")?.textContent).toBe(
      "肖申克的救赎"
    );
  });

  it("prevents default for ordinary jump link clicks", () => {
    const root = renderNavigation(<StickyNav {...makeProps()} />);
    const link = root.querySelector<HTMLAnchorElement>(
      ".atv-stickynav-jumps a"
    );
    const event = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
    });
    link?.dispatchEvent(event);
    expect(event.defaultPrevented).toBeTruthy();
  });

  it.each([
    { name: "middle-button", button: 1 },
    { name: "Alt-modified", altKey: true },
    { name: "Control-modified", ctrlKey: true },
    { name: "Command-modified", metaKey: true },
    { name: "Shift-modified", shiftKey: true },
  ])("leaves $name jump clicks to the browser", ({ name, ...options }) => {
    const root = renderNavigation(<StickyNav {...makeProps()} />);
    const link = root.querySelector<HTMLAnchorElement>(
      ".atv-stickynav-jumps a"
    );
    const event = new MouseEvent("click", {
      bubbles: true,
      cancelable: true,
      ...options,
    });
    link?.dispatchEvent(event);

    expect(event.defaultPrevented).toBeFalsy();
  });
});
