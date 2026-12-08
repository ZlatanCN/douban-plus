/** Generic localStorage-backed cache with TTL-based expiry. */

type Cache<T> = {
  get: (key: string) => T | undefined;
  set: (key: string, value: T) => void;
};

type CacheEntry<T> = {
  expiresAt: number;
  value: T;
};

const createCache = <T>(
  storageKey: string,
  ttlMs: number = 24 * 60 * 60 * 1000
): Cache<T> => {
  let cachedRaw: string | null | undefined;
  let cachedEntries: Map<string, CacheEntry<T>> | null = null;

  const load = (): Map<string, CacheEntry<T>> => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw === cachedRaw && cachedEntries) {
        return cachedEntries;
      }
      if (!raw) {
        cachedRaw = raw;
        cachedEntries = new Map();
        return cachedEntries;
      }
      const parsed: unknown = JSON.parse(raw);
      const map = Array.isArray(parsed)
        ? new Map<string, CacheEntry<T>>(parsed as [string, CacheEntry<T>][])
        : new Map<string, CacheEntry<T>>();
      cachedRaw = raw;
      cachedEntries = map;
      return map;
    } catch {
      cachedRaw = undefined;
      cachedEntries = null;
      return new Map();
    }
  };

  const persist = (entries: Map<string, CacheEntry<T>>): void => {
    const tryWrite = (map: Map<string, CacheEntry<T>>): boolean => {
      try {
        const serialized = JSON.stringify([...map.entries()]);
        localStorage.setItem(storageKey, serialized);
        cachedRaw = serialized;
        cachedEntries = map;
        return true;
      } catch {
        return false;
      }
    };
    if (tryWrite(entries)) {
      return;
    }
    if (entries.size > 1) {
      const trimmed = new Map(
        [...entries.entries()].slice(Math.ceil(entries.size / 2))
      );
      tryWrite(trimmed);
    }
  };

  const pruneExpired = (
    entries: Map<string, CacheEntry<T>>,
    now: number
  ): void => {
    for (const [k, entry] of entries) {
      if (
        !entry ||
        !Number.isFinite(entry.expiresAt) ||
        now > entry.expiresAt
      ) {
        entries.delete(k);
      }
    }
  };

  return {
    get(key: string): T | undefined {
      const entries = load();
      const entry = entries.get(key);
      if (!entry) {
        return undefined;
      }
      if (!Number.isFinite(entry.expiresAt) || Date.now() > entry.expiresAt) {
        entries.delete(key);
        persist(entries);
        return undefined;
      }
      return entry.value;
    },

    set(key: string, value: T): void {
      const now = Date.now();
      const entries = load();
      pruneExpired(entries, now);
      entries.set(key, { expiresAt: now + ttlMs, value });
      persist(entries);
    },
  };
};

export { createCache, type Cache };
