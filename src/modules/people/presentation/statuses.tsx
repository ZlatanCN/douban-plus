import { extractNoteId, NoteContentModal } from "@/domains/note-reader";
import type { NoteSeed } from "@/domains/note-reader";
import { IconCommentBubble, IconThumb } from "@/shared/components/common/icons";
import {
  BusyButtonContent,
  LoadingSpinner,
} from "@/shared/components/common/loading-spinner";
import { Stars } from "@/shared/components/common/stars";
import { Section } from "@/shared/components/layout/section";
import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";
import { isPlainPrimaryClick } from "@/shared/utils/click";

import type {
  PeoplePerspective,
  PeopleStatusesSection,
  PeopleStatusItem,
} from "../domain";
import {
  IconReshareArrows,
  InlineComposerForm,
  InlineDeleteConfirm,
  PeopleAvatar,
  PeopleNoticeToast,
  usePeopleNotice,
} from "./social-shared";
import {
  INITIAL_THREAD,
  usePeopleStatusesState,
} from "./use-people-statuses-state";
import type { ReplyThreadState } from "./use-people-statuses-state";

type StatusesSectionProps = {
  authRevision?: number;
  id?: string;
  isAuthenticated: boolean;
  onNotify?: (message: string, isError?: boolean) => void;
  onRequireLogin: (action: string, onAuthenticated?: () => void) => void;
  perspective: PeoplePerspective;
  statuses: PeopleStatusesSection;
};

const StatusHeadline = ({
  isLatest,
  item,
  onOpenNote,
}: {
  isLatest: boolean;
  item: PeopleStatusItem;
  onOpenNote: (note: NoteSeed) => void;
}) => {
  const hasActionParts = Boolean(item.actionPrefix || item.targetTitle);
  const noteId = item.targetHref ? extractNoteId(item.targetHref) : null;
  return (
    <div class="atv-people-status-head">
      <div
        class={`atv-people-status-headline atv-timeline-node${isLatest ? "" : " is-hollow"}`}
      >
        {item.actionPrefix ? (
          <span class="atv-people-status-verb">{item.actionPrefix}</span>
        ) : null}
        {item.targetTitle && item.targetHref ? (
          <a
            class="atv-people-status-target"
            href={item.targetHref}
            onClick={
              noteId
                ? (event) => {
                    if (isPlainPrimaryClick(event)) {
                      event.preventDefault();
                      onOpenNote({
                        href: item.targetHref ?? "",
                        id: noteId,
                        title: item.targetTitle ?? "",
                      });
                    }
                  }
                : undefined
            }
            rel="noopener noreferrer"
            target="_blank"
          >
            {item.targetTitle}
          </a>
        ) : null}
        {item.targetTitle && !item.targetHref ? (
          <span class="atv-people-status-target-text">{item.targetTitle}</span>
        ) : null}
        {!hasActionParts && item.headline ? (
          <span class="atv-people-status-target-text">{item.headline}</span>
        ) : null}
      </div>
      {item.stars && item.stars > 0 ? (
        <Stars
          className="atv-people-review-stars"
          outOfFive
          score={item.stars}
        />
      ) : null}
    </div>
  );
};

const StatusReplyDrawer = ({
  draft,
  onChangeDraft,
  onRetry,
  onSubmit,
  submitting,
  thread,
}: {
  draft: string;
  onChangeDraft: (next: string) => void;
  onRetry: () => void;
  onSubmit: () => void;
  submitting: boolean;
  thread: ReplyThreadState;
}) => (
  <div class="atv-people-reply-drawer">
    {thread.loading ? (
      <output class="atv-people-reply-loading">
        <LoadingSpinner />
        <span class="atv-sr-only">正在加载广播回应</span>
      </output>
    ) : null}
    {thread.error ? (
      <div class="atv-people-reply-error">
        <span>{thread.error}</span>
        <button
          class="atv-people-pill-btn is-ghost is-compact"
          onClick={onRetry}
          type="button"
        >
          重试
        </button>
      </div>
    ) : null}
    {thread.loaded &&
    !thread.loading &&
    !thread.error &&
    thread.comments.length === 0 ? (
      <p class="atv-people-reply-empty">暂无回应</p>
    ) : null}
    {thread.comments.length > 0 ? (
      <ul class="atv-people-reply-list">
        {thread.comments.map((reply) => (
          <li class="atv-people-reply-item" key={reply.id}>
            <PeopleAvatar alt={reply.author} size="sm" src={reply.avatar} />
            <div class="atv-people-reply-body">
              <div class="atv-people-reply-meta">
                {reply.authorHref ? (
                  <a
                    class="atv-people-social-author"
                    href={reply.authorHref}
                    rel="noopener noreferrer"
                    target="_blank"
                  >
                    {reply.author}
                  </a>
                ) : (
                  <span class="atv-people-social-author">{reply.author}</span>
                )}
                {reply.time ? (
                  <span class="atv-people-social-time">{reply.time}</span>
                ) : null}
              </div>
              <p class="atv-people-reply-text">{reply.text}</p>
            </div>
          </li>
        ))}
      </ul>
    ) : null}
    {thread.canAddComment ? (
      <InlineComposerForm
        busy={submitting}
        draft={draft}
        inputLabel="回复广播"
        onChangeDraft={onChangeDraft}
        onSubmit={onSubmit}
        placeholder="写下回应..."
        rows={1}
        submitLabel="发送回应"
      />
    ) : null}
  </div>
);

const ResharePopover = ({
  busy,
  draft,
  onCancel,
  onChangeDraft,
  onSubmit,
}: {
  busy: boolean;
  draft: string;
  onCancel: () => void;
  onChangeDraft: (next: string) => void;
  onSubmit: () => void;
}) => (
  <div
    aria-label="转发这条广播"
    class="atv-people-popover atv-people-reshare-popover"
  >
    <div class="atv-people-popover-title">转发这条广播</div>
    <textarea
      aria-label="转发附言"
      class="atv-people-composer-input"
      disabled={busy}
      onInput={(event) => onChangeDraft(event.currentTarget.value)}
      placeholder="顺便说点什么（可选）"
      rows={2}
      value={draft}
    />
    <div class="atv-people-reshare-actions">
      <button
        class="atv-people-pill-btn is-ghost is-compact"
        disabled={busy}
        onClick={onCancel}
        type="button"
      >
        取消
      </button>
      <button
        aria-busy={busy}
        aria-label={busy ? "正在转发广播" : "确认转发"}
        class="atv-people-pill-btn is-primary is-compact atv-busy-btn"
        disabled={busy}
        onClick={onSubmit}
        type="button"
      >
        <BusyButtonContent busy={busy} busyLabel="正在转发广播">
          转发
        </BusyButtonContent>
      </button>
    </div>
  </div>
);

type StatusActionsModel = {
  confirmDelete: boolean;
  deleting: boolean;
  expanded: boolean;
  isResharing: boolean;
  isVisitor: boolean;
  likePending: boolean;
  perspective: PeoplePerspective;
  reshareBusy: boolean;
  reshareDraft: string;
};

type StatusActionsHandlers = {
  handleCancelDelete: () => void;
  handleCancelReshare: () => void;
  handleChangeReshareDraft: (next: string) => void;
  handleConfirmDelete: () => void;
  handleConfirmReshare: () => void;
  handleStartDelete: () => void;
  handleToggleLike: () => void;
  handleToggleReplies: () => void;
  handleToggleReshare: () => void;
};

const StatusActionsBar = ({
  actions,
  handlers,
  item,
  reshareAnchorRef,
}: {
  actions: StatusActionsModel;
  handlers: StatusActionsHandlers;
  item: PeopleStatusItem;
  reshareAnchorRef: { current: HTMLSpanElement | null };
}) => {
  const replyCount = item.replyCount ?? 0;
  const replyLabel = replyCount > 0 ? `回应（${replyCount}）` : "回应";
  const likeLabel = item.liked
    ? `取消赞（当前 ${item.likes}）`
    : `赞（当前 ${item.likes}）`;

  return (
    <div class="atv-people-status-actions">
      {actions.isVisitor && item.canLike ? (
        <button
          aria-label={likeLabel}
          aria-pressed={item.liked ? "true" : "false"}
          class={`atv-social-action${item.liked ? " is-liked" : ""}`}
          disabled={actions.likePending}
          onClick={handlers.handleToggleLike}
          type="button"
        >
          <IconThumb />
          {item.likes > 0 ? (
            <span aria-hidden="true" class="atv-social-action-count">
              {item.likes.toLocaleString("zh-CN")}
            </span>
          ) : null}
        </button>
      ) : null}
      <button
        aria-expanded={actions.expanded ? "true" : "false"}
        aria-label={replyLabel}
        class={`atv-social-action${actions.expanded ? " is-open" : ""}`}
        onClick={handlers.handleToggleReplies}
        type="button"
      >
        <IconCommentBubble />
        {replyCount > 0 ? (
          <span aria-hidden="true" class="atv-social-action-count">
            {replyCount.toLocaleString("zh-CN")}
          </span>
        ) : null}
      </button>
      {actions.isVisitor && item.canReshare ? (
        <span ref={actions.isResharing ? reshareAnchorRef : null}>
          <button
            aria-expanded={actions.isResharing ? "true" : "false"}
            aria-label="转发广播"
            class={`atv-social-action${actions.isResharing ? " is-open" : ""}`}
            onClick={handlers.handleToggleReshare}
            type="button"
          >
            <IconReshareArrows />
          </button>
          {actions.isResharing ? (
            <ResharePopover
              busy={actions.reshareBusy}
              draft={actions.reshareDraft}
              onCancel={handlers.handleCancelReshare}
              onChangeDraft={handlers.handleChangeReshareDraft}
              onSubmit={handlers.handleConfirmReshare}
            />
          ) : null}
        </span>
      ) : null}
      {actions.perspective === "self" && item.canDelete ? (
        <InlineDeleteConfirm
          busy={actions.deleting}
          confirming={actions.confirmDelete}
          label="删除广播"
          onCancel={handlers.handleCancelDelete}
          onConfirm={handlers.handleConfirmDelete}
          onStartConfirm={handlers.handleStartDelete}
        />
      ) : null}
    </div>
  );
};

const StatusesSection = ({
  authRevision = 0,
  id = "atv-people-statuses",
  isAuthenticated,
  onNotify,
  onRequireLogin,
  perspective,
  statuses,
}: StatusesSectionProps) => {
  const activeNote = useModalRequest<NoteSeed>();
  const { dismiss, notice, notify } = usePeopleNotice(onNotify);
  const state = usePeopleStatusesState({
    isAuthenticated,
    notify,
    onRequireLogin,
    statuses,
  });

  const isVisitor = perspective !== "self";
  const moreLink = statuses.allHref
    ? { href: statuses.allHref, text: "全部" }
    : undefined;
  const selectedNote = activeNote.active;

  return (
    <>
      <Section id={id} {...(moreLink ? { moreLink } : {})} title="广播">
        {onNotify ? null : (
          <PeopleNoticeToast notice={notice} onDismiss={dismiss} />
        )}
        {state.items.length === 0 ? (
          <p class="atv-people-social-muted">暂无近期广播</p>
        ) : (
          <ol class="atv-people-log-timeline atv-timeline-rail atv-timeline-gradient">
            {state.items.map((item, idx) => {
              const expanded = state.expandedSids.has(item.sid);
              return (
                <li class="atv-people-status-card" key={item.sid}>
                  <StatusHeadline
                    isLatest={idx === 0}
                    item={item}
                    onOpenNote={activeNote.handleOpen}
                  />
                  {item.quote ? (
                    <blockquote class="atv-people-status-quote">
                      {item.quote}
                    </blockquote>
                  ) : null}
                  <div class="atv-people-status-foot">
                    <div class="atv-people-status-time-wrap">
                      {item.href ? (
                        <a
                          class="atv-people-social-time-link"
                          href={item.href}
                          rel="noopener noreferrer"
                          target="_blank"
                        >
                          {item.time || "查看原文"}
                        </a>
                      ) : (
                        <span class="atv-people-social-time">{item.time}</span>
                      )}
                    </div>
                    <StatusActionsBar
                      actions={{
                        confirmDelete: state.confirmDeleteSid === item.sid,
                        deleting: state.deletingSid === item.sid,
                        expanded,
                        isResharing: state.reshareSid === item.sid,
                        isVisitor,
                        likePending: state.likePendingSids.has(item.sid),
                        perspective,
                        reshareBusy: state.reshareBusy,
                        reshareDraft: state.reshareDraft,
                      }}
                      handlers={{
                        handleCancelDelete: () => {
                          state.setConfirmDeleteSid(null);
                        },
                        handleCancelReshare: () => {
                          state.setReshareSid(null);
                        },
                        handleChangeReshareDraft: state.setReshareDraft,
                        handleConfirmDelete: () => {
                          state.confirmDelete(item, idx);
                        },
                        handleConfirmReshare: () => {
                          state.confirmReshare(item.sid);
                        },
                        handleStartDelete: () => {
                          state.setConfirmDeleteSid(item.sid);
                        },
                        handleToggleLike: () => {
                          state.toggleLike(item);
                        },
                        handleToggleReplies: () => {
                          state.toggleReplies(item.sid);
                        },
                        handleToggleReshare: () => {
                          state.setReshareDraft("");
                          state.setReshareSid((current) =>
                            current === item.sid ? null : item.sid
                          );
                        },
                      }}
                      item={item}
                      reshareAnchorRef={state.reshareAnchorRef}
                    />
                  </div>
                  {expanded ? (
                    <StatusReplyDrawer
                      draft={state.replyDrafts[item.sid] ?? ""}
                      onChangeDraft={(next) => {
                        state.setReplyDrafts((prev) => ({
                          ...prev,
                          [item.sid]: next,
                        }));
                      }}
                      onRetry={() => {
                        state.loadComments(item.sid);
                      }}
                      onSubmit={() => {
                        state.submitReply(item.sid);
                      }}
                      submitting={state.submittingReplySid === item.sid}
                      thread={state.threads[item.sid] ?? INITIAL_THREAD}
                    />
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </Section>
      {selectedNote ? (
        <ModalSession request={selectedNote}>
          <NoteContentModal
            authRevision={authRevision}
            isAuthenticated={isAuthenticated}
            key={selectedNote.value.id}
            note={selectedNote.value}
            onClose={activeNote.handleClose}
            onLoginRequired={onRequireLogin}
          />
        </ModalSession>
      ) : null}
    </>
  );
};

export { StatusesSection };
