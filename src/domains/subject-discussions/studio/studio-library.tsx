import { useLayoutEffect, useRef } from "preact/hooks";

import { IconRefresh } from "@/domains/review-compose/studio-icons";
import {
  IconAlertCircle,
  IconCheck,
  IconClose,
  IconPencil,
  IconPlus,
  IconTrash,
} from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";

const LibraryHeader = ({
  title,
  count,
  createLabel,
  onCreate,
  onClose,
  busy,
  creating,
}: {
  title: string;
  count?: number | undefined;
  createLabel: string;
  onCreate: () => void;
  onClose: () => void;
  busy: boolean;
  creating?: boolean;
}) => (
  <div class="atv-library-head">
    <strong class="atv-rc-popover-title">{title}</strong>
    {count !== undefined && count > 0 && <span>{count}</span>}
    <button
      class="atv-rc-icon-btn atv-busy-btn"
      type="button"
      aria-label={createLabel}
      title={createLabel}
      onClick={onCreate}
      disabled={busy}
      aria-busy={!!creating}
    >
      <BusyButtonContent busy={!!creating} busyLabel={createLabel}>
        <IconPlus width="17" height="17" />
      </BusyButtonContent>
    </button>
    <button
      class="atv-rc-icon-btn"
      type="button"
      aria-label={`关闭${title}`}
      onClick={onClose}
    >
      <IconClose width="15" height="15" />
    </button>
  </div>
);

const LibraryIcon = ({ kind }: { kind: "draft" | "local" | "anthology" }) =>
  kind === "anthology" ? (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.6"
      stroke-linejoin="round"
      width="20"
      height="20"
    >
      <path d="M3 7V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7ZM3 10h18" />
    </svg>
  ) : (
    <IconPencil width="18" height="18" />
  );

const LibraryState = ({
  kind,
  phase,
  onRetry,
  message,
}: {
  kind: "draft" | "anthology";
  phase: "empty" | "loading" | "error";
  onRetry: () => void;
  message?: string;
}) => {
  if (phase === "loading") {
    return (
      <output
        class="atv-library-skeleton"

        aria-label={kind === "draft" ? "正在读取草稿" : "正在读取文集"}
      >
        {[0, 1, 2].map((i) => (
          <div key={i}>
            <i class="atv-skeleton-block" />
            <span class="atv-skeleton-block" />
          </div>
        ))}
      </output>
    );
  }
  const failed = phase === "error";
  const draft = kind === "draft";
  const empty = draft ? "暂无豆瓣草稿" : "暂无文集";
  const failure = message || (draft ? "获取豆瓣草稿失败" : "获取文集失败");
  return (
    <div class="atv-library-state" role={failed ? "alert" : "status"}>
      <div class="atv-library-art">
        {failed ? (
          <IconAlertCircle width="20" height="20" />
        ) : (
          <LibraryIcon kind={kind} />
        )}
      </div>
      <strong>{failed ? failure : empty}</strong>
      {failed ? (
        <button
          type="button"
          class="atv-rc-icon-btn is-surface"
          aria-label="重试"
          title="重试"
          onClick={onRetry}
        >
          <IconRefresh />
        </button>
      ) : (
        <small>
          {draft
            ? "写好标题或正文后，点右上角的加号保存"
            : "点右上角的加号，创建第一个文集"}
        </small>
      )}
    </div>
  );
};

const LibraryRow = ({
  title,
  detail,
  kind,
  selected,
  disabled,
  onSelect,
  onDelete,
  deleteLabel,
  busy,
  cover,
}: {
  title: string;
  detail: string;
  kind: "draft" | "local" | "anthology";
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
  onDelete?: (() => void) | undefined;
  deleteLabel?: string | undefined;
  busy: boolean;
  cover?: string | undefined;
}) => (
  <div class="atv-library-row">
    <button
      class="atv-library-select atv-busy-btn"
      aria-busy={busy}
      type="button"
      disabled={disabled || busy}
      aria-current={selected}
      aria-label={title}
      onClick={onSelect}
    >
      <span class="atv-library-art">
        <BusyButtonContent busy={busy} busyLabel="读取草稿正文">
          {cover ? (
            <SafeImage
              src={cover}
              alt=""
              fallback={<LibraryIcon kind={kind} />}
            />
          ) : (
            <LibraryIcon kind={kind} />
          )}
        </BusyButtonContent>
      </span>
      <span class="atv-library-copy">
        <span>{title}</span>
        {detail && <small>{detail}</small>}
      </span>
      {selected && <IconCheck width="16" height="16" />}
    </button>
    {onDelete && (
      <button
        class="atv-rc-icon-btn is-danger"
        aria-label={deleteLabel}
        title={deleteLabel}
        disabled={busy}
        type="button"
        onClick={onDelete}
      >
        <IconTrash size={15} />
      </button>
    )}
  </div>
);

const LibraryConfirm = ({
  title,
  message,
  confirmLabel,
  danger,
  busy,
  error,
  onCancel,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  danger: boolean;
  busy: boolean;
  error: string;
  onCancel: () => void;
  onConfirm: () => void;
}) => {
  const cancel = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => cancel.current?.focus({ preventScroll: true }), []);
  return (
    <div class="atv-library-confirm">
      <strong>{title}</strong>
      <span>{message}</span>
      {error && (
        <span role="alert" class="atv-rc-submodal-err">
          {error}
        </span>
      )}
      <div class="atv-discussion-collection-buttons">
        <button
          ref={cancel}
          type="button"
          class="atv-discussion-collection-secondary"
          disabled={busy}
          onClick={onCancel}
        >
          取消
        </button>
        <button
          type="button"
          class={`atv-discussion-collection-primary atv-busy-btn${danger ? " is-danger" : ""}`}
          disabled={busy}
          aria-busy={busy}
          onClick={onConfirm}
        >
          <BusyButtonContent busy={busy} busyLabel={confirmLabel}>
            {confirmLabel}
          </BusyButtonContent>
        </button>
      </div>
    </div>
  );
};

export { LibraryConfirm, LibraryHeader, LibraryRow, LibraryState };
