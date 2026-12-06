/* eslint-disable jsx-a11y/no-noninteractive-element-interactions -- Native details toggle and key events drive the disclosure. */
import { useId, useRef } from "preact/hooks";

import { IconClose, IconReshareArrows } from "@/shared/components/common/icons";
import {
  ShareComposer,
  useShareComposer,
} from "@/shared/components/common/share-composer";

type NoteReshareProps = {
  count: number;
  onReshare: (text: string) => Promise<void>;
};

const NoteReshare = ({ count, onReshare }: NoteReshareProps) => {
  const titleId = useId();
  const trigger = useRef<HTMLElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  const composer = useShareComposer();
  const { reset, saving } = composer;
  const label = `转发日记（${count}）`;

  const closePanel = (): void => {
    if (details.current) {
      // eslint-disable-next-line react/immutability -- Closing the native disclosure is how this panel dismisses.
      details.current.open = false;
      reset();
      trigger.current?.focus();
    }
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
        <ShareComposer
          action="转发"
          composer={composer}
          objectLabel="日记"
          onCancel={closePanel}
          onShare={onReshare}
        />
      </section>
    </details>
  );
};

export { NoteReshare };
