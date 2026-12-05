import type { RefObject } from "preact";
import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import { fetchSubjectCommentsPage } from "@/domains/subject-comments";
import type {
  CommentSortKey,
  ScoreFilterKey,
  SubjectComment,
} from "@/domains/subject-comments";

type CommentsFeed = {
  comments: SubjectComment[];
  next: string | null;
  total: number | undefined;
  visited: string[];
};

type FeedState = {
  href: string;
  phase: "loading" | "error" | "ready";
  feed?: CommentsFeed;
};

const feedHref = (
  href: string,
  sort: CommentSortKey,
  score: ScoreFilterKey
): string => {
  const url = new URL(href);
  const nativeSort = {
    follows: "follows",
    hot: "new_score",
    new: "time",
  } as const;
  url.searchParams.set("sort", nativeSort[sort]);
  if (sort === "hot" && score !== "all") {
    url.searchParams.set("percent_type", score);
  }
  return url.href;
};

const readFeed = async (
  href: string,
  signal: AbortSignal,
  previous?: CommentsFeed
): Promise<CommentsFeed> => {
  const { data } = await fetchSubjectCommentsPage(
    href,
    AbortSignal.any([signal, AbortSignal.timeout(10_000)])
  );
  const comments = new Map(
    previous?.comments.map((comment) => [comment.id, comment])
  );
  for (const comment of data.comments) {
    comments.set(comment.id, comment);
  }
  const visited = [...(previous?.visited ?? []), href];
  const next = data.pagination.find((link) => link.relation === "next")?.href;
  return {
    comments: [...comments.values()],
    next: next && !visited.includes(next) ? next : null,
    total:
      data.statuses.find((status) => status.active)?.count ?? previous?.total,
    visited,
  };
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

const useCommentsFeed = (href: string, authRevision: number) => {
  const [state, setState] = useState<FeedState>();
  const [retry, setRetry] = useState(0);
  const request = useRef<AbortController | null>(null);
  const start = useCallback(
    async (url: string, feed?: CommentsFeed): Promise<void> => {
      const controller = new AbortController();
      setActiveRequest(request, controller);
      setState({ href, phase: "loading", ...(feed ? { feed } : {}) });
      let result: CommentsFeed | undefined;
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
    [href]
  );
  useEffect(() => {
    void start(href);
    return () => {
      setActiveRequest(request, null);
    };
  }, [href, authRevision, retry, start]);

  const current = state?.href === href ? state : undefined;
  const feed = current?.feed;
  const more = useCallback(() => {
    if (!request.current && feed?.next) {
      void start(feed.next, feed);
    }
  }, [feed, start]);
  return {
    feed,
    phase: current?.phase ?? "loading",
    reload: () => setRetry((attempt) => attempt + 1),
    more,
  };
};

export { feedHref, useCommentsFeed };
