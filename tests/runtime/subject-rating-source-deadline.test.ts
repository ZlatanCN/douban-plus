import { describe, expect, it, vi } from "vitest";

import { createRatingDiagnostic } from "@/modules/subject/api/external-ratings/outcome";
import { runRatingSource } from "@/modules/subject/resolve/run-rating-source";
import type { SourceResult } from "@/modules/subject/resolve/types";

const cached = {
  diagnostic: createRatingDiagnostic("rating", "cache", null),
  rating: 74,
  status: "pending" as const,
};

describe("external rating source deadlines", () => {
  it("settles with the last verified rating after the deadline and ignores late results", async () => {
    const parent = new AbortController();
    const deadline = new AbortController();
    const publish = vi.fn<(result: SourceResult<number>) => void>();
    const stalled = Promise.withResolvers<typeof cached>();
    const running = runRatingSource<number>(
      parent.signal,
      (_signal, partial) => {
        partial(cached);
        return stalled.promise;
      },
      publish,
      deadline.signal
    );
    deadline.abort();
    await running;
    stalled.resolve({ ...cached, rating: 80 });
    expect(publish).toHaveBeenCalledTimes(2);
    expect(publish).toHaveBeenLastCalledWith(
      expect.objectContaining({
        diagnostic: expect.objectContaining({
          errorCode: "rating-source-timeout",
          reason: "request-error",
        }),
        rating: 74,
        status: "resolved",
      })
    );
  });

  it("suppresses outcomes after page cancellation", async () => {
    const parent = new AbortController();
    const publish = vi.fn<(result: SourceResult<number>) => void>();
    const stalled = Promise.withResolvers<typeof cached>();
    const running = runRatingSource(
      parent.signal,
      () => stalled.promise,
      publish,
      parent.signal
    );
    parent.abort();
    await running;
    stalled.resolve(cached);
    expect(publish).not.toHaveBeenCalled();
  });
});
