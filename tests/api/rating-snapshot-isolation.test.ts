import { describe, expect, it } from "vitest";

import * as letterboxdSnapshots from "@/modules/subject/api/external-ratings/letterboxd/snapshot";
import {
  readSnapshot,
  readUniqueSnapshot,
  removeSnapshot,
  writeSnapshot,
} from "@/modules/subject/api/external-ratings/rotten-tomatoes/snapshot";
import { buildContext } from "@/modules/subject/resolve/context";

import {
  makeData,
  makeRtSnapshot,
} from "../runtime/subject-runtime-test-utils";

describe("rating snapshot isolation", () => {
  it("rejects direct and fallback reads after IMDb identity is removed", () => {
    const snapshot = makeRtSnapshot();
    const context = buildContext(makeData());
    writeSnapshot({ ...context, imdbId: "tt0111161" }, snapshot);

    try {
      expect(readSnapshot(context, snapshot.object)).toBeNull();
      expect(readUniqueSnapshot(context)).toBeNull();
    } finally {
      removeSnapshot(snapshot.object);
    }
  });

  it("requires the same IMDb identity for Letterboxd snapshots", () => {
    const context = buildContext(makeData());
    const boundContext = { ...context, imdbId: "tt0111161" };
    const object = {
      kind: "movie" as const,
      letterboxdId: "the-shawshank-redemption",
      subjectId: context.subjectId,
    };
    letterboxdSnapshots.writeSnapshot(boundContext, {
      count: 100,
      fetchedAt: Date.now(),
      object,
      score: 4.5,
      sourceUrl: "https://letterboxd.com/film/the-shawshank-redemption/",
      stale: false,
    });

    try {
      expect(letterboxdSnapshots.readUniqueSnapshot(boundContext)?.score).toBe(
        4.5
      );
      expect(letterboxdSnapshots.readUniqueSnapshot(context)).toBeNull();
      expect(letterboxdSnapshots.readSnapshot(context, object)).toBeNull();
    } finally {
      letterboxdSnapshots.removeSnapshot(object);
    }
  });

  it("rejects fallback reads for a snapshot stored under the wrong object key", () => {
    const snapshot = makeRtSnapshot();
    const context = buildContext(makeData());
    const storageKey = "dp:rotten-snapshots:v2";
    const wrongKey = JSON.stringify([
      context.subjectId,
      context.kind,
      "m/different_movie",
    ]);
    localStorage.setItem(storageKey, JSON.stringify({ [wrongKey]: snapshot }));

    try {
      expect(readUniqueSnapshot(context)).toBeNull();
    } finally {
      localStorage.removeItem(storageKey);
    }
  });

  it("isolates persisted snapshots from write inputs and read results", () => {
    const snapshot = makeRtSnapshot();
    const object = { ...snapshot.object };
    const original = makeRtSnapshot(
      { contextImdbId: "tt0111161" },
      snapshot.fetchedAt
    );
    const context = {
      identityEvidence: {
        creators: [],
        directors: [],
        originalTitle: "",
        releaseYear: "",
      },
      imdbId: "tt0111161",
      kind: object.kind,
      season: null,
      seasonConflict: false,
      subjectId: object.subjectId,
      subjectTitle: "",
      unsupportedEpisode: false,
    };
    writeSnapshot(context, snapshot);

    try {
      snapshot.object.subjectId = "other";
      const unique = readUniqueSnapshot(context);
      expect(unique).toMatchObject(original);
      if (unique) {
        unique.object.subjectId = "other";
      }
      const direct = readSnapshot(context, object);
      expect(direct).toMatchObject(original);
      if (direct) {
        direct.object.subjectId = "other";
      }
      expect(readSnapshot(context, object)).toMatchObject(original);
    } finally {
      removeSnapshot(object);
    }
  });
});
