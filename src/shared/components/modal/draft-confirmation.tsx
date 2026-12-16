import { BusyButtonContent } from "../common/loading-spinner";

import "./draft-confirmation.css";

type DraftConfirmationProps = {
  title: string;
  hint: string;
  error?: string;
  blocked: boolean;
  discarding?: boolean;
  saving?: boolean;
  discardLabel: string;
  saveLabel?: string;
  onCancel: () => void;
  onDiscard: () => void;
  onSave?: () => void;
};

const DraftConfirmation = ({
  title,
  hint,
  error,
  blocked,
  discarding = false,
  saving = false,
  discardLabel,
  saveLabel,
  onCancel,
  onDiscard,
  onSave,
}: DraftConfirmationProps) => (
  <section aria-label="确认草稿操作" class="atv-draft-confirmation">
    <h3>{title}</h3>
    <p>{hint}</p>
    {error && <p role="alert">{error}</p>}
    <div>
      <button type="button" disabled={blocked} onClick={onCancel}>
        继续编辑
      </button>
      <button
        type="button"
        class="is-danger"
        disabled={blocked}
        onClick={onDiscard}
      >
        <BusyButtonContent busy={discarding} busyLabel="正在移除">
          {discardLabel}
        </BusyButtonContent>
      </button>
      {onSave && saveLabel && (
        <button
          type="button"
          class="is-primary"
          disabled={blocked}
          onClick={onSave}
        >
          <BusyButtonContent busy={saving} busyLabel="正在保存">
            {saveLabel}
          </BusyButtonContent>
        </button>
      )}
    </div>
  </section>
);

export { DraftConfirmation };
