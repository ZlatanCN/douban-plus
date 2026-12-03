import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import {
  canAddReviewComment,
  fetchReviewCommentPage,
  fetchReviewCommentReplies,
  submitReviewComment,
} from "./review-comments-api";
import type {
  ReviewComment,
  ReviewCommentPage,
  ReviewCommentReplyTarget,
} from "./review-comments-api";

type ReviewCommentsState = {
  canComment: boolean | null;
  comments: ReviewComment[];
  error: string;
  isLoadingMore: boolean;
  loadMoreError: string;
  nextStart: number;
  pendingComments: ReviewComment[];
  status: "error" | "loaded" | "loading";
  total: number;
};

type ReviewCommentsController = ReviewCommentsState & {
  hasMore: boolean;
  loadMore: () => Promise<void>;
  loadReplies: (commentId: string) => Promise<void>;
  retry: () => void;
  submit: (
    text: string,
    syncToStatus: boolean,
    image: File | null,
    replyTo: ReviewCommentReplyTarget | null
  ) => Promise<void>;
};

const emptyState = (): ReviewCommentsState => ({
  canComment: null,
  comments: [],
  error: "",
  isLoadingMore: false,
  loadMoreError: "",
  nextStart: 0,
  pendingComments: [],
  status: "loading",
  total: 0,
});

const uniqueComments = (
  existing: ReviewComment[],
  added: ReviewComment[]
): ReviewComment[] => {
  const knownIds = new Set(existing.map((comment) => comment.id));
  const uniqueAdded = added.filter((comment) => {
    if (knownIds.has(comment.id)) {
      return false;
    }
    knownIds.add(comment.id);
    return true;
  });
  return [...existing, ...uniqueAdded];
};

const updateComment = (
  comments: ReviewComment[],
  id: string,
  update: (comment: ReviewComment) => ReviewComment
): ReviewComment[] =>
  comments.map((comment) => (comment.id === id ? update(comment) : comment));

const updateCommentLists = (
  comments: ReviewComment[],
  pendingComments: ReviewComment[],
  id: string,
  update: (comment: ReviewComment) => ReviewComment
): Pick<ReviewCommentsState, "comments" | "pendingComments"> => ({
  comments: updateComment(comments, id, update),
  pendingComments: updateComment(pendingComments, id, update),
});

const appendPendingComment = (
  loaded: ReviewComment[],
  pending: ReviewComment[],
  comment: ReviewComment | null
): ReviewComment[] => {
  if (!comment || loaded.some((item) => item.id === comment.id)) {
    return pending;
  }
  return uniqueComments(pending, [comment]);
};

const mergeReplyPage = (
  comment: ReviewComment,
  page: ReviewCommentPage
): ReviewComment => {
  const pageIds = new Set(page.comments.map((reply) => reply.id));
  const pendingReplies = comment.pendingReplies.filter(
    (reply) => !pageIds.has(reply.id)
  );
  const replies = uniqueComments(comment.replies, page.comments);
  const nextReplyStart = Math.max(comment.nextReplyStart, page.nextStart);
  return {
    ...comment,
    nextReplyStart,
    pendingReplies,
    replies,
    repliesError: "",
    repliesLoading: false,
    totalReplies:
      nextReplyStart > comment.nextReplyStart
        ? page.total
        : replies.length + pendingReplies.length,
  };
};

const mergeSubmittedReply = (
  comment: ReviewComment,
  page: ReviewCommentPage,
  start: number,
  submitted: ReviewComment | null
): ReviewComment => {
  const thread =
    !comment.repliesLoading &&
    comment.nextReplyStart === start &&
    page.nextStart > start
      ? mergeReplyPage(comment, {
          ...page,
          comments: page.comments.map((reply) =>
            !reply.reference && reply.id === submitted?.id
              ? { ...reply, reference: submitted.reference }
              : reply
          ),
        })
      : comment;
  return {
    ...thread,
    pendingReplies: appendPendingComment(
      thread.replies,
      thread.pendingReplies,
      submitted
    ),
    totalReplies: Math.max(thread.totalReplies, page.total),
  };
};

const threadReplyCount = (
  comments: ReviewComment[],
  pendingComments: ReviewComment[],
  rootCommentId: string
): number =>
  [...comments, ...pendingComments].find(
    (comment) => comment.id === rootCommentId
  )?.totalReplies ?? 0;

const useReviewComments = (
  rid: string,
  isAuthenticated: boolean,
  reviewUrl?: string
): ReviewCommentsController => {
  const [state, setState] = useState<ReviewCommentsState>(emptyState);
  const [retryKey, setRetryKey] = useState(0);
  const requestGeneration = useRef(0);
  const isLoadingMoreRef = useRef(false);
  const isSubmittingRef = useRef(false);

  useEffect(() => {
    const generation = requestGeneration.current + 1;
    // eslint-disable-next-line react/immutability -- Invalidate requests from the previous effect.
    requestGeneration.current = generation;
    isLoadingMoreRef.current = false;
    let active = true;
    setState(emptyState());
    void Promise.allSettled([
      fetchReviewCommentPage(rid, 0, reviewUrl),
      canAddReviewComment(rid, reviewUrl),
    ]).then((results) => {
      if (!active) {
        return results;
      }
      const [commentsResult, permissionResult] = results;
      const canComment =
        permissionResult.status === "fulfilled" ? permissionResult.value : null;
      if (commentsResult.status === "rejected") {
        setState({
          ...emptyState(),
          canComment,
          error: "评论暂时加载失败，请重试",
          status: "error",
        });
        return results;
      }
      setState({
        canComment,
        comments: commentsResult.value.comments,
        error: "",
        isLoadingMore: false,
        loadMoreError: "",
        nextStart: commentsResult.value.nextStart,
        pendingComments: [],
        status: "loaded",
        total: commentsResult.value.total,
      });
      return results;
    });

    return () => {
      active = false;
    };
  }, [isAuthenticated, retryKey, reviewUrl, rid]);

  const retry = useCallback((): void => {
    setRetryKey((value) => value + 1);
  }, []);

  const loadMore = useCallback(async (): Promise<void> => {
    if (
      state.status !== "loaded" ||
      state.nextStart >= state.total ||
      isLoadingMoreRef.current
    ) {
      return;
    }
    isLoadingMoreRef.current = true;
    const generation = requestGeneration.current;
    setState((current) => ({
      ...current,
      isLoadingMore: true,
      loadMoreError: "",
    }));
    try {
      const page = await fetchReviewCommentPage(
        rid,
        state.nextStart,
        reviewUrl
      );
      if (generation === requestGeneration.current) {
        setState((current) => {
          const pageIds = new Set(page.comments.map((comment) => comment.id));
          const pendingComments = current.pendingComments.filter(
            (comment) => !pageIds.has(comment.id)
          );
          const nextComments = uniqueComments(current.comments, page.comments);
          const nextStart = Math.max(current.nextStart, page.nextStart);
          const visibleCount = nextComments.length + pendingComments.length;
          return {
            ...current,
            comments: nextComments,
            isLoadingMore: false,
            loadMoreError: "",
            nextStart,
            pendingComments,
            total: nextStart > current.nextStart ? page.total : visibleCount,
          };
        });
      }
    } catch {
      if (generation === requestGeneration.current) {
        setState((current) => ({
          ...current,
          isLoadingMore: false,
          loadMoreError: "更多评论加载失败",
        }));
      }
    }
    if (generation === requestGeneration.current) {
      isLoadingMoreRef.current = false;
    }
  }, [reviewUrl, rid, state.nextStart, state.status, state.total]);

  const loadReplies = useCallback(
    async (commentId: string): Promise<void> => {
      const rootComment = [...state.comments, ...state.pendingComments].find(
        (comment) => comment.id === commentId
      );
      if (
        !rootComment ||
        rootComment.repliesLoading ||
        rootComment.nextReplyStart >= rootComment.totalReplies
      ) {
        return;
      }

      const start = rootComment.nextReplyStart;
      const generation = requestGeneration.current;
      setState((current) => ({
        ...current,
        ...updateCommentLists(
          current.comments,
          current.pendingComments,
          commentId,
          (comment) => ({
            ...comment,
            repliesError: "",
            repliesLoading: true,
          })
        ),
      }));
      try {
        const page = await fetchReviewCommentReplies(
          rid,
          commentId,
          start,
          reviewUrl
        );
        if (generation !== requestGeneration.current) {
          return;
        }
        setState((current) => ({
          ...current,
          ...updateCommentLists(
            current.comments,
            current.pendingComments,
            commentId,
            (comment) => mergeReplyPage(comment, page)
          ),
        }));
      } catch {
        if (generation === requestGeneration.current) {
          setState((current) => ({
            ...current,
            ...updateCommentLists(
              current.comments,
              current.pendingComments,
              commentId,
              (comment) => ({
                ...comment,
                repliesError: "更多回复加载失败",
                repliesLoading: false,
              })
            ),
          }));
        }
      }
    },
    [reviewUrl, rid, state.comments, state.pendingComments]
  );

  const submit = useCallback(
    async (
      text: string,
      syncToStatus: boolean,
      image: File | null,
      replyTo: ReviewCommentReplyTarget | null
    ): Promise<void> => {
      if (!isAuthenticated) {
        throw new Error("请先登录豆瓣");
      }
      if (state.canComment === false) {
        throw new Error("这篇影评目前不能评论");
      }
      if (!text.trim() && !image) {
        throw new Error("请填写评论内容或添加图片");
      }
      if (isSubmittingRef.current) {
        throw new Error("评论正在发送，请稍候");
      }

      isSubmittingRef.current = true;
      const generation = requestGeneration.current;
      // Douban pages replies by the thread root, even when ref_cid targets a reply.
      const start = replyTo
        ? threadReplyCount(
            state.comments,
            state.pendingComments,
            replyTo.rootCommentId
          )
        : state.total;
      let submittedComment: ReviewComment | null = null;
      try {
        submittedComment = await submitReviewComment(
          rid,
          text.trim(),
          syncToStatus,
          image,
          replyTo,
          reviewUrl
        );
      } catch (error) {
        isSubmittingRef.current = false;
        throw error;
      }
      isSubmittingRef.current = false;

      if (generation !== requestGeneration.current) {
        return;
      }

      try {
        if (replyTo) {
          const page = await fetchReviewCommentReplies(
            rid,
            replyTo.rootCommentId,
            start,
            reviewUrl
          );
          if (generation === requestGeneration.current) {
            const candidate = submittedComment ?? page.comments[0] ?? null;
            setState((current) => ({
              ...current,
              ...updateCommentLists(
                current.comments,
                current.pendingComments,
                replyTo.rootCommentId,
                (comment) =>
                  mergeSubmittedReply(comment, page, start, candidate)
              ),
            }));
          }
        } else {
          const page = await fetchReviewCommentPage(rid, start, reviewUrl);
          if (generation === requestGeneration.current) {
            const candidate = submittedComment ?? page.comments[0] ?? null;
            setState((current) => ({
              ...current,
              pendingComments: appendPendingComment(
                current.comments,
                current.pendingComments,
                candidate
              ),
              total: page.total,
            }));
          }
        }
      } catch {
        if (generation === requestGeneration.current) {
          setState((current) =>
            replyTo
              ? {
                  ...current,
                  ...updateCommentLists(
                    current.comments,
                    current.pendingComments,
                    replyTo.rootCommentId,
                    (comment) => ({
                      ...comment,
                      pendingReplies: appendPendingComment(
                        comment.replies,
                        comment.pendingReplies,
                        submittedComment
                      ),
                      totalReplies: Math.max(comment.totalReplies, start + 1),
                    })
                  ),
                }
              : {
                  ...current,
                  pendingComments: appendPendingComment(
                    current.comments,
                    current.pendingComments,
                    submittedComment
                  ),
                  total: Math.max(current.total, start + 1),
                }
          );
        }
      }
    },
    [
      isAuthenticated,
      reviewUrl,
      rid,
      state.canComment,
      state.comments,
      state.pendingComments,
      state.total,
    ]
  );

  return {
    ...state,
    hasMore: state.status === "loaded" && state.nextStart < state.total,
    loadMore,
    loadReplies,
    retry,
    submit,
  };
};

export { useReviewComments };
export type { ReviewCommentsController };
