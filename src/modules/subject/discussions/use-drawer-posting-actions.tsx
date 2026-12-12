import { useEffect, useState } from "preact/hooks";

import type { DiscussionSource } from "@/domains/subject-discussions";
import { discussionComposerUrl } from "@/domains/subject-discussions/compose-navigation";
import { DiscussionComposeModal } from "@/domains/subject-discussions/studio/discussion-compose-modal";
import type { DiscussionComposeTarget } from "@/domains/subject-discussions/studio/discussion-compose-modal";
import { ModalSession } from "@/shared/components/modal/modal-session";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

const useDrawerPostingActions = (
  {
    authRevision,
    doc,
    listHref,
    loggedIn,
    onLoginRequired,
    source,
    startDiscussionHref,
  }: {
    authRevision: number;
    doc: Document;
    listHref: string;
    loggedIn: boolean;
    onLoginRequired: (action: string, resume?: () => void) => void;
    source: DiscussionSource;
    startDiscussionHref: string | undefined;
  },
  {
    pending,
    failed: postingFailed,
    refreshPosting,
    needsJoin,
    startDiscussionHref: entry,
  }: {
    pending: boolean;
    failed: boolean;
    refreshPosting: () => void;
    needsJoin: boolean;
    startDiscussionHref?: string | undefined;
  },
  target: DiscussionComposeTarget,
  onPublished: () => void
) => {
  const [joinPrompt, setJoinPrompt] = useState(false);
  const [intent, setIntent] = useState<{
    trigger: HTMLButtonElement;
    listHref: string;
    revision: number;
  }>();
  const composer = useModalRequest<{
    href: string;
    target: DiscussionComposeTarget;
    trigger: HTMLButtonElement;
  }>();
  const { handleOpen, handleClose } = composer;
  const label = source.kind === "group" ? "发布话题" : "发布讨论";
  const fallback =
    source.kind === "group" ? `${source.href}new_topic` : startDiscussionHref;
  const href = [entry, fallback]
    .map(
      (candidate) =>
        candidate && discussionComposerUrl(candidate, source.kind, source.id)
    )
    .find(Boolean);

  const failed =
    !pending &&
    postingFailed &&
    !needsJoin &&
    (source.kind === "group" || !href);
  useEffect(() => {
    if (!intent) {
      return;
    }
    if (
      failed ||
      intent.listHref !== listHref ||
      authRevision > intent.revision
    ) {
      setIntent(undefined);
      return;
    }
    if (!loggedIn || pending || authRevision !== intent.revision) {
      return;
    }
    if (needsJoin) {
      setJoinPrompt(true);
    } else if (href) {
      handleOpen({ href, target, trigger: intent.trigger });
    } else {
      return;
    }
    setIntent(undefined);
  }, [
    authRevision,
    failed,
    handleOpen,
    href,
    intent,
    listHref,
    loggedIn,
    needsJoin,
    pending,
    target,
  ]);

  const onCompose = (trigger: HTMLButtonElement) => {
    const request = {
      trigger,
      listHref,
      revision: loggedIn ? authRevision : authRevision + 1,
    };
    if (loggedIn) {
      if (failed) {
        refreshPosting();
      }
      setIntent(request);
    } else {
      let resumed = false;
      onLoginRequired(label, () => {
        if (!resumed) {
          resumed = true;
          setIntent(request);
        }
      });
    }
  };
  const { active } = composer;
  const close = () => {
    handleClose();
    doc.defaultView?.requestAnimationFrame(() =>
      active?.value.trigger.focus({ preventScroll: true })
    );
  };
  const composeModal = active ? (
    <ModalSession request={active}>
      <DiscussionComposeModal
        href={active.value.href}
        kind={source.kind}
        target={active.value.target}
        sourceId={source.id}
        onLoginRequired={onLoginRequired}
        onClose={close}
        onPublished={() => {
          close();
          onPublished();
        }}
      />
    </ModalSession>
  ) : null;
  const joinNotice = joinPrompt && needsJoin ? "加入小组后才能发言" : undefined;
  const notice = failed ? "无法确认发言权限，请重试" : joinNotice;
  return {
    composeModal,
    cancelPosting: () => setIntent(undefined),
    notice: loggedIn ? notice : "登录后即可发起讨论和回应",
    onCompose:
      !loggedIn || pending || failed || needsJoin || href
        ? onCompose
        : undefined,
    onLogin: loggedIn ? undefined : () => onLoginRequired("发布讨论"),
  };
};

export { useDrawerPostingActions };
