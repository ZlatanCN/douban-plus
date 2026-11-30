import { useEffect, useRef } from "preact/hooks";

import { trapFocus } from "./focus-trap";

type ElementRef<T extends HTMLElement> = { current: T | null };

type UseModalAccessibilityOptions = {
  onClose: () => void;
  onEscape?: () => boolean;
  overlayRef: ElementRef<HTMLDialogElement>;
  surfaceRef: ElementRef<HTMLDivElement>;
};

const useModalAccessibility = ({
  onClose,
  onEscape,
  overlayRef,
  surfaceRef,
}: UseModalAccessibilityOptions): void => {
  const escapeHandlerRef = useRef(onEscape);
  useEffect(() => {
    escapeHandlerRef.current = onEscape;
  }, [onEscape]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeydown = (event: KeyboardEvent): void => {
      const activeDialog = [
        ...document.querySelectorAll('dialog[open][aria-modal="true"]'),
      ].at(-1);
      if (activeDialog && activeDialog !== overlayRef.current) {
        return;
      }
      if (event.key === "Escape") {
        if (!escapeHandlerRef.current?.()) {
          onClose();
        }
        return;
      }
      const surface = surfaceRef.current;
      if (surface) {
        trapFocus(event, surface);
      }
    };
    document.addEventListener("keydown", onKeydown);
    requestAnimationFrame(() => surfaceRef.current?.focus());
    return () => {
      document.removeEventListener("keydown", onKeydown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, overlayRef, surfaceRef]);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) {
      return;
    }
    const onClick = (event: MouseEvent): void => {
      if (event.target === overlay) {
        onClose();
      }
    };
    overlay.addEventListener("click", onClick);
    return () => overlay.removeEventListener("click", onClick);
  }, [onClose, overlayRef]);
};

export { useModalAccessibility };
