import { useEffect, useRef, useState } from "preact/hooks";

import { PeopleAuthRequiredError } from "../api/hero-actions";
import {
  deletePeopleStatus,
  fetchPeopleStatusComments,
  postPeopleStatusComment,
  resharePeopleStatus,
  togglePeopleStatusLike,
} from "../api/statuses-board";
import type {
  PeopleStatusesSection,
  PeopleStatusItem,
  PeopleStatusReplyItem,
} from "../domain";
import { runWithAuthGate, toErrorMessage } from "./social-shared";

type ReplyThreadState = {
  canAddComment: boolean;
  comments: PeopleStatusReplyItem[];
  error: string | null;
  loaded: boolean;
  loading: boolean;
};

const INITIAL_THREAD: ReplyThreadState = {
  canAddComment: true,
  comments: [],
  error: null,
  loaded: false,
  loading: false,
};

const removeSidFromSet = (prev: Set<string>, sid: string): Set<string> => {
  const next = new Set(prev);
  next.delete(sid);
  return next;
};

const usePeopleStatusesState = ({
  isAuthenticated,
  notify,
  onRequireLogin,
  statuses,
}: {
  isAuthenticated: boolean;
  notify: (message: string, isError?: boolean) => void;
  onRequireLogin: (action: string, onAuthenticated: () => void) => void;
  statuses: PeopleStatusesSection;
}) => {
  const [items, setItems] = useState(statuses.items);
  const [likePendingSids, setLikePendingSids] = useState<Set<string>>(
    () => new Set()
  );
  const [expandedSids, setExpandedSids] = useState<Set<string>>(
    () => new Set()
  );
  const [threads, setThreads] = useState<Record<string, ReplyThreadState>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [submittingReplySid, setSubmittingReplySid] = useState<string | null>(
    null
  );
  const [reshareSid, setReshareSid] = useState<string | null>(null);
  const [reshareDraft, setReshareDraft] = useState("");
  const [reshareBusy, setReshareBusy] = useState(false);
  const [confirmDeleteSid, setConfirmDeleteSid] = useState<string | null>(null);
  const [deletingSid, setDeletingSid] = useState<string | null>(null);
  const reshareAnchorRef = useRef<HTMLSpanElement | null>(null);
  const syncedStatusesRef = useRef(statuses);
  const tempSeqRef = useRef(0);

  useEffect(() => {
    if (syncedStatusesRef.current === statuses) {
      return;
    }
    syncedStatusesRef.current = statuses;
    setItems(statuses.items);
  }, [statuses]);

  useEffect(() => {
    if (!reshareSid) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (
        reshareAnchorRef.current &&
        event.target instanceof Node &&
        !reshareAnchorRef.current.contains(event.target)
      ) {
        setReshareSid(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setReshareSid(null);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [reshareSid]);

  const loadComments = async (sid: string) => {
    setThreads((prev) => ({
      ...prev,
      [sid]: {
        ...(prev[sid] ?? INITIAL_THREAD),
        error: null,
        loading: true,
      },
    }));
    try {
      const data = await fetchPeopleStatusComments({ sid });
      setThreads((prev) => ({
        ...prev,
        [sid]: {
          canAddComment: data.canAddComment,
          comments: data.comments,
          error: null,
          loaded: true,
          loading: false,
        },
      }));
      setItems((prev) =>
        prev.map((entry) =>
          entry.sid === sid ? { ...entry, replyCount: data.count } : entry
        )
      );
    } catch (error) {
      if (error instanceof PeopleAuthRequiredError) {
        setThreads((prev) => ({
          ...prev,
          [sid]: { ...(prev[sid] ?? INITIAL_THREAD), loading: false },
        }));
        onRequireLogin("查看该广播的回应", () => {
          loadComments(sid);
        });
        return;
      }
      setThreads((prev) => ({
        ...prev,
        [sid]: {
          ...(prev[sid] ?? INITIAL_THREAD),
          error: toErrorMessage(error, "加载回应失败"),
          loading: false,
        },
      }));
    }
  };

  const toggleLike = async (target: PeopleStatusItem, skipAuthGate = false) => {
    if (likePendingSids.has(target.sid)) {
      return;
    }
    if (!skipAuthGate && !isAuthenticated) {
      onRequireLogin("点赞该广播", () => {
        toggleLike(target, true);
      });
      return;
    }

    const nextLiked = !target.liked;
    const nextLikes = Math.max(0, target.likes + (nextLiked ? 1 : -1));
    setLikePendingSids((prev) => new Set(prev).add(target.sid));
    setItems((prev) =>
      prev.map((entry) =>
        entry.sid === target.sid
          ? { ...entry, liked: nextLiked, likes: nextLikes }
          : entry
      )
    );

    await runWithAuthGate({
      action: async () => {
        await togglePeopleStatusLike({ liked: target.liked, sid: target.sid });
        setLikePendingSids((prev) => removeSidFromSet(prev, target.sid));
      },
      fallbackError: "操作失败，请重试",
      isAuthenticated,
      loginLabel: "点赞该广播",
      notify,
      onAuthRetry: () => {
        toggleLike(target, true);
      },
      onRequireLogin,
      onRollback: () => {
        setLikePendingSids((prev) => removeSidFromSet(prev, target.sid));
        setItems((prev) =>
          prev.map((entry) =>
            entry.sid === target.sid
              ? { ...entry, liked: target.liked, likes: target.likes }
              : entry
          )
        );
      },
      skipAuthGate: true,
    });
  };

  const toggleReplies = (sid: string) => {
    const isExpanded = expandedSids.has(sid);
    setExpandedSids((prev) => {
      const next = new Set(prev);
      if (isExpanded) {
        next.delete(sid);
      } else {
        next.add(sid);
      }
      return next;
    });
    if (!isExpanded && !threads[sid]?.loaded && !threads[sid]?.loading) {
      loadComments(sid);
    }
  };

  const submitReply = async (sid: string, skipAuthGate = false) => {
    const draft = replyDrafts[sid] ?? "";
    const trimmed = draft.trim();
    if (!trimmed || submittingReplySid === sid) {
      return;
    }
    if (!skipAuthGate && !isAuthenticated) {
      onRequireLogin("回复该广播", () => {
        submitReply(sid, true);
      });
      return;
    }

    tempSeqRef.current += 1;
    const tempId = `temp-${tempSeqRef.current}`;
    const tempReply: PeopleStatusReplyItem = {
      author: "我",
      authorHref: null,
      avatar: null,
      id: tempId,
      text: trimmed,
      time: "刚刚",
    };

    setSubmittingReplySid(sid);
    setReplyDrafts((prev) => ({ ...prev, [sid]: "" }));
    setThreads((prev) => {
      const current = prev[sid] ?? { ...INITIAL_THREAD, loaded: true };
      return {
        ...prev,
        [sid]: {
          ...current,
          comments: [...current.comments, tempReply],
        },
      };
    });
    setItems((prev) =>
      prev.map((entry) =>
        entry.sid === sid
          ? { ...entry, replyCount: (entry.replyCount ?? 0) + 1 }
          : entry
      )
    );

    await runWithAuthGate({
      action: async () => {
        const result = await postPeopleStatusComment({ sid, text: trimmed });
        setSubmittingReplySid(null);
        if (result.comment) {
          const calibrated = result.comment;
          setThreads((prev) => {
            const current = prev[sid] ?? INITIAL_THREAD;
            return {
              ...prev,
              [sid]: {
                ...current,
                comments: current.comments.map((c) =>
                  c.id === tempId ? calibrated : c
                ),
              },
            };
          });
        }
        if (result.count !== null) {
          const serverCount = result.count;
          setItems((prev) =>
            prev.map((entry) =>
              entry.sid === sid ? { ...entry, replyCount: serverCount } : entry
            )
          );
        }
      },
      fallbackError: "发送回应失败，请重试",
      isAuthenticated,
      loginLabel: "回复该广播",
      notify,
      onAuthRetry: () => {
        submitReply(sid, true);
      },
      onRequireLogin,
      onRollback: () => {
        setSubmittingReplySid(null);
        setReplyDrafts((prev) => ({ ...prev, [sid]: draft }));
        setThreads((prev) => {
          const current = prev[sid] ?? INITIAL_THREAD;
          return {
            ...prev,
            [sid]: {
              ...current,
              comments: current.comments.filter((c) => c.id !== tempId),
            },
          };
        });
        setItems((prev) =>
          prev.map((entry) =>
            entry.sid === sid
              ? {
                  ...entry,
                  replyCount: Math.max(0, (entry.replyCount ?? 1) - 1),
                }
              : entry
          )
        );
      },
      skipAuthGate: true,
    });
  };

  const confirmReshare = async (sid: string, skipAuthGate = false) => {
    if (reshareBusy) {
      return;
    }
    if (!skipAuthGate && !isAuthenticated) {
      onRequireLogin("转发该广播", () => {
        confirmReshare(sid, true);
      });
      return;
    }
    setReshareBusy(true);
    const ok = await runWithAuthGate({
      action: async () => {
        await resharePeopleStatus({ sid, text: reshareDraft });
        setReshareBusy(false);
        setReshareSid(null);
        setReshareDraft("");
        notify("已转发该广播");
      },
      fallbackError: "转发失败，请重试",
      isAuthenticated,
      loginLabel: "转发该广播",
      notify,
      onAuthRetry: () => {
        confirmReshare(sid, true);
      },
      onRequireLogin,
      onRollback: () => {
        setReshareBusy(false);
      },
      skipAuthGate: true,
    });
    if (!ok) {
      setReshareBusy(false);
    }
  };

  const confirmDelete = async (
    target: PeopleStatusItem,
    idx: number,
    skipAuthGate = false
  ) => {
    if (deletingSid === target.sid) {
      return;
    }
    if (!skipAuthGate && !isAuthenticated) {
      onRequireLogin("删除该广播", () => {
        confirmDelete(target, idx, true);
      });
      return;
    }

    setDeletingSid(target.sid);
    setConfirmDeleteSid(null);
    setItems((prev) => prev.filter((entry) => entry.sid !== target.sid));

    await runWithAuthGate({
      action: async () => {
        await deletePeopleStatus({ sid: target.sid });
        setDeletingSid(null);
        notify("已删除广播");
      },
      fallbackError: "删除广播失败，请重试",
      isAuthenticated,
      loginLabel: "删除该广播",
      notify,
      onAuthRetry: () => {
        confirmDelete(target, idx, true);
      },
      onRequireLogin,
      onRollback: () => {
        setDeletingSid(null);
        setItems((prev) => {
          const next = [...prev];
          next.splice(Math.min(idx, next.length), 0, target);
          return next;
        });
      },
      skipAuthGate: true,
    });
  };

  return {
    confirmDelete,
    confirmDeleteSid,
    confirmReshare,
    deletingSid,
    expandedSids,
    items,
    likePendingSids,
    loadComments,
    replyDrafts,
    reshareAnchorRef,
    reshareBusy,
    reshareDraft,
    reshareSid,
    setConfirmDeleteSid,
    setReplyDrafts,
    setReshareDraft,
    setReshareSid,
    submitReply,
    submittingReplySid,
    threads,
    toggleLike,
    toggleReplies,
  };
};

export { INITIAL_THREAD, usePeopleStatusesState };
export type { ReplyThreadState };
