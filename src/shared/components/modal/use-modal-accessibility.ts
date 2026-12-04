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
    const doc = overlayRef.current?.ownerDocument;
    if (!doc?.body) {
      return;
    }
    const previousOverflow = doc.body.style.overflow;
    // eslint-disable-next-line react/immutability -- Lock scrolling in the dialog's host document while it is open.
    doc.body.style.overflow = "hidden";
    const onKeydown = (event: KeyboardEvent): void => {
      const activeDialog = [
        ...doc.querySelectorAll('dialog[open][aria-modal="true"]'),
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
      const overlay = overlayRef.current;
      const surface = surfaceRef.current;
      if (overlay && surface) {
        trapFocus(event, overlay, surface);
      }
    };
    doc.addEventListener("keydown", onKeydown);
    requestAnimationFrame(() => surfaceRef.current?.focus());
    return () => {
      doc.removeEventListener("keydown", onKeydown);
      doc.body.style.overflow = previousOverflow;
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
