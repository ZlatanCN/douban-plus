import { useEffect, useLayoutEffect, useRef } from "preact/hooks";

import { trapFocus } from "./focus-trap";

type ElementRef<T extends HTMLElement> = { current: T | null };

type UseModalAccessibilityOptions = {
  onClose: () => void;
  onEscape?: () => boolean;
  overlayRef: ElementRef<HTMLDialogElement>;
  surfaceRef: ElementRef<HTMLDivElement>;
};

const documentDialogs = new WeakMap<
  Document,
  { overlays: HTMLDialogElement[]; previousOverflow: string }
>();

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

  useLayoutEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) {
      return;
    }
    const doc = overlay.ownerDocument;
    const stack = documentDialogs.get(doc) ?? {
      overlays: [],
      previousOverflow: doc.body.style.overflow,
    };
    documentDialogs.set(doc, stack);
    stack.overlays.push(overlay);
    // eslint-disable-next-line react/immutability -- Lock scrolling until the last dialog closes.
    doc.body.style.overflow = "hidden";
    const onKeydown = (event: KeyboardEvent): void => {
      const activeDialog =
        stack.overlays.findLast((dialog) => dialog.isConnected) ??
        stack.overlays.at(-1);
      if (activeDialog !== overlay || event.defaultPrevented) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        if (!escapeHandlerRef.current?.()) {
          onClose();
        }
        return;
      }
      const surface = surfaceRef.current;
      if (surface) {
        trapFocus(event, overlay, surface);
      }
    };
    doc.addEventListener("keydown", onKeydown);
    const frame = requestAnimationFrame(() => {
      if (stack.overlays.at(-1) === overlay) {
        surfaceRef.current?.focus();
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      doc.removeEventListener("keydown", onKeydown);
      stack.overlays.splice(stack.overlays.indexOf(overlay), 1);
      if (stack.overlays.length === 0) {
        doc.body.style.overflow = stack.previousOverflow;
        documentDialogs.delete(doc);
      }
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
