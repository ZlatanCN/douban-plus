import { afterEach, describe, expect, it, vi } from "vitest";

import {
  hasAuthenticatedSession,
  watchLoginSession,
} from "@/shared/components/login-modal/login-session";

import { createTestDoc, mockCookie } from "../helpers/doc";

describe("login-session", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("detects valid ck cookies while ignoring missing or empty values", () => {
    const { doc: emptyDoc } = createTestDoc("<div></div>", "/");
    const restoreEmpty = mockCookie(emptyDoc, "");
    expect(hasAuthenticatedSession(emptyDoc)).toBeFalsy();
    restoreEmpty();

    const restoreQuoted = mockCookie(emptyDoc, 'bid=123; ck=""; ue="a"');
    expect(hasAuthenticatedSession(emptyDoc)).toBeFalsy();
    restoreQuoted();

    const restoreValid = mockCookie(emptyDoc, "bid=123; ck=abcd; dbcl2=999");
    expect(hasAuthenticatedSession(emptyDoc)).toBeTruthy();
    restoreValid();
  });

  it("watches focus, visibility, and polling intervals and stops firing after stop()", () => {
    vi.useFakeTimers();
    const { doc } = createTestDoc("<div></div>", "/");
    let cookie = "";
    const restore = mockCookie(doc, "");
    vi.spyOn(doc, "cookie", "get").mockImplementation(() => cookie);
    const onAuthenticated = vi.fn<() => void>();

    const stop = watchLoginSession(doc, onAuthenticated);

    vi.advanceTimersByTime(1000);
    expect(onAuthenticated).not.toHaveBeenCalled();

    cookie = "ck=freshCk";
    doc.defaultView?.dispatchEvent(new Event("focus"));
    expect(onAuthenticated).toHaveBeenCalledOnce();

    vi.advanceTimersByTime(2000);
    expect(onAuthenticated).toHaveBeenCalledOnce();

    stop();
    restore();
  });

  it("ignores stale pre-existing ck cookies on mount and fires once ck rotates to a fresh value", () => {
    vi.useFakeTimers();
    const { doc } = createTestDoc("<div></div>", "/");
    let cookie = "ck=expiredCk";
    const restore = mockCookie(doc, "ck=expiredCk");
    vi.spyOn(doc, "cookie", "get").mockImplementation(() => cookie);
    const onAuthenticated = vi.fn<() => void>();

    const stop = watchLoginSession(doc, onAuthenticated);
    vi.advanceTimersByTime(2000);
    expect(onAuthenticated).not.toHaveBeenCalled();

    cookie = "ck=freshCkAfterReauth";
    vi.advanceTimersByTime(1000);
    expect(onAuthenticated).toHaveBeenCalledOnce();

    stop();
    restore();
  });

  it("stops watching immediately when cleanup is called before ck appears", () => {
    vi.useFakeTimers();
    const { doc } = createTestDoc("<div></div>", "/");
    let cookie = "";
    const restore = mockCookie(doc, "");
    vi.spyOn(doc, "cookie", "get").mockImplementation(() => cookie);
    const onAuthenticated = vi.fn<() => void>();

    const stop = watchLoginSession(doc, onAuthenticated);
    stop();

    cookie = "ck=later";
    doc.defaultView?.dispatchEvent(new Event("focus"));
    vi.advanceTimersByTime(3000);
    expect(onAuthenticated).not.toHaveBeenCalled();
    restore();
  });
});
