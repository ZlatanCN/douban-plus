import { createSnapshotCache } from "@/shared/utils/snapshot-cache";

import type { EpisodeScope } from "./snapshot";

const DAY = 24 * 60 * 60 * 1000;
const RETENTION = 30 * DAY;
const FRESHNESS = 7 * DAY;

type TitleEntry = { number: number; title: string; checkedAt: number };

const isTitles = (value: unknown): value is TitleEntry[] =>
  Array.isArray(value) &&
  value.every((entry: unknown) => {
    if (!entry || typeof entry !== "object") {
      return false;
    }
    const { number, title, checkedAt } = entry as Partial<TitleEntry>;
    return (
      typeof number === "number" &&
      Number.isSafeInteger(number) &&
      number > 0 &&
      typeof checkedAt === "number" &&
      Number.isSafeInteger(checkedAt) &&
      checkedAt >= 0 &&
      typeof title === "string" &&
      title.length <= 512 &&
      title.trim().length > 0
    );
  });

const titles = createSnapshotCache<TitleEntry[]>({
  namespace: "subject-episode-titles",
  version: 1,
  retentionMs: RETENTION,
  maxEntries: 64,
  maxBytes: 256 * 1024,
  isValue: isTitles,
});

const readEpisodeTitles = (
  scope: EpisodeScope,
  now = Date.now()
): Map<number, TitleEntry> =>
  new Map(
    (titles.get(scope.key)?.value ?? [])
      .filter(
        ({ checkedAt }) => checkedAt <= now && now - checkedAt <= RETENTION
      )
      .map((entry) => [entry.number, entry])
  );

const titleNeedsRefresh = (
  entry: TitleEntry | undefined,
  now = Date.now()
): boolean => !entry || now - entry.checkedAt >= FRESHNESS;

const writeEpisodeTitles = async (
  scope: EpisodeScope,
  entries: readonly TitleEntry[]
): Promise<void> => {
  if (entries.length === 0) {
    return;
  }
  const write = () => {
    const latest = readEpisodeTitles(scope);
    for (const entry of entries) {
      if ((latest.get(entry.number)?.checkedAt ?? -1) <= entry.checkedAt) {
        latest.set(entry.number, entry);
      }
    }
    const values = [...latest.values()];
    const checkedAt = Math.max(...values.map((entry) => entry.checkedAt));
    titles.set(scope.key, values, checkedAt);
  };
  if (typeof navigator.locks?.request === "function") {
    await navigator.locks.request("douban-plus:subject-episode-titles", write);
  } else {
    write();
  }
};

export { readEpisodeTitles, titleNeedsRefresh, writeEpisodeTitles };
export type { TitleEntry };
