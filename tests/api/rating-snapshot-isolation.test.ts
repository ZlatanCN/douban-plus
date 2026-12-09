import { describe, expect, it } from "vitest";

import {
  readSnapshot,
  readUniqueSnapshot,
  removeSnapshot,
  writeSnapshot,
} from "@/modules/subject/api/external-ratings/rotten-tomatoes/snapshot";

import { makeRtSnapshot } from "../runtime/subject-runtime-test-utils";

describe("rating snapshot isolation", () => {
  it("isolates persisted snapshots from write inputs and read results", () => {
    const snapshot = makeRtSnapshot();
    const object = { ...snapshot.object };
    const original = makeRtSnapshot({}, snapshot.fetchedAt);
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
