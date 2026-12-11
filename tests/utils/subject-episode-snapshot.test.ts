import { afterEach, describe, expect, it, vi } from "vitest";

import {
  discardConflictingSnapshot,
  displayEpisodes,
  episodeScope,
  episodeSnapshotNeedsRefresh,
  readEpisodeSnapshot,
  writeEpisodeSnapshot,
} from "@/modules/subject/episodes/snapshot";
import type { EpisodeBatch } from "@/modules/subject/episodes/snapshot";
import { buildContext } from "@/modules/subject/resolve/context";

import { makeData } from "../runtime/subject-runtime-test-utils";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 1, 1);
const { signal } = new AbortController();
const scope = episodeScope(
  buildContext(makeData({ isTV: true, subjectId: "123" })),
  [1]
);
const serialEpisode = (number: number, score: number | null, id = number) => ({
  episodeId: id,
  episodeNumber: number,
  rating: score === null ? null : { score },
  sourceUrl: `https://www.serializd.com/show/Example-10/season/11/1/episode/${number}`,
  stillUrl: null,
  title: null,
});
const batch = (
  episodes: EpisodeBatch["episodes"],
  airing?: EpisodeBatch["airing"]
): EpisodeBatch => ({
  identity: { seriesId: "10", season: 1, seasonId: "11" },
  episodes,
  ...(airing ? { airing } : {}),
});

describe("verified season episode snapshots", () => {
  afterEach(() => {
    localStorage.clear();
    vi.useRealTimers();
  });

  it.each([
    ["ongoing", DAY / 4],
    [undefined, DAY],
    ["complete", 7 * DAY],
  ] as const)(
    "uses the %s freshness window and refreshes when a new native episode appears",
    async (airing, ttl) => {
      vi.setSystemTime(NOW);
      await writeEpisodeSnapshot(
        scope,
        "serializd",
        batch([serialEpisode(1, null)], airing),
        NOW,
        signal
      );
      const snapshot = readEpisodeSnapshot(scope, "serializd");
      expect(snapshot).toBeDefined();
      if (!snapshot) {
        return;
      }
      expect(
        episodeSnapshotNeedsRefresh(scope, snapshot, undefined, NOW + ttl - 1)
      ).toBeFalsy();
      expect(
        episodeSnapshotNeedsRefresh(scope, snapshot, undefined, NOW + ttl)
      ).toBeTruthy();
      expect(
        episodeSnapshotNeedsRefresh(
          { ...scope, nativeNumbers: [1, 2] },
          snapshot,
          undefined,
          NOW
        )
      ).toBeTruthy();
    }
  );

  it("retains partial fields and roster rows only for the same identities and expires each independently", async () => {
    vi.setSystemTime(NOW);
    await writeEpisodeSnapshot(
      scope,
      "serializd",
      batch([serialEpisode(1, 4), serialEpisode(2, 3)]),
      NOW,
      signal
    );
    vi.setSystemTime(NOW + DAY);
    const partial = await writeEpisodeSnapshot(
      scope,
      "serializd",
      batch([serialEpisode(1, null)]),
      NOW + DAY,
      signal
    );
    expect(
      partial &&
        displayEpisodes(partial, "serializd").map(
          ({ serializd }) => serializd?.score
        )
    ).toStrictEqual([4, 3]);
    vi.setSystemTime(NOW + 2 * DAY);
    const replaced = await writeEpisodeSnapshot(
      scope,
      "serializd",
      batch([serialEpisode(1, null, 9)]),
      NOW + 2 * DAY,
      signal
    );
    expect(
      replaced &&
        displayEpisodes(replaced, "serializd").map(
          ({ serializd }) => serializd?.score
        )
    ).toStrictEqual([undefined, 3]);
    vi.setSystemTime(NOW + 30 * DAY + 1);
    const retained = readEpisodeSnapshot(scope, "serializd");
    expect(
      retained &&
        displayEpisodes(retained.value, "serializd").map(({ number }) => number)
    ).toStrictEqual([1]);
  });

  it("invalidates conflicting identity evidence without deleting a newer snapshot", async () => {
    vi.setSystemTime(NOW);
    const current = batch([serialEpisode(1, 4)]);
    await writeEpisodeSnapshot(scope, "serializd", current, NOW, signal);
    const differentSeason = { ...current.identity, seasonId: "13" };
    await expect(
      discardConflictingSnapshot(
        scope,
        "serializd",
        differentSeason,
        NOW - 1,
        signal
      )
    ).resolves.toBeFalsy();
    await expect(
      discardConflictingSnapshot(
        scope,
        "serializd",
        current.identity,
        NOW,
        signal
      )
    ).resolves.toBeFalsy();
    await expect(
      discardConflictingSnapshot(
        scope,
        "serializd",
        differentSeason,
        NOW,
        signal
      )
    ).resolves.toBeTruthy();
    expect(readEpisodeSnapshot(scope, "serializd")).toBeUndefined();
  });

  it("rejects late, aborted and mismatched writes without replacing verified scores", async () => {
    vi.setSystemTime(NOW);
    await writeEpisodeSnapshot(
      scope,
      "serializd",
      batch([serialEpisode(1, 4)]),
      NOW,
      signal
    );
    await writeEpisodeSnapshot(
      scope,
      "serializd",
      batch([serialEpisode(1, 3)]),
      NOW - 1,
      signal
    );
    await writeEpisodeSnapshot(
      scope,
      "serializd",
      batch([serialEpisode(1, 3)]),
      NOW,
      AbortSignal.abort()
    );
    await writeEpisodeSnapshot(
      scope,
      "serializd",
      batch([
        {
          ...serialEpisode(1, 3),
          sourceUrl:
            "https://www.serializd.com/show/Example-10/season/12/1/episode/1",
        },
      ]),
      NOW,
      signal
    );
    const snapshot = readEpisodeSnapshot(scope, "serializd");
    expect(
      snapshot &&
        displayEpisodes(snapshot.value, "serializd")[0]?.serializd?.score
    ).toBe(4);
  });
});
