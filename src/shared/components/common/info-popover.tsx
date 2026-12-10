import type { ComponentChildren } from "preact";
import { useId } from "preact/hooks";

import { IconChevron, IconClose } from "./icons";

type InfoPopoverProps = {
  children: ComponentChildren;
  title: string;
  triggerLabel?: string;
  triggerText: string;
};

const InfoPopover = ({
  children,
  title,
  triggerLabel,
  triggerText,
}: InfoPopoverProps) => {
  const popoverId = useId();
  const headingId = useId();

  return (
    <>
      <button
        aria-haspopup="dialog"
        aria-label={triggerLabel}
        class="atv-info-popover-trigger"
        popovertarget={popoverId}
        type="button"
      >
        {triggerText}
        <IconChevron height="14" width="14" />
      </button>
      {/* oxlint-disable-next-line douban-plus/prefer-modal-shell -- This dialog is a light-dismiss popover. */}
      <dialog
        aria-labelledby={headingId}
        class="atv-popover-surface atv-info-popover"
        id={popoverId}
        popover="auto"
      >
        <div class="atv-info-popover-header">
          <h2 id={headingId}>{title}</h2>
          <button
            aria-label={`关闭${title}`}
            autofocus
            class="atv-popover-close"
            popovertarget={popoverId}
            popovertargetaction="hide"
            type="button"
          >
            <IconClose size={14} />
          </button>
        </div>
        <section
          aria-labelledby={headingId}
          class="atv-info-popover-body"
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Make the content scrollable with the keyboard.
          tabIndex={0}
        >
          {children}
        </section>
      </dialog>
    </>
  );
};

export { InfoPopover };
