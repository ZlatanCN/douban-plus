import { useEffect, useRef, useState } from "preact/hooks";

import { fetchMovieHomeSuggestions } from "@/modules/movie-home/api/search-suggestions";
import type { MovieHomeSearchSuggestion } from "@/modules/movie-home/domain";

const QUERY_DEBOUNCE_MS = 220;
const MAX_SUGGESTIONS = 5;

type MovieHomeSuggestionRequest =
  | { status: "idle" }
  | { query: string; status: "loading" }
  | {
      query: string;
      status: "ready";
      suggestions: MovieHomeSearchSuggestion[];
    }
  | { query: string; status: "failed" };

const useMovieHomeSuggestionRequest = (
  normalizedQuery: string
): MovieHomeSuggestionRequest => {
  const [request, setRequest] = useState<MovieHomeSuggestionRequest>({
    status: "idle",
  });
  const revisionRef = useRef(0);

  useEffect(() => {
    const revision = revisionRef.current + 1;
    revisionRef.current = revision;
    if (!normalizedQuery) {
      setRequest({ status: "idle" });
      return;
    }

    const controller = new AbortController();
    setRequest({ query: normalizedQuery, status: "loading" });
    const requestSuggestions = async (): Promise<void> => {
      try {
        const suggestions = await fetchMovieHomeSuggestions(
          normalizedQuery,
          controller.signal
        );
        if (revision !== revisionRef.current || controller.signal.aborted) {
          return;
        }
        setRequest({
          query: normalizedQuery,
          status: "ready",
          suggestions: suggestions.slice(0, MAX_SUGGESTIONS),
        });
      } catch {
        if (revision === revisionRef.current && !controller.signal.aborted) {
          setRequest({ query: normalizedQuery, status: "failed" });
        }
      }
    };
    const timeout = window.setTimeout(() => {
      void requestSuggestions();
    }, QUERY_DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [normalizedQuery]);

  const requestMatchesQuery =
    request.status !== "idle" && request.query === normalizedQuery;
  return normalizedQuery && !requestMatchesQuery
    ? { query: normalizedQuery, status: "loading" }
    : request;
};

export { useMovieHomeSuggestionRequest };
