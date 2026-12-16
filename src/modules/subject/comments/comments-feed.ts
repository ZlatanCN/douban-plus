import { fetchSubjectCommentsPage } from "@/domains/subject-comments";
import type {
  CommentSortKey,
  ScoreFilterKey,
  SubjectComment,
} from "@/domains/subject-comments";
import { usePagedFeed } from "@/shared/runtime/paged-feed";

type CommentsFeed = {
  comments: SubjectComment[];
  next: string | null;
  total: number | undefined;
  visited: string[];
  writeActionAvailable: boolean;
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
  url.searchParams.delete("start");
  url.searchParams.set("sort", nativeSort[sort]);
  if (sort === "hot" && score !== "all") {
    url.searchParams.set("percent_type", score);
  } else {
    url.searchParams.delete("percent_type");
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
    writeActionAvailable:
      previous?.writeActionAvailable ?? data.writeActionAvailable,
  };
};

const useCommentsFeed = (href: string, authRevision: number) =>
  usePagedFeed(href, authRevision, readFeed);

export { feedHref, useCommentsFeed };
