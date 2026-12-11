const FRESH_AGE = 7 * 24 * 60 * 60 * 1000;
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
const MAX_ENTRIES = 200;

type SnapshotRating<TObject> = {
  fetchedAt: number;
  object: TObject;
  sourceUrl: string;
  stale?: boolean;
};

type SnapshotStoreConfig<
  TObject,
  TRating extends SnapshotRating<TObject>,
  TContext,
> = {
  identityKey: (object: TObject) => string;
  isRating: (value: unknown) => value is TRating;
  matchesContext: (rating: TRating, context: TContext) => boolean;
  storageKey: string;
};

const createRatingSnapshotStore = <
  TObject,
  TRating extends SnapshotRating<TObject>,
  TContext,
>({
  identityKey,
  isRating,
  matchesContext,
  storageKey,
}: SnapshotStoreConfig<TObject, TRating, TContext>) => {
  type Store = Record<string, TRating>;

  let cachedRaw: string | null | undefined;
  let cachedStore: Store | null = null;

  const readStore = (): Store => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw === cachedRaw && cachedStore) {
        return cachedStore;
      }
      const parsed: unknown = JSON.parse(raw ?? "{}");
      const store =
        parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? (parsed as Store)
          : {};
      cachedRaw = raw;
      cachedStore = store;
      return store;
    } catch {
      cachedRaw = undefined;
      cachedStore = null;
      return {};
    }
  };

  const writeStore = (store: Store): void => {
    try {
      const serialized = JSON.stringify(store);
      localStorage.setItem(storageKey, serialized);
      cachedRaw = undefined;
      cachedStore = null;
    } catch {
      // Storage is an optional performance feature; fetched ratings still render.
    }
  };

  const withoutKey = (store: Store, key: string): Store =>
    Object.fromEntries(
      Object.entries(store).filter(([entryKey]) => entryKey !== key)
    );

  const usableSnapshot = (rating: TRating, now: number): TRating | null => {
    const age = now - rating.fetchedAt;
    if (age < 0 || age > MAX_AGE) {
      return null;
    }
    return structuredClone({ ...rating, stale: age >= FRESH_AGE });
  };

  return {
    readSnapshot(object: TObject, now: number = Date.now()): TRating | null {
      const store = readStore();
      const key = identityKey(object);
      const value = store[key];
      if (!isRating(value) || identityKey(value.object) !== key) {
        return null;
      }
      const snapshot = usableSnapshot(value, now);
      if (!snapshot) {
        writeStore(withoutKey(store, key));
      }
      return snapshot;
    },

    readUniqueSnapshot(
      context: TContext,
      now: number = Date.now()
    ): TRating | null {
      const store = readStore();
      const matches = Object.entries(store)
        .filter(
          ([key, rating]) =>
            isRating(rating) && identityKey(rating.object) === key
        )
        .map(([, rating]) => rating)
        .filter((rating) => matchesContext(rating, context))
        .map((rating) => usableSnapshot(rating, now))
        .filter((rating): rating is TRating => rating !== null);
      return matches.length === 1 ? (matches[0] ?? null) : null;
    },

    removeSnapshot(object: TObject): void {
      const store = readStore();
      writeStore(withoutKey(store, identityKey(object)));
    },

    removeSnapshotsForContext(context: TContext): void {
      const store = readStore();
      const retained = Object.fromEntries(
        Object.entries(store).filter(
          ([, rating]) => !isRating(rating) || !matchesContext(rating, context)
        )
      );
      writeStore(retained);
    },

    writeSnapshot(rating: TRating): void {
      const store = {
        ...readStore(),
        [identityKey(rating.object)]: { ...rating, stale: false },
      };
      const entries = Object.entries(store).toSorted(
        ([, left], [, right]) => right.fetchedAt - left.fetchedAt
      );
      writeStore(Object.fromEntries(entries.slice(0, MAX_ENTRIES)));
    },
  };
};

export { createRatingSnapshotStore };
