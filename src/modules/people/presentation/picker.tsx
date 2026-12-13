import type { ComponentChildren } from "preact";
import { useCallback, useId, useLayoutEffect, useRef } from "preact/hooks";

import { IconClose } from "@/shared/components/common/icons";

import "@/shared/styles/popover.css";
import "./picker.css";

type PickerProps = {
  title: string;
  count: string;
  anchor: HTMLButtonElement;
  close: () => void;
  children: ComponentChildren;
};

const Picker = ({ title, count, anchor, close, children }: PickerProps) => {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const dismiss = useCallback(() => {
    close();
    anchor.focus({ preventScroll: true });
  }, [anchor, close]);
  useLayoutEffect(() => {
    const panel = ref.current;
    const doc = anchor.ownerDocument;
    const view = doc.defaultView;
    if (!panel || !view) {
      return;
    }
    panel.showPopover();
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      const above = rect.top - 20;
      const below = view.innerHeight - rect.bottom - 20;
      const up = below < Math.min(420, panel.scrollHeight + 2) && above > below;
      panel.style.maxHeight = `${Math.min(420, Math.max(0, up ? above : below))}px`;
      panel.style.left = `${Math.max(12, Math.min(rect.right, view.innerWidth - 12) - panel.offsetWidth)}px`;
      panel.style.top = `${up ? rect.top - panel.offsetHeight - 8 : rect.bottom + 8}px`;
    };
    const outside = (event: Event) => {
      const path = event.composedPath();
      if (!path.includes(panel) && !path.includes(anchor)) {
        close();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    };
    position();
    panel.querySelector("input")?.focus({ preventScroll: true });
    const observer = new ResizeObserver(position);
    observer.observe(panel);
    observer.observe(anchor);
    doc.addEventListener("pointerdown", outside, true);
    doc.addEventListener("focusin", outside, true);
    doc.addEventListener("keydown", escape, true);
    view.addEventListener("resize", position);
    doc.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("focusin", outside, true);
      doc.removeEventListener("keydown", escape, true);
      view.removeEventListener("resize", position);
      doc.removeEventListener("scroll", position, true);
    };
  }, [anchor, close, dismiss]);
  return (
    // oxlint-disable-next-line douban-plus/prefer-modal-shell -- Anchored non-modal popover, like InfoPopover.
    <dialog
      ref={ref}
      popover="manual"
      aria-labelledby={heading}
      class="atv-popover-surface atv-info-popover atv-people-picker"
    >
      <div class="atv-info-popover-header">
        <h2 id={heading}>{title}</h2>
        <small aria-live="polite">{count}</small>
        <button
          type="button"
          class="atv-popover-close"
          aria-label={`收起${title}`}
          onClick={dismiss}
        >
          <IconClose size={14} />
        </button>
      </div>
      <div class="atv-people-picker-body">{children}</div>
    </dialog>
  );
};

export { Picker };
