import { useLayoutEffect, useRef, useState } from "preact/hooks";

const useOptionPanel = (commitOnBlur = false) => {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [restore, setRestore] = useState(false);
  const close = () => {
    setRestore(true);
    setOpen(false);
  };
  useLayoutEffect(() => {
    const node = root.current;
    if (!open || !node) {
      if (restore) {
        trigger.current?.focus({ preventScroll: true });
      }
      setRestore(false);
      return;
    }
    const outside = (event: Event) => {
      if (!commitOnBlur && !event.composedPath().includes(node)) {
        setOpen(false);
      }
    };
    const owner = node.ownerDocument;
    node.addEventListener("cancel", close);
    owner.addEventListener("pointerdown", outside, true);
    owner.addEventListener("focusin", outside, true);
    return () => {
      node.removeEventListener("cancel", close);
      owner.removeEventListener("pointerdown", outside, true);
      owner.removeEventListener("focusin", outside, true);
    };
  }, [open, restore, commitOnBlur]);
  return {
    open,
    close,
    setOpen,
    trigger,
    panel: {
      ref: root,
      "data-discussion-option-open": open || undefined,
      onKeyDown: (event: KeyboardEvent) => {
        if (open && event.key === "Escape" && !event.isComposing) {
          event.preventDefault();
          close();
        }
      },
    },
  };
};

export { useOptionPanel };
