/* eslint-disable react/iframe-missing-sandbox -- The native quiz is restricted to a different origin and keeps its own cookies and scripts. */
import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";

import { IconCheck } from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";

import type { useGroupMembership } from "./use-group-membership";

type Membership = ReturnType<typeof useGroupMembership>;

type GroupActionsProps = {
  membership: Membership;
  joined: boolean;
  requiresJoin: boolean;
  loggedIn: boolean;
  onLoginRequired: (action: string) => void;
  recommendation: ComponentChildren;
};

const followIcon = (followed: boolean) => {
  if (followed) {
    return <IconCheck aria-hidden="true" height="15" width="15" />;
  }
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height="16"
      viewBox="0 0 24 24"
      width="16"
    >
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-width="2"
      />
    </svg>
  );
};

const GroupActions = ({
  membership,
  joined,
  requiresJoin,
  loggedIn,
  onLoginRequired,
  recommendation,
}: GroupActionsProps) => {
  const { pending, perform, requestQuit, state } = membership;
  const followed = state?.followed ?? false;
  const followLabel = followed ? "取消关注" : "关注小组";
  const updatingFollow = pending === "subscribe" || pending === "unsubscribe";
  const membershipLabel = joined ? "退出小组" : "加入小组";
  const onFollow = () => {
    if (loggedIn) {
      return perform(followed ? "unsubscribe" : "subscribe");
    }
    return onLoginRequired("关注小组");
  };
  const onMembership = () => {
    if (joined) {
      return requestQuit();
    }
    if (loggedIn) {
      return perform("join");
    }
    return onLoginRequired("加入小组");
  };
  let membershipControl = null;
  if (joined || (requiresJoin && !state?.requested)) {
    const label = joined ? "已加入" : "加入小组";
    const joining = pending === "join";
    membershipControl = (
      <button
        aria-busy={joining}
        aria-label={joining ? undefined : membershipLabel}
        class={`atv-comments-drawer-retry atv-discussions-membership-button atv-busy-btn${joined ? "" : " atv-discussions-primary"}`}
        disabled={Boolean(pending)}
        onClick={onMembership}
        title={membershipLabel}
        type="button"
      >
        <BusyButtonContent busy={joining} busyLabel="正在加入小组">
          {label}
        </BusyButtonContent>
      </button>
    );
  } else if (state?.requested) {
    membershipControl = <span class="atv-discussions-joined">待审核</span>;
  }
  return (
    <div class="atv-discussions-group-actions">
      {!joined && (!loggedIn || state?.canFollow) ? (
        <button
          aria-busy={updatingFollow}
          aria-label={updatingFollow ? undefined : followLabel}
          aria-pressed={followed}
          class="atv-modal-icon-button atv-discussions-group-icon-action atv-busy-btn"
          disabled={Boolean(pending)}
          onClick={onFollow}
          title={followLabel}
          type="button"
        >
          <BusyButtonContent
            busy={updatingFollow}
            busyLabel={`正在${followLabel}`}
          >
            {followIcon(followed)}
          </BusyButtonContent>
        </button>
      ) : null}
      {recommendation}
      {membershipControl}
    </div>
  );
};

const GroupMembershipPrompt = ({ membership }: { membership: Membership }) => {
  const { closePrompt, feedback, pending, perform, prompt } = membership;
  const [reason, setReason] = useState("");
  if (!prompt) {
    return null;
  }
  if (prompt.kind === "quiz") {
    return (
      <section aria-label="入组答题" class="atv-discussions-membership-prompt">
        <iframe
          sandbox="allow-forms allow-same-origin allow-scripts"
          src={prompt.href}
          title="豆瓣入组答题"
        />
        <button
          class="atv-comments-drawer-retry"
          onClick={closePrompt}
          type="button"
        >
          关闭答题
        </button>
      </section>
    );
  }
  const quitting = prompt.kind === "quit";
  const title = quitting ? "确定退出小组？" : "填写入组申请";
  const action = quitting ? "确认退出" : "提交申请";
  return (
    <form
      aria-label={title}
      class="atv-discussions-membership-prompt"
      onSubmit={(event) => {
        event.preventDefault();
        return quitting ? perform("quit") : perform("join", reason.trim());
      }}
    >
      <strong>{title}</strong>
      {quitting ? null : (
        <textarea
          aria-label="答案或申请理由"
          maxLength={100}
          onInput={(event) => setReason(event.currentTarget.value)}
          placeholder="填写答案或申请理由"
          required
          value={reason}
        />
      )}
      {feedback?.error ? <span role="alert">{feedback.text}</span> : null}
      <div>
        <button
          class="atv-comments-drawer-retry"
          disabled={Boolean(pending)}
          onClick={closePrompt}
          type="button"
        >
          取消
        </button>
        <button
          aria-busy={Boolean(pending)}
          class="atv-comments-drawer-retry atv-busy-btn"
          disabled={Boolean(pending) || (!quitting && !reason.trim())}
          type="submit"
        >
          <BusyButtonContent
            busy={Boolean(pending)}
            busyLabel={`正在${action}`}
          >
            {action}
          </BusyButtonContent>
        </button>
      </div>
    </form>
  );
};

export { GroupActions, GroupMembershipPrompt };
