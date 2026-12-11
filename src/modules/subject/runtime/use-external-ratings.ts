import { useEffect, useRef, useState } from "preact/hooks";

import type { EpisodeScope } from "@/modules/subject/episodes/snapshot";
import type { OnEpisodesUpdate } from "@/modules/subject/episodes/types";
import { emptyRatingResults } from "@/modules/subject/resolve/types";
import type {
  RatingResultMap,
  ResolutionContext,
} from "@/modules/subject/resolve/types";

import { resolveAll } from "../resolve/orchestrate";
import type { OnRatingUpdate } from "../resolve/orchestrate";

type ExternalRatingsState = {
  context: ResolutionContext;
  ratings: RatingResultMap;
};

const useExternalRatings = (
  context: ResolutionContext,
  onRatingUpdate?: OnRatingUpdate,
  episodeScope?: EpisodeScope,
  onEpisodesUpdate?: OnEpisodesUpdate
): RatingResultMap => {
  const [state, setState] = useState<ExternalRatingsState>(() => ({
    context,
    ratings: emptyRatingResults(),
  }));
  const onRatingUpdateRef = useRef(onRatingUpdate);

  useEffect(() => {
    onRatingUpdateRef.current = onRatingUpdate;
  }, [onRatingUpdate]);

  useEffect(() => {
    const controller = new AbortController();
    setState((current) =>
      current.context === context
        ? current
        : { context, ratings: emptyRatingResults() }
    );

    void resolveAll(
      context,
      controller.signal,
      (update) => {
        setState((current) => {
          if (current.context !== context) {
            return current;
          }
          switch (update.source) {
            case "imdb": {
              return {
                ...current,
                ratings: { ...current.ratings, imdb: update.result },
              };
            }
            case "letterboxd": {
              return {
                ...current,
                ratings: { ...current.ratings, letterboxd: update.result },
              };
            }
            case "mc": {
              return {
                ...current,
                ratings: { ...current.ratings, mc: update.result },
              };
            }
            case "rt": {
              return {
                ...current,
                ratings: { ...current.ratings, rt: update.result },
              };
            }
            case "serializd": {
              return {
                ...current,
                ratings: { ...current.ratings, serializd: update.result },
              };
            }
            default: {
              return current;
            }
          }
        });
        onRatingUpdateRef.current?.(update);
      },
      episodeScope && onEpisodesUpdate
        ? { scope: episodeScope, publish: onEpisodesUpdate }
        : undefined
    );

    return () => controller.abort();
  }, [context, episodeScope, onEpisodesUpdate]);

  return state.context === context ? state.ratings : emptyRatingResults();
};

export { useExternalRatings };
