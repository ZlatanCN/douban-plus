import type { RefObject } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";

type FeedState<Feed> = {
  href: string;
  phase: "loading" | "error" | "ready";
  feed?: Feed;
};

const setActiveRequest = (
  request: RefObject<AbortController | null>,
  controller: AbortController | null
): void => {
  if (controller) {
    request.current = controller;
  } else {
    request.current?.abort();
    request.current = null;
  }
};

const usePagedFeed = <Feed extends { next: string | null }>(
  href: string,
  authRevision: number,
  readFeed: (
    href: string,
    signal: AbortSignal,
    previous?: Feed
  ) => Promise<Feed>
) => {
  const [state, setState] = useState<FeedState<Feed>>();
  const [revision, setRevision] = useState(0);
  const request = useRef<AbortController | null>(null);
  const start = useCallback(
    async (url: string, feed?: Feed): Promise<void> => {
      const controller = new AbortController();
      setActiveRequest(request, controller);
      setState({ href, phase: "loading", ...(feed ? { feed } : {}) });
      let result: Feed | undefined;
      try {
        result = await readFeed(url, controller.signal, feed);
      } catch {
        // Retain the loaded rows so a failed next page can be retried in place.
      }
      if (controller.signal.aborted) {
        return;
      }
      setActiveRequest(request, null);
      if (result) {
        setState({ feed: result, href, phase: "ready" });
      } else {
        setState({ href, phase: "error", ...(feed ? { feed } : {}) });
      }
    },
    [href, readFeed]
  );
  useEffect(() => {
    void start(href);
    return () => {
      setActiveRequest(request, null);
    };
  }, [href, authRevision, revision, start]);

  const current = state?.href === href ? state : undefined;
  const feed = current?.feed;
  const more = useCallback(() => {
    if (!request.current && feed?.next) {
      void start(feed.next, feed);
    }
  }, [feed, start]);
  const reload = () => setRevision((value) => value + 1);
  const phase = current?.phase ?? "loading";
  const nextPhase = phase === "ready" ? "more" : phase;
  return {
    feed,
    status: feed ? "ready" : phase,
    tail: feed?.next ? nextPhase : "done",
    retry: feed ? more : reload,
    reload,
    more,
  } as const;
};

export { usePagedFeed };
