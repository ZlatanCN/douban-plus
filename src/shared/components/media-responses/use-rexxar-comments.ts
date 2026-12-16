import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import {
  canAddRexxarComment,
  deleteRexxarComment,
  fetchRexxarCommentPage,
  fetchRexxarCommentReplies,
  reactRexxarComment,
  submitRexxarComment,
} from "@/shared/utils/rexxar-comments";
import type {
  RexxarComment,
  RexxarCommentPage,
  RexxarCommentReplyTarget,
  RexxarCommentTopic,
} from "@/shared/utils/rexxar-comments";

type ThreadedRexxarReplyTarget = RexxarCommentReplyTarget & {
  rootCommentId: string;
};

type RexxarCommentsState = {
  canComment: boolean | null;
  comments: RexxarComment[];
  error: string;
  isLoadingMore: boolean;
  loadMoreError: string;
  nextStart: number;
  pendingComments: RexxarComment[];
  status: "error" | "loaded" | "loading";
  total: number;
};

type RexxarCommentsController = RexxarCommentsState & {
  deleteComment: (commentId: string, rootCommentId: string) => Promise<void>;
  hasMore: boolean;
  loadMore: () => Promise<void>;
  loadReplies: (commentId: string) => Promise<void>;
  retry: () => void;
  submit: (
    text: string,
    syncToStatus: boolean,
    image: File | null,
    replyTo: ThreadedRexxarReplyTarget | null
  ) => Promise<void>;
  toggleLike: (commentId: string, rootCommentId: string) => Promise<void>;
};

const emptyState = (): RexxarCommentsState => ({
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
  existing: RexxarComment[],
  added: RexxarComment[]
): RexxarComment[] => {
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
  comments: RexxarComment[],
  id: string,
  update: (comment: RexxarComment) => RexxarComment
): RexxarComment[] =>
  comments.map((comment) => (comment.id === id ? update(comment) : comment));

const updateCommentLists = (
  comments: RexxarComment[],
  pendingComments: RexxarComment[],
  id: string,
  update: (comment: RexxarComment) => RexxarComment
): Pick<RexxarCommentsState, "comments" | "pendingComments"> => ({
  comments: updateComment(comments, id, update),
  pendingComments: updateComment(pendingComments, id, update),
});

const patchCommentInThread = (
  comment: RexxarComment,
  targetId: string,
  update: (item: RexxarComment) => RexxarComment
): RexxarComment => {
  if (comment.id === targetId) {
    return update(comment);
  }
  return {
    ...comment,
    pendingReplies: updateComment(comment.pendingReplies, targetId, update),
    replies: updateComment(comment.replies, targetId, update),
  };
};

const removeCommentFromState = (
  state: RexxarCommentsState,
  commentId: string,
  rootCommentId: string
): RexxarCommentsState => {
  if (commentId === rootCommentId) {
    const comments = state.comments.filter((item) => item.id !== commentId);
    const pendingComments = state.pendingComments.filter(
      (item) => item.id !== commentId
    );
    const removed =
      comments.length < state.comments.length ||
      pendingComments.length < state.pendingComments.length;
    return {
      ...state,
      comments,
      pendingComments,
      total: removed ? Math.max(0, state.total - 1) : state.total,
    };
  }
  const removeReply = (root: RexxarComment): RexxarComment => {
    const replies = root.replies.filter((item) => item.id !== commentId);
    const pendingReplies = root.pendingReplies.filter(
      (item) => item.id !== commentId
    );
    const removed =
      replies.length < root.replies.length ||
      pendingReplies.length < root.pendingReplies.length;
    return {
      ...root,
      pendingReplies,
      replies,
      totalReplies: removed
        ? Math.max(0, root.totalReplies - 1)
        : root.totalReplies,
    };
  };
  return {
    ...state,
    ...updateCommentLists(
      state.comments,
      state.pendingComments,
      rootCommentId,
      removeReply
    ),
  };
};

const findCommentById = (
  comments: RexxarComment[],
  pendingComments: RexxarComment[],
  commentId: string,
  rootCommentId: string
): RexxarComment | undefined => {
  const root = [...comments, ...pendingComments].find(
    (item) => item.id === rootCommentId
  );
  if (!root) {
    return undefined;
  }
  if (commentId === rootCommentId) {
    return root;
  }
  return [...root.replies, ...root.pendingReplies].find(
    (reply) => reply.id === commentId
  );
};

const appendPendingComment = (
  loaded: RexxarComment[],
  pending: RexxarComment[],
  comment: RexxarComment | null
): RexxarComment[] => {
  if (!comment || loaded.some((item) => item.id === comment.id)) {
    return pending;
  }
  return uniqueComments(pending, [comment]);
};

const mergeReplyPage = (
  comment: RexxarComment,
  page: RexxarCommentPage
): RexxarComment => {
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
  comment: RexxarComment,
  page: RexxarCommentPage,
  start: number,
  submitted: RexxarComment | null
): RexxarComment => {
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
  comments: RexxarComment[],
  pendingComments: RexxarComment[],
  rootCommentId: string
): number =>
  [...comments, ...pendingComments].find(
    (comment) => comment.id === rootCommentId
  )?.totalReplies ?? 0;

const sendRexxarResponse = async ({
  image,
  replyTo,
  syncToStatus,
  text,
  topic,
  unconfirmed,
}: {
  image: File | null;
  replyTo: ThreadedRexxarReplyTarget | null;
  syncToStatus: boolean;
  text: string;
  topic: RexxarCommentTopic;
  unconfirmed: Set<string>;
}) => {
  const key =
    topic.kind === "group/topic"
      ? JSON.stringify([
          topic.id,
          text,
          replyTo?.commentId,
          image?.name,
          image?.size,
          image?.lastModified,
        ])
      : null;
  const message = "豆瓣尚未确认这条回应，请先刷新并检查回应列表，避免重复发送";
  if (key && unconfirmed.has(key)) {
    throw new Error(message);
  }
  const comment = await submitRexxarComment(
    topic,
    text,
    syncToStatus,
    image,
    replyTo
  );
  if (key && !comment) {
    unconfirmed.add(key);
    throw new Error(message);
  }
  return comment;
};

const useRexxarComments = (
  topic: RexxarCommentTopic | null,
  isAuthenticated: boolean,
  options?: { noun?: "评论" | "回应"; subjectNoun?: "影评" | "日记" | "讨论" }
): RexxarCommentsController => {
  const noun = options?.noun ?? "评论";
  const subjectNoun = options?.subjectNoun ?? "影评";
  const [state, setState] = useState<RexxarCommentsState>(emptyState);
  const [retryKey, setRetryKey] = useState(0);
  const requestGeneration = useRef(0);
  const isLoadingMoreRef = useRef(false);
  const isSubmittingRef = useRef(false);
  const uncertainDiscussionSubmissions = useRef(new Set<string>());
  const likingIds = useRef(new Set<string>());
  const topicId = topic?.id ?? "";
  const topicKind = topic?.kind ?? "review";
  const topicHref = topic?.pageHref ?? "";

  useEffect(() => {
    const generation = requestGeneration.current + 1;
    // eslint-disable-next-line react/immutability -- Invalidate requests from the previous effect.
    requestGeneration.current = generation;
    isLoadingMoreRef.current = false;
    isSubmittingRef.current = false;
    likingIds.current.clear();
    uncertainDiscussionSubmissions.current.clear();
    if (!topicId || !topicHref) {
      setState(emptyState());
      return;
    }
    const activeTopic: RexxarCommentTopic = {
      id: topicId,
      kind: topicKind,
      pageHref: topicHref,
    };
    let active = true;
    setState(emptyState());
    void Promise.allSettled([
      fetchRexxarCommentPage(activeTopic, 0),
      canAddRexxarComment(activeTopic),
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
          error: `${noun}暂时加载失败，请重试`,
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
  }, [isAuthenticated, noun, retryKey, topicHref, topicId, topicKind]);

  const retry = useCallback((): void => {
    setRetryKey((value) => value + 1);
  }, []);

  const loadMore = useCallback(async (): Promise<void> => {
    if (
      !topicId ||
      !topicHref ||
      state.status !== "loaded" ||
      state.nextStart >= state.total ||
      isLoadingMoreRef.current
    ) {
      return;
    }
    isLoadingMoreRef.current = true;
    const generation = requestGeneration.current;
    const activeTopic: RexxarCommentTopic = {
      id: topicId,
      kind: topicKind,
      pageHref: topicHref,
    };
    setState((current) => ({
      ...current,
      isLoadingMore: true,
      loadMoreError: "",
    }));
    try {
      const page = await fetchRexxarCommentPage(activeTopic, state.nextStart);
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
          loadMoreError: `更多${noun}加载失败`,
        }));
      }
    }
    if (generation === requestGeneration.current) {
      isLoadingMoreRef.current = false;
    }
  }, [
    noun,
    state.nextStart,
    state.status,
    state.total,
    topicHref,
    topicId,
    topicKind,
  ]);

  const loadReplies = useCallback(
    async (commentId: string): Promise<void> => {
      if (!topicId || !topicHref) {
        return;
      }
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
      const activeTopic: RexxarCommentTopic = {
        id: topicId,
        kind: topicKind,
        pageHref: topicHref,
      };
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
        const page = await fetchRexxarCommentReplies(
          activeTopic,
          commentId,
          start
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
    [state.comments, state.pendingComments, topicHref, topicId, topicKind]
  );

  const canSubmit =
    topicKind === "group/topic"
      ? state.canComment === true
      : state.canComment !== false;
  const submit = useCallback(
    async (
      text: string,
      syncToStatus: boolean,
      image: File | null,
      replyTo: ThreadedRexxarReplyTarget | null
    ): Promise<void> => {
      if (!topicId || !topicHref) {
        throw new Error(`无法发送${noun}`);
      }
      if (!isAuthenticated) {
        throw new Error("请先登录豆瓣");
      }
      if (!canSubmit) {
        throw new Error(`这篇${subjectNoun}目前不能${noun}`);
      }
      if (!text.trim() && !image) {
        throw new Error(`请填写${noun}内容或添加图片`);
      }
      if (isSubmittingRef.current) {
        throw new Error(`${noun}正在发送，请稍候`);
      }

      isSubmittingRef.current = true;
      const generation = requestGeneration.current;
      const activeTopic: RexxarCommentTopic = {
        id: topicId,
        kind: topicKind,
        pageHref: topicHref,
      };
      // Douban pages replies by the thread root, even when ref_cid targets a reply.
      const start = replyTo
        ? threadReplyCount(
            state.comments,
            state.pendingComments,
            replyTo.rootCommentId
          )
        : state.total;
      let submittedComment: RexxarComment | null = null;
      try {
        submittedComment = await sendRexxarResponse({
          image,
          replyTo,
          syncToStatus,
          text: text.trim(),
          topic: activeTopic,
          unconfirmed: uncertainDiscussionSubmissions.current,
        });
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
          const page = await fetchRexxarCommentReplies(
            activeTopic,
            replyTo.rootCommentId,
            start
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
          const page = await fetchRexxarCommentPage(activeTopic, start);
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
      canSubmit,
      isAuthenticated,
      noun,
      state.comments,
      state.pendingComments,
      state.total,
      subjectNoun,
      topicHref,
      topicId,
      topicKind,
    ]
  );

  const toggleLike = useCallback(
    async (commentId: string, rootCommentId: string): Promise<void> => {
      if (!topicId || !topicHref || likingIds.current.has(commentId)) {
        return;
      }
      const target = findCommentById(
        state.comments,
        state.pendingComments,
        commentId,
        rootCommentId
      );
      if (!target) {
        return;
      }
      const previousLiked = Boolean(target.liked);
      const previousLikes = target.likes ?? 0;
      const nextLiked = !previousLiked;
      const nextLikes = Math.max(0, previousLikes + (nextLiked ? 1 : -1));
      const generation = requestGeneration.current;
      const activeTopic: RexxarCommentTopic = {
        id: topicId,
        kind: topicKind,
        pageHref: topicHref,
      };
      const applyLikeState = (liked: boolean, likes: number) => {
        setState((current) => ({
          ...current,
          ...updateCommentLists(
            current.comments,
            current.pendingComments,
            rootCommentId,
            (root) =>
              patchCommentInThread(root, commentId, (item) => ({
                ...item,
                liked,
                likes,
              }))
          ),
        }));
      };

      likingIds.current.add(commentId);
      applyLikeState(nextLiked, nextLikes);
      try {
        const confirmed = await reactRexxarComment(
          activeTopic,
          commentId,
          nextLiked
        );
        if (generation === requestGeneration.current) {
          applyLikeState(confirmed.liked, confirmed.likes ?? nextLikes);
        }
      } catch (error) {
        if (generation === requestGeneration.current) {
          applyLikeState(previousLiked, previousLikes);
        }
        likingIds.current.delete(commentId);
        throw error;
      }
      likingIds.current.delete(commentId);
    },
    [state.comments, state.pendingComments, topicHref, topicId, topicKind]
  );

  const deleteComment = useCallback(
    async (commentId: string, rootCommentId: string): Promise<void> => {
      if (!topicId || !topicHref) {
        return;
      }
      const generation = requestGeneration.current;
      const activeTopic: RexxarCommentTopic = {
        id: topicId,
        kind: topicKind,
        pageHref: topicHref,
      };
      await deleteRexxarComment(activeTopic, commentId);
      if (generation === requestGeneration.current) {
        setState((current) =>
          removeCommentFromState(current, commentId, rootCommentId)
        );
      }
    },
    [topicHref, topicId, topicKind]
  );

  return {
    ...state,
    deleteComment,
    hasMore: state.status === "loaded" && state.nextStart < state.total,
    loadMore,
    loadReplies,
    retry,
    submit,
    toggleLike,
  };
};

export { useRexxarComments };
export type { RexxarCommentsController, ThreadedRexxarReplyTarget };
