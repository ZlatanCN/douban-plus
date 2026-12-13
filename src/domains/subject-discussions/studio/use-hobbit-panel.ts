import { useLayoutEffect, useRef, useState } from "preact/hooks";

const positionPanel = (
  box: HTMLElement,
  host: HTMLElement,
  anchor: HTMLElement
) => {
  const bounds =
    host.closest(".rec-form")?.getBoundingClientRect() ??
    host.getBoundingClientRect();
  const rect = anchor.getBoundingClientRect();
  const { width } = bounds;
  box.style.width = `${width}px`;
  box.style.left = `${bounds.left}px`;
  const below = window.innerHeight - rect.bottom - 18;
  const above = rect.top - 18;
  box.style.maxHeight = `${Math.min(344, Math.max(above, below))}px`;
  box.style.top = `${box.offsetHeight > below && above > below ? rect.top - box.offsetHeight - 6 : rect.bottom + 6}px`;
};

// Keep the panel inside the picker for dismissal and focus, above its scrolling body.
const usePanel = () => {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = () => {
    setOpen(false);
    root.current
      ?.querySelector<HTMLElement>("button,input")
      ?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    const box = panel.current;
    const host = root.current;
    if (!open || !box || !host) {
      return;
    }
    const doc = host.ownerDocument;
    const anchor = host.querySelector<HTMLElement>("input,button") ?? host;
    const group = host.closest<HTMLElement>(".rec-choices") ?? host;
    const place = () => positionPanel(box, host, group);
    const outside = (event: Event) => {
      if (event.target instanceof Node && !host.contains(event.target)) {
        setOpen(false);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        anchor.focus({ preventScroll: true });
      }
    };
    box.showPopover?.();
    place();
    box
      .querySelector<HTMLElement>(
        'input[type="search"],button[tabindex="0"],button[aria-pressed="true"]:not([tabindex])'
      )
      ?.focus({ preventScroll: true });
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(place);
    observer?.observe(box);
    observer?.observe(group);
    const picker = host.closest(".pop");
    if (picker) {
      observer?.observe(picker);
    }
    host.addEventListener("keydown", escape);
    doc.addEventListener("pointerdown", outside, true);
    doc.addEventListener("focusin", outside, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer?.disconnect();
      host.removeEventListener("keydown", escape);
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("focusin", outside, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);
  return { root, panel, open, setOpen, close };
};

export { usePanel };
