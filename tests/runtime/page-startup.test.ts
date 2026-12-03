import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { startEnhancedPage } from "@/shared/runtime/page-startup";
import {
  installStartupCover,
  STARTUP_COVER_ID,
} from "@/shared/runtime/startup-cover";

const startupCover = (): HTMLElement | null =>
  document.querySelector(`#${STARTUP_COVER_ID}`);

describe(startEnhancedPage, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    installStartupCover(document, "body { opacity: 0 }", STARTUP_COVER_ID);
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("reveals the document if the application entry never loads", () => {
    expect(startupCover()).not.toBeNull();
    vi.advanceTimersByTime(4000);
    expect(startupCover()).toBeNull();
  });

  it("covers the native document before preparation and until async mounting ends", async () => {
    const preparation = Promise.withResolvers<undefined>();
    const mounting = Promise.withResolvers<undefined>();
    const mountStarted = Promise.withResolvers<undefined>();
    const startup = startEnhancedPage(
      document,
      () => {
        mountStarted.resolve(undefined);
        return mounting.promise;
      },
      () => preparation.promise
    );

    expect(startupCover()).not.toBeNull();
    preparation.resolve(undefined);
    await mountStarted.promise;
    expect(startupCover()).not.toBeNull();

    mounting.resolve(undefined);
    await startup;
    expect(startupCover()).toBeNull();
  });

  it("reveals the native document if preparation fails", async () => {
    const startup = startEnhancedPage(
      document,
      () => {
        throw new Error("unexpected mount");
      },
      () => Promise.reject(new Error("stylesheet unavailable"))
    );

    await expect(startup).rejects.toThrow("stylesheet unavailable");
    expect(startupCover()).toBeNull();
  });
});
