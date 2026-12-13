const MAX_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

type SnapshotEnvelope<T> = {
  version: number;
  checkedAt: number;
  value: T;
};

type SnapshotCacheOptions<T> = {
  namespace: string;
  version: number;
  retentionMs: number;
  maxEntries: number;
  /** Approximate UTF-16 bytes of storage keys and serialized entries. */
  maxBytes: number;
  isValue?: (value: unknown) => value is T;
};

type SnapshotCache<T> = {
  get: (key: string) => SnapshotEnvelope<T> | undefined;
  /** Returns true when accepted into storage or the in-memory fallback. */
  set: (key: string, value: T, checkedAt: number) => boolean;
  delete: (key: string) => void;
};

type Entry<T> = SnapshotEnvelope<T> & {
  raw: string;
  writeOrder: number;
  // A failed write shadows only the storage value it tried to replace.
  fallbackFrom?: string | null;
};

const sizeOf = (key: string, rawLength: number): number =>
  2 * (key.length + rawLength);

const createSnapshotCache = <T>({
  namespace,
  version,
  retentionMs,
  maxEntries,
  maxBytes,
  isValue,
}: SnapshotCacheOptions<T>): SnapshotCache<T> => {
  const prefix = `dp:snapshot:${JSON.stringify(namespace)}:`;
  const retention = Math.min(retentionMs, MAX_RETENTION_MS);
  let memory = new Map<string, Entry<T>>();
  let storageDisabled = false;

  const isRetained = (checkedAt: unknown, now: number): checkedAt is number =>
    typeof checkedAt === "number" &&
    Number.isFinite(checkedAt) &&
    checkedAt >= 0 &&
    checkedAt <= now &&
    now - checkedAt < retention;

  const parse = (raw: string | null, now: number): Entry<T> | undefined => {
    if (raw === null) {
      return undefined;
    }
    try {
      const data: unknown = JSON.parse(raw);
      if (
        data &&
        typeof data === "object" &&
        "version" in data &&
        data.version === version &&
        "checkedAt" in data &&
        isRetained(data.checkedAt, now) &&
        "writeOrder" in data &&
        typeof data.writeOrder === "number" &&
        Number.isSafeInteger(data.writeOrder) &&
        data.writeOrder >= 0 &&
        "value" in data &&
        (!isValue || isValue(data.value))
      ) {
        return {
          version,
          checkedAt: data.checkedAt,
          value: data.value as T,
          raw,
          writeOrder: data.writeOrder,
        };
      }
    } catch {
      return undefined;
    }
    return undefined;
  };

  const read = (key: string, raw: string | null, now: number) => {
    const cached = memory.get(key);
    if (cached?.fallbackFrom === raw) {
      const fallback = parse(cached.raw, now);
      if (fallback) {
        fallback.fallbackFrom = raw;
        return fallback;
      }
    }
    return parse(raw, now);
  };

  const scan = (target: string): Map<string, string> | undefined => {
    if (storageDisabled) {
      return undefined;
    }
    try {
      const stored = new Map<string, string>();
      const { length } = localStorage;
      for (let index = 0; index < length; index += 1) {
        const key = localStorage.key(index);
        if (key?.startsWith(prefix) && key !== target) {
          const raw = localStorage.getItem(key);
          if (raw !== null) {
            stored.set(key, raw);
          }
        }
      }
      const current = localStorage.getItem(target);
      if (current !== null) {
        stored.set(target, current);
      }
      return stored;
    } catch {
      return undefined;
    }
  };

  const prune = (
    entries: Map<string, Entry<T>>,
    incomingBytes: number,
    stored: Map<string, string> | undefined
  ): void => {
    let bytes = incomingBytes;
    const entrySizes = new Map<string, number>();
    const oldestFirst = [...entries].toSorted(
      (a, b) => a[1].writeOrder - b[1].writeOrder
    );
    for (const [key, entry] of oldestFirst) {
      const persisted = stored?.get(key);
      const size = sizeOf(
        key,
        Math.max(entry.raw.length, persisted?.length ?? 0)
      );
      entrySizes.set(key, size);
      bytes += size;
    }
    for (const [key, size] of entrySizes) {
      if (entries.size + 1 <= maxEntries && bytes <= maxBytes) {
        break;
      }
      entries.delete(key);
      bytes -= size;
    }
  };

  const persist = (
    key: string,
    entry: Entry<T>,
    stored: Map<string, string>,
    retained: Map<string, Entry<T>>
  ): boolean => {
    const baseline = stored.get(key) ?? null;
    try {
      if (localStorage.getItem(key) !== baseline) {
        return false;
      }
      for (const [candidate, raw] of stored) {
        if (
          candidate !== key &&
          !retained.has(candidate) &&
          localStorage.getItem(candidate) === raw
        ) {
          localStorage.removeItem(candidate);
          memory.delete(candidate);
        }
      }
    } catch {
      // A failed eviction would leave disk entries outside the memory bounds.
      storageDisabled = true;
      return true;
    }
    try {
      if (localStorage.getItem(key) !== baseline) {
        return false;
      }
      localStorage.setItem(key, entry.raw);
    } catch {
      entry.fallbackFrom = baseline;
    }
    return true;
  };

  return {
    get(key) {
      const storageKey = prefix + key;
      const now = Date.now();
      const cached = memory.get(storageKey);
      let snapshot: Entry<T> | undefined;
      try {
        snapshot = storageDisabled
          ? parse(cached?.raw ?? null, now)
          : read(storageKey, localStorage.getItem(storageKey), now);
        if (cached && snapshot?.raw !== cached.raw) {
          memory.delete(storageKey);
        }
      } catch {
        snapshot = parse(cached?.raw ?? null, now);
      }
      return (
        snapshot && {
          version,
          checkedAt: snapshot.checkedAt,
          value: snapshot.value,
        }
      );
    },

    delete(key) {
      const storageKey = prefix + key;
      memory.delete(storageKey);
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // Storage may be unavailable in this context.
      }
    },

    set(key, value, checkedAt) {
      const now = Date.now();
      if (
        !isRetained(checkedAt, now) ||
        !(maxEntries >= 1) ||
        !(maxBytes > 0)
      ) {
        return false;
      }
      const storageKey = prefix + key;
      const stored = scan(storageKey);
      const entries = new Map<string, Entry<T>>();
      let writeOrder = now;
      for (const candidate of new Set([
        ...(stored?.keys() ?? []),
        ...memory.keys(),
      ])) {
        const entry = stored
          ? read(candidate, stored.get(candidate) ?? null, now)
          : memory.get(candidate);
        if (entry && isRetained(entry.checkedAt, now)) {
          entries.set(candidate, entry);
          writeOrder = Math.max(writeOrder, entry.writeOrder);
        }
      }
      const previous = entries.get(storageKey);
      if (previous && previous.checkedAt > checkedAt) {
        return false;
      }
      let raw: string;
      try {
        raw = JSON.stringify({
          version,
          checkedAt,
          value,
          writeOrder: writeOrder + 1,
        });
      } catch {
        return false;
      }
      const entry = parse(raw, now);
      const bytes = sizeOf(storageKey, raw.length);
      if (!entry || bytes > maxBytes) {
        return false;
      }
      entries.delete(storageKey);
      prune(entries, bytes, stored);
      if (stored && !persist(storageKey, entry, stored, entries)) {
        memory.delete(storageKey);
        return false;
      }
      entries.set(storageKey, entry);
      memory = entries;
      return true;
    },
  };
};

export { createSnapshotCache };
export type { SnapshotEnvelope, SnapshotCacheOptions, SnapshotCache };
