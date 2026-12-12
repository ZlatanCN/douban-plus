import { useEffect, useRef, useState } from "preact/hooks";

import {
  postGroupAction,
  postJoin,
  readGroupMembership,
  readJoinRequirement,
} from "./group-membership-api";

type GroupMembership = Awaited<ReturnType<typeof readGroupMembership>>;
type GroupAction = "join" | "quit" | "subscribe" | "unsubscribe";
type MembershipPrompt =
  | { kind: "quit" | "reason" }
  | { kind: "quiz"; href: string };

const actionLabels = {
  join: "加入小组",
  quit: "退出小组",
  subscribe: "关注小组",
  unsubscribe: "取消关注",
} satisfies Record<GroupAction, string>;

const matchesAction = (state: GroupMembership, action: GroupAction) =>
  ({
    join: state.joined || state.requested,
    quit: !state.joined,
    subscribe: state.followed,
    unsubscribe: !state.followed,
  })[action];

const readMembershipPrompt = async (
  id: string,
  current: GroupMembership
): Promise<MembershipPrompt | undefined> => {
  const requirement = await readJoinRequirement(id);
  if (requirement.approve_join_apply === "quiz") {
    const url = URL.parse(current.quizUrl ?? "");
    if (
      url &&
      url.origin !== globalThis.location.origin &&
      !url.username &&
      !url.password &&
      ["https://www.douban.com", "https://m.douban.com"].includes(url.origin)
    ) {
      return { href: url.href, kind: "quiz" };
    }
    throw new Error("豆瓣未提供入组答题页面");
  }
  if (
    current.joinType === "R" &&
    requirement.approve_join_apply !== "unlimited"
  ) {
    return { kind: "reason" };
  }
};

const changeMembership = async (
  id: string,
  action: GroupAction,
  type: "join" | "request_join",
  reason?: string
) => {
  try {
    await (action === "join"
      ? postJoin(id, type, reason)
      : postGroupAction(id, action));
  } catch (error) {
    const confirmed = await readGroupMembership(id).catch(() => null);
    if (confirmed && matchesAction(confirmed, action)) {
      return confirmed;
    }
    throw error;
  }
  const confirmed = await readGroupMembership(id);
  if (!matchesAction(confirmed, action)) {
    throw new Error("豆瓣尚未确认操作结果，请稍后重试");
  }
  return confirmed;
};

const performGroupAction = async (
  id: string,
  action: GroupAction,
  signal: AbortSignal,
  reason?: string
) => {
  const current = await readGroupMembership(id, signal);
  signal.throwIfAborted();
  if (matchesAction(current, action)) {
    return { state: current };
  }
  if (action === "join" && reason === undefined) {
    const prompt = await readMembershipPrompt(id, current);
    signal.throwIfAborted();
    if (prompt) {
      return { prompt, state: current };
    }
  }
  const type = current.joinType === "R" ? "request_join" : "join";
  const state = await changeMembership(id, action, type, reason);
  return { state };
};

const useGroupMembership = (
  id: string | undefined,
  loggedIn: boolean,
  authRevision: number,
  onChanged: () => void
) => {
  const [membership, setMembership] = useState<{
    id: string;
    authRevision: number;
    value: GroupMembership | null;
  }>();
  const current =
    loggedIn &&
    membership?.id === id &&
    membership?.authRevision === authRevision
      ? membership
      : undefined;
  const [pending, setPending] = useState<GroupAction>();
  const [prompt, setPrompt] = useState<MembershipPrompt>();
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const flight = useRef<AbortSignal | undefined>(undefined);
  const session = useRef<AbortSignal | undefined>(undefined);
  useEffect(() => {
    setPending(undefined);
    setPrompt(undefined);
    setFeedback(undefined);
    if (!id || !loggedIn) {
      setMembership(undefined);
      return;
    }
    const controller = new AbortController();
    // eslint-disable-next-line react/immutability -- Bind actions to the current membership lookup's lifetime.
    session.current = controller.signal;
    const load = async () => {
      const value = await readGroupMembership(id, controller.signal).catch(
        () => null
      );
      if (!controller.signal.aborted) {
        // A confirmed action wins over a late initial lookup.
        setMembership((previous) =>
          previous?.id === id && previous.authRevision === authRevision
            ? previous
            : { id, authRevision, value }
        );
      }
    };
    void load();
    return () => controller.abort();
  }, [authRevision, id, loggedIn]);

  const perform = async (action: GroupAction, reason?: string) => {
    const signal = session.current;
    if (
      !id ||
      !loggedIn ||
      flight.current === signal ||
      !signal ||
      signal.aborted
    ) {
      return;
    }
    // eslint-disable-next-line react/immutability -- Guard repeated activation before the pending render.
    flight.current = signal;
    setPending(action);
    setFeedback(undefined);
    try {
      const next = await performGroupAction(id, action, signal, reason);
      if (signal.aborted) {
        return;
      }
      setMembership({ id, authRevision, value: next.state });
      setPrompt(next.prompt);
      if (!next.prompt) {
        setFeedback({
          text:
            action === "join" && next.state.requested
              ? "入组申请已提交"
              : `${actionLabels[action]}成功`,
        });
        if (action === "join" || action === "quit") {
          onChanged();
        }
      }
    } catch (error) {
      if (signal.aborted) {
        return;
      }
      setFeedback({
        text:
          error instanceof Error && error.message
            ? error.message
            : `${actionLabels[action]}失败，请重试`,
        error: true,
      });
    }
    flight.current = undefined;
    setPending(undefined);
  };

  const closePrompt = async () => {
    setPrompt(undefined);
    const signal = session.current;
    if (prompt?.kind === "quiz" && id) {
      const next = await readGroupMembership(id, signal).catch(() => null);
      if (next && !signal?.aborted) {
        setMembership({ id, authRevision, value: next });
        if (next.joined || next.requested) {
          onChanged();
        }
      }
    }
  };

  return {
    closePrompt,
    feedback,
    pending,
    perform,
    prompt,
    report: setFeedback,
    requestQuit: () => setPrompt({ kind: "quit" }),
    checking: Boolean(id && loggedIn && !current),
    state: current?.value ?? undefined,
  };
};

export { useGroupMembership };
