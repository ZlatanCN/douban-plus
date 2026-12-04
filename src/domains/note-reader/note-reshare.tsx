/* eslint-disable jsx-a11y/no-noninteractive-element-interactions -- Native details toggle and key events drive the disclosure. */
import { useId, useRef, useState } from "preact/hooks";

import { IconClose, IconReshareArrows } from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";

import { MAX_RESHARE_LENGTH } from "./note-api";

type NoteReshareProps = {
  count: number;
  onReshare: (text: string) => Promise<void>;
};

const NoteReshare = ({ count, onReshare }: NoteReshareProps) => {
  const titleId = useId();
  const trigger = useRef<HTMLElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const label = `转发日记（${count}）`;

  const reset = (): void => {
    setDraft("");
    setError("");
  };

  const closePanel = (): void => {
    if (details.current) {
      // eslint-disable-next-line react/immutability -- Closing the native disclosure is how this panel dismisses.
      details.current.open = false;
      reset();
      trigger.current?.focus();
    }
  };

  const handleSubmit = async (): Promise<void> => {
    if (saving) {
      return;
    }
    setSaving(true);
    setError("");
    try {
      await onReshare(draft);
      closePanel();
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : "转发失败，请重试");
    }
    setSaving(false);
  };

  return (
    <details
      class="atv-discussion-collections"
      onKeyDown={(event) => {
        if (event.key === "Escape" && details.current?.open) {
          event.stopPropagation();
          if (!saving) {
            closePanel();
          }
        }
      }}
      onToggle={(event) => {
        if (!event.currentTarget.open) {
          reset();
        }
      }}
      ref={details}
    >
      <summary
        aria-label={label}
        class="atv-social-action atv-discussion-like"
        onClick={(event) => {
          if (saving) {
            event.preventDefault();
          }
        }}
        ref={trigger}
        title={label}
      >
        <IconReshareArrows height="15" width="15" />
        <span aria-hidden="true" class="atv-social-action-count">
          {count}
        </span>
      </summary>
      <section
        aria-labelledby={titleId}
        class="atv-discussion-collection-panel"
      >
        <header class="atv-discussion-collection-heading">
          <span class="atv-discussion-collection-mark">
            <IconReshareArrows height="15" width="15" />
          </span>
          <h3 id={titleId}>转发日记</h3>
          <button
            aria-label="关闭转发面板"
            class="atv-discussion-collection-close"
            disabled={saving}
            onClick={closePanel}
            type="button"
          >
            <IconClose size={15} />
          </button>
        </header>
        <div class="atv-discussion-collection-body">
          <textarea
            aria-label="转发附言（选填）"
            class="atv-discussion-collection-input"
            disabled={saving}
            maxLength={MAX_RESHARE_LENGTH}
            onInput={(event) => setDraft(event.currentTarget.value)}
            placeholder="顺便说点什么（选填）"
            rows={3}
            value={draft}
          />
          <div class="atv-note-reshare-count">
            {draft.length}/{MAX_RESHARE_LENGTH}
          </div>
          {error ? (
            <output class="atv-discussion-collection-error">{error}</output>
          ) : null}
        </div>
        <footer class="atv-discussion-collection-buttons">
          <button
            class="atv-discussion-collection-secondary"
            disabled={saving}
            onClick={closePanel}
            type="button"
          >
            取消
          </button>
          <button
            aria-busy={saving}
            class="atv-discussion-collection-primary atv-busy-btn"
            disabled={saving}
            onClick={handleSubmit}
            type="button"
          >
            <BusyButtonContent busy={saving} busyLabel="正在转发日记">
              转发
            </BusyButtonContent>
          </button>
        </footer>
      </section>
    </details>
  );
};

export { NoteReshare };
