import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";

import type {
  CommentSortKey,
  ScoreFilterKey,
  SubjectComment,
} from "@/domains/subject-comments";
import { searchComments } from "@/domains/subject-comments/browse";
import type { Comment } from "@/modules/subject/domain";
import {
  ratingDistribution,
  ratingScoreCounts,
} from "@/shared/utils/rating-bands";

import { useDrawerIntro } from "../navigation/use-drawer-intro";
import { CommentsDrawer } from "./comments-drawer";
import { feedHref, useCommentsFeed } from "./comments-feed";

const toSubjectVote = (comment: SubjectComment): Comment => ({
  avatar: comment.author.avatar ?? "",
  cid: comment.id,
  content: comment.content,
  link: comment.author.href ?? "",
  name: comment.author.name,
  ratingWord: "",
  stars: comment.rating ?? 0,
  time: comment.time?.label ?? "",
  voted: comment.votes.voted,
  votes: comment.votes.count,
});

type SubjectCommentsDrawerProps = {
  authRevision: number;
  doc: Document;
  href: string;
  intro: boolean;
  loggedIn: boolean;
  onClose: () => void;
  onWrite: (trigger: HTMLButtonElement) => void;
  onLoginRequired: (action: string, resume: () => void) => void;
  overlayContent: ComponentChildren;
  renderVote: (comment: Comment, disabled: boolean) => ComponentChildren;
  suspended: boolean;
};

const drawerLoadState = (
  feed: ReturnType<typeof useCommentsFeed>["feed"],
  phase: ReturnType<typeof useCommentsFeed>["phase"],
  introPending: boolean
) => {
  const status = feed && !introPending ? "ready" : phase;
  let tail: "done" | "more" | "loading" | "error" = "done";
  if (feed?.next) {
    tail = phase === "ready" ? "more" : phase;
  }
  return {
    status: introPending && status === "ready" ? "loading" : status,
    tail,
  } as const;
};

const SubjectCommentsDrawer = ({
  authRevision,
  doc,
  href,
  intro,
  loggedIn,
  onClose,
  onLoginRequired,
  onWrite,
  overlayContent,
  renderVote,
  suspended,
}: SubjectCommentsDrawerProps) => {
  const [score, setScore] = useState<ScoreFilterKey>("all");
  const [sort, setSort] = useState<CommentSortKey>("hot");
  const [query, setQuery] = useState("");
  const introPending = useDrawerIntro(doc, intro);
  const { feed, more, phase, reload } = useCommentsFeed(
    feedHref(href, sort, score),
    authRevision
  );
  const [header, setHeader] = useState<{
    counts: ReturnType<typeof ratingScoreCounts> | undefined;
    hotRatings: ReadonlyMap<string, Pick<SubjectComment, "rating">>;
    total: number | undefined;
    writeActionAvailable: boolean;
  }>({
    counts: undefined,
    hotRatings: new Map(),
    total: undefined,
    writeActionAvailable: false,
  });
  useEffect(() => {
    if (!feed) {
      return;
    }
    setHeader((previous) => {
      const hotRatings = new Map(previous.hotRatings);
      if (sort === "hot") {
        for (const { id, rating } of feed.comments) {
          hotRatings.set(id, { rating });
        }
      }
      return {
        counts: ratingScoreCounts(
          sort === "hot" ? [...hotRatings.values()] : feed.comments
        ),
        hotRatings,
        total:
          sort === "follows" ? previous.total : (feed.total ?? previous.total),
        writeActionAvailable: feed.writeActionAvailable,
      };
    });
  }, [feed, sort]);

  const comments = searchComments(feed?.comments ?? [], query, score).toSorted(
    (a, b) =>
      sort === "hot"
        ? b.votes.count - a.votes.count
        : (b.time?.label ?? "").localeCompare(a.time?.label ?? "")
  );
  const { status, tail } = drawerLoadState(feed, phase, introPending);
  // Native latest and friends pages are filtered by rating locally.
  const seekingRating =
    sort !== "hot" &&
    score !== "all" &&
    !query.trim() &&
    comments.length === 0 &&
    tail === "more";
  useEffect(() => {
    if (seekingRating && status === "ready" && !suspended) {
      more();
    }
  }, [more, seekingRating, status, suspended]);

  return (
    <CommentsDrawer
      comments={comments}
      counts={header.counts ?? {}}
      distribution={ratingDistribution(comments, score)}
      doc={doc}
      noFriends={sort === "follows" && feed?.comments.length === 0}
      onClose={onClose}
      onMore={more}
      onQueryChange={setQuery}
      onReset={() => {
        if (sort === "follows" && !feed?.comments.length) {
          setSort("hot");
        }
        setScore("all");
        setQuery("");
      }}
      onRetry={feed ? more : reload}
      onScoreChange={setScore}
      onSortChange={(next) => {
        if (next === "follows" && !loggedIn) {
          onLoginRequired("查看好友短评", () => setSort(next));
          return;
        }
        setSort(next);
      }}
      {...((feed?.writeActionAvailable ?? header.writeActionAvailable)
        ? { onWrite }
        : {})}
      overlayContent={overlayContent}
      query={query}
      renderVote={(comment) =>
        renderVote(
          toSubjectVote(comment),
          !comment.votes.canVote && !comment.votes.requiresLogin
        )
      }
      score={score}
      showSkeleton={intro && (introPending || (!feed && !header.counts))}
      sort={sort}
      status={status}
      surfaceInert={suspended}
      tail={seekingRating ? "loading" : tail}
      total={header.total}
      totalShown={comments.length}
    />
  );
};

export { SubjectCommentsDrawer };
