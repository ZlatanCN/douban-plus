import { useCallback, useEffect, useState } from "preact/hooks";

import { IconClose, IconSend } from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";

import { PeopleAuthRequiredError } from "../api/hero-actions";

const NOTICE_TIMEOUT_MS = 3200;

type NoticeState = {
  isError: boolean;
  message: string;
} | null;

const toErrorMessage = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message.trim()
    ? error.message.trim()
    : fallback;

const runWithAuthGate = async ({
  action,
  fallbackError,
  isAuthenticated,
  loginLabel,
  notify,
  onAuthRetry,
  onRequireLogin,
  onRollback,
  skipAuthGate = false,
}: {
  action: () => Promise<void>;
  fallbackError: string;
  isAuthenticated: boolean;
  loginLabel: string;
  notify: (message: string, isError?: boolean) => void;
  onAuthRetry: () => void;
  onRequireLogin: (action: string, onAuthenticated: () => void) => void;
  onRollback?: () => void;
  skipAuthGate?: boolean;
}): Promise<boolean> => {
  if (!skipAuthGate && !isAuthenticated) {
    onRequireLogin(loginLabel, onAuthRetry);
    return false;
  }
  try {
    await action();
    return true;
  } catch (error) {
    onRollback?.();
    if (error instanceof PeopleAuthRequiredError) {
      onRequireLogin(loginLabel, onAuthRetry);
      return false;
    }
    notify(toErrorMessage(error, fallbackError), true);
    return false;
  }
};

const usePeopleNotice = (
  externalNotify?: (message: string, isError?: boolean) => void
) => {
  const [notice, setNotice] = useState<NoticeState>(null);

  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = globalThis.setTimeout(() => {
      setNotice(null);
    }, NOTICE_TIMEOUT_MS);
    return () => {
      globalThis.clearTimeout(timer);
    };
  }, [notice]);

  const notify = useCallback(
    (message: string, isError = false) => {
      if (externalNotify) {
        externalNotify(message, isError);
        return;
      }
      setNotice({ isError, message });
    },
    [externalNotify]
  );

  const dismiss = useCallback(() => {
    setNotice(null);
  }, []);

  return { dismiss, notice, notify };
};

const PeopleNoticeToast = ({
  notice,
  onDismiss,
}: {
  notice: NoticeState;
  onDismiss: () => void;
}) => (
  <>
    <output aria-atomic="true" class="atv-sr-only">
      {notice && !notice.isError ? notice.message : ""}
    </output>
    <div aria-atomic="true" class="atv-sr-only" role="alert">
      {notice?.isError ? notice.message : ""}
    </div>
    {notice ? (
      <div class={`atv-people-toast${notice.isError ? " is-error" : ""}`}>
        <span aria-hidden="true" class="atv-people-toast-msg">
          {notice.message}
        </span>
        <button
          aria-label="关闭提示"
          class="atv-people-toast-close"
          onClick={onDismiss}
          type="button"
        >
          <IconClose size={14} />
        </button>
      </div>
    ) : null}
  </>
);

const PeopleAvatar = ({
  alt,
  size = "sm",
  src,
}: {
  alt: string;
  size?: "md" | "sm";
  src: string | null;
}) => {
  const initial = [...alt.trim()][0] ?? "豆";
  const sizeClass = size === "md" ? "is-md" : "is-sm";

  if (src) {
    return (
      <span class={`atv-people-reader-avatar ${sizeClass}`}>
        <SafeImage
          alt={alt}
          className="atv-people-reader-avatar-img"
          src={src}
        />
      </span>
    );
  }

  return (
    <span aria-hidden="true" class={`atv-people-reader-avatar ${sizeClass}`}>
      <span class="atv-people-reader-avatar-fallback">{initial}</span>
    </span>
  );
};

const InlineComposerForm = ({
  busy,
  draft,
  inputLabel,
  onChangeDraft,
  onSubmit,
  placeholder,
  rows,
  submitLabel,
}: {
  busy: boolean;
  draft: string;
  inputLabel: string;
  onChangeDraft: (next: string) => void;
  onSubmit: () => void;
  placeholder: string;
  rows: number;
  submitLabel: string;
}) => (
  <form
    class="atv-people-inline-composer"
    onSubmit={(event) => {
      event.preventDefault();
      onSubmit();
    }}
  >
    <textarea
      aria-label={inputLabel}
      class="atv-people-composer-input"
      disabled={busy}
      onInput={(event) => {
        onChangeDraft(event.currentTarget.value);
      }}
      placeholder={placeholder}
      rows={rows}
      value={draft}
    />
    <button
      aria-busy={busy}
      aria-label={busy ? `正在${submitLabel}` : submitLabel}
      class="atv-people-composer-submit atv-busy-btn"
      disabled={busy || !draft.trim()}
      type="submit"
    >
      <BusyButtonContent busy={busy} busyLabel={`正在${submitLabel}`}>
        <IconSend />
      </BusyButtonContent>
    </button>
  </form>
);

const IconReshareArrows = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="13"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.75"
    viewBox="0 0 24 24"
    width="13"
  >
    <path d="M17 1l4 4-4 4" />
    <path d="M3 11V9a4 4 0 0 1 4-4h14" />
    <path d="M7 23l-4-4 4-4" />
    <path d="M21 13v2a4 4 0 0 1-4 4H3" />
  </svg>
);

const IconTrash = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="13"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.7"
    viewBox="0 0 24 24"
    width="13"
  >
    <path d="M3 6h18" />
    <path d="M8 6V4h8v2" />
    <path d="M19 6l-1 14H6L5 6" />
  </svg>
);

const InlineDeleteConfirm = ({
  busy,
  confirming,
  label,
  onCancel,
  onConfirm,
  onStartConfirm,
}: {
  busy: boolean;
  confirming: boolean;
  label: string;
  onCancel: () => void;
  onConfirm: () => void;
  onStartConfirm: () => void;
}) => {
  if (confirming) {
    return (
      <span class="atv-people-inline-confirm">
        <button
          aria-busy={busy}
          class="atv-people-pill-btn is-danger-solid is-compact atv-busy-btn"
          disabled={busy}
          onClick={onConfirm}
          type="button"
        >
          <BusyButtonContent busy={busy} busyLabel="正在删除">
            确认删除
          </BusyButtonContent>
        </button>
        <button
          class="atv-people-pill-btn is-ghost is-compact"
          disabled={busy}
          onClick={onCancel}
          type="button"
        >
          取消
        </button>
      </span>
    );
  }

  return (
    <button
      aria-label={label}
      class="atv-social-action atv-people-delete-action"
      disabled={busy}
      onClick={onStartConfirm}
      type="button"
    >
      <IconTrash />
    </button>
  );
};

export {
  IconReshareArrows,
  InlineComposerForm,
  InlineDeleteConfirm,
  PeopleAvatar,
  PeopleNoticeToast,
  runWithAuthGate,
  toErrorMessage,
  usePeopleNotice,
};
export type { NoticeState };
