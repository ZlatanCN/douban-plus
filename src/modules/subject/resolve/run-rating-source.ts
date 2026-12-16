import { createRatingDiagnostic } from "@/modules/subject/api/external-ratings/outcome";

import type { SourceResult } from "./types";

const SOURCE_TIMEOUT_MS = 30_000;

type Publish<TRating> = (result: SourceResult<TRating>) => void;

const runRatingSource = async <TRating>(
  parentSignal: AbortSignal,
  load: (
    signal: AbortSignal,
    publishPartial: Publish<TRating>
  ) => Promise<SourceResult<TRating>>,
  publish: Publish<TRating>,
  signal: AbortSignal
): Promise<void> => {
  if (parentSignal.aborted) {
    return;
  }
  const { promise: stopped, resolve: stop } = Promise.withResolvers<null>();
  const onAbort = () => stop(null);
  signal.addEventListener("abort", onAbort, { once: true });
  let currentRating: TRating | null = null;
  const publishPartial: Publish<TRating> = (result) => {
    if (!signal.aborted) {
      currentRating = result.rating;
      publish(result);
    }
  };
  let result: SourceResult<TRating> | null = null;
  try {
    result = await Promise.race([load(signal, publishPartial), stopped]);
  } catch {
    // An unexpected provider rejection still needs to settle its card.
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
  if (!parentSignal.aborted) {
    publish(
      result ?? {
        diagnostic: createRatingDiagnostic("request-error", "request", null, {
          errorCode: signal.aborted
            ? "rating-source-timeout"
            : "rating-source-rejected",
        }),
        rating: currentRating,
        status: "resolved",
      }
    );
  }
};

export { runRatingSource, SOURCE_TIMEOUT_MS };
