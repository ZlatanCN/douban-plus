import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSnapshotCache } from "../../src/shared/utils/snapshot-cache";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 100 * DAY;
const options = {
  namespace: "test",
  version: 1,
  retentionMs: 30 * DAY,
  maxEntries: 3,
  maxBytes: 10_000,
};

const storageKey = (key: string): string => `dp:snapshot:"test":${key}`;

describe(createSnapshotCache, () => {
  beforeEach(() => {
    localStorage.clear();
    vi.spyOn(Date, "now").mockReturnValue(NOW);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads the current persisted version and validates timestamps and values", () => {
    const cache = createSnapshotCache<string>({
      ...options,
      isValue: (value): value is string => typeof value === "string",
    });
    expect(cache.set("a", "value", NOW)).toBeTruthy();
    expect(cache.get("a")).toStrictEqual({
      version: 1,
      checkedAt: NOW,
      value: "value",
    });
    expect(
      createSnapshotCache({ ...options, version: 2 }).get("a")
    ).toBeUndefined();
    expect(cache.set("a", "future", NOW + 1)).toBeFalsy();
    expect(cache.set("a", "invalid", Number.NaN)).toBeFalsy();
  });

  it.each([
    "{",
    ...[{ value: 6 }, { checkedAt: "0" }, { checkedAt: NOW + 1 }].map((data) =>
      JSON.stringify({
        version: 1,
        checkedAt: NOW,
        writeOrder: NOW,
        value: "value",
        ...data,
      })
    ),
  ])("misses invalid persisted records (%s)", (raw) => {
    const cache = createSnapshotCache<string>({
      ...options,
      isValue: (value): value is string => typeof value === "string",
    });
    localStorage.setItem(storageKey("a"), raw);
    expect(cache.get("a")).toBeUndefined();
  });

  it("honors shorter retention and caps retention at 30 days", () => {
    const cache = createSnapshotCache({ ...options, retentionMs: 45 * DAY });
    expect(cache.set("expired", 1, NOW - 30 * DAY)).toBeFalsy();
    cache.set("a", 2, NOW - 29 * DAY);
    expect(
      createSnapshotCache({ ...options, retentionMs: DAY }).get("a")
    ).toBeUndefined();
    vi.mocked(Date.now).mockReturnValue(NOW + DAY);
    expect(cache.get("a")).toBeUndefined();
    expect(cache.set("b", 3, NOW + DAY)).toBeTruthy();
    expect(localStorage.getItem(storageKey("a"))).toBeNull();
  });

  it("reads other instances' updates and blocks older writes", () => {
    const first = createSnapshotCache<string>(options);
    const second = createSnapshotCache<string>(options);
    expect(first.set("a", "first", NOW - 1)).toBeTruthy();
    expect(second.set("a", "second", NOW)).toBeTruthy();
    expect(first.get("a")?.value).toBe("second");
    expect(first.set("a", "stale", NOW - 1)).toBeFalsy();
    localStorage.removeItem(storageKey("a"));
    expect(first.get("a")).toBeUndefined();
  });

  it("prunes expired entries before evicting the oldest write without rewriting survivors", () => {
    const cache = createSnapshotCache({ ...options, retentionMs: DAY });
    const writes = vi.spyOn(localStorage, "setItem");
    localStorage.setItem("unrelated", "keep");
    cache.set("first", 1, NOW);
    cache.set("expires", 2, NOW - DAY + 1);
    cache.set("third", 3, NOW - 5);
    vi.mocked(Date.now).mockReturnValue(NOW + 1);
    writes.mockClear();
    cache.set("fourth", 4, NOW);
    expect(writes.mock.calls.map(([key]) => key)).toStrictEqual([
      storageKey("fourth"),
    ]);
    expect(localStorage.getItem(storageKey("expires"))).toBeNull();
    expect(cache.get("first")?.value).toBe(1);
    cache.set("fifth", 5, NOW);
    expect(localStorage.getItem(storageKey("first"))).toBeNull();
    expect(cache.get("third")?.value).toBe(3);
  });

  it("does not restore a key removed between scanning and writing", () => {
    const cache = createSnapshotCache<string>(options);
    cache.set("a", "original", NOW);
    const getItem = localStorage.getItem.bind(localStorage);
    const reads = vi.spyOn(localStorage, "getItem");
    reads.mockImplementationOnce(getItem).mockImplementationOnce((key) => {
      localStorage.removeItem(key);
      return null;
    });
    expect(cache.set("a", "racing write", NOW)).toBeFalsy();
    expect(cache.get("a")).toBeUndefined();
  });

  it("bounds approximate bytes and rejects a single oversized entry", () => {
    const cache = createSnapshotCache<string>({ ...options, maxBytes: 350 });
    expect(cache.set("a", "a".repeat(40), NOW)).toBeTruthy();
    expect(cache.set("b", "b".repeat(40), NOW)).toBeTruthy();
    expect(cache.get("a")).toBeUndefined();
    expect(cache.set("b", "b".repeat(200), NOW)).toBeFalsy();
    expect(cache.get("b")?.value).toBe("b".repeat(40));
  });

  it("keeps a failed write in memory only while its persisted baseline is current", () => {
    const cache = createSnapshotCache<{ status: string }>(options);
    const other = createSnapshotCache({ ...options, maxEntries: 1 });
    cache.set("a", { status: "persisted" }, NOW - 1);
    const writes = vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new DOMException("Quota full", "QuotaExceededError");
    });
    expect(cache.set("a", { status: "pending" }, NOW)).toBeTruthy();
    expect(cache.set("a", { status: "older" }, NOW - 1)).toBeFalsy();
    const snapshot = cache.get("a");
    if (snapshot) {
      snapshot.value.status = "changed by caller";
    }
    expect(cache.get("a")?.value.status).toBe("pending");
    writes.mockRestore();
    other.set("b", "evicts a", NOW);
    expect(cache.get("a")).toBeUndefined();
    cache.set("c", { status: "third" }, NOW);
    expect(localStorage.getItem(storageKey("a"))).toBeNull();
  });

  it("retains bounded memory when storage is inaccessible", () => {
    const cache = createSnapshotCache({ ...options, maxEntries: 1 });
    vi.spyOn(globalThis, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Access denied", "SecurityError");
    });
    expect(cache.set("a", 1, NOW)).toBeTruthy();
    expect(cache.get("a")?.value).toBe(1);
    expect(cache.set("b", 2, NOW)).toBeTruthy();
    expect(cache.get("a")).toBeUndefined();
    expect(cache.get("b")?.value).toBe(2);
  });
});
