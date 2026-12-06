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
  reason?: string
) => {
  const current = await readGroupMembership(id);
  if (matchesAction(current, action)) {
    return { state: current };
  }
  if (action === "join" && reason === undefined) {
    const prompt = await readMembershipPrompt(id, current);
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
  const [state, setState] = useState<GroupMembership>();
  const [pending, setPending] = useState<GroupAction>();
  const [prompt, setPrompt] = useState<MembershipPrompt>();
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const flight = useRef(false);
  useEffect(() => {
    if (!id || !loggedIn) {
      setState(undefined);
      return;
    }
    const controller = new AbortController();
    const load = async () => {
      const value = await readGroupMembership(id, controller.signal).catch(
        () => null
      );
      if (value && !controller.signal.aborted && !flight.current) {
        setState(value);
      }
    };
    void load();
    return () => controller.abort();
  }, [authRevision, id, loggedIn]);

  const perform = async (action: GroupAction, reason?: string) => {
    if (!id || !loggedIn || flight.current) {
      return;
    }
    // eslint-disable-next-line react/immutability -- Guard repeated activation before the pending render.
    flight.current = true;
    setPending(action);
    setFeedback(undefined);
    try {
      const next = await performGroupAction(id, action, reason);
      setState(next.state);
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
      setFeedback({
        text:
          error instanceof Error && error.message
            ? error.message
            : `${actionLabels[action]}失败，请重试`,
        error: true,
      });
    }
    flight.current = false;
    setPending(undefined);
  };

  const closePrompt = async () => {
    setPrompt(undefined);
    if (prompt?.kind === "quiz" && id) {
      const next = await readGroupMembership(id).catch(() => null);
      if (next) {
        setState(next);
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
    state,
  };
};

export { useGroupMembership };
