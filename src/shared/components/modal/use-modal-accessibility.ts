import { useEffect, useLayoutEffect, useRef } from "preact/hooks";

import { trapFocus } from "./focus-trap";

type ElementRef<T extends HTMLElement> = { current: T | null };

type UseModalAccessibilityOptions = {
  initialFocus?: "native";
  onClose: () => void;
  onEscape?: () => boolean;
  overlayRef: ElementRef<HTMLDialogElement>;
  surfaceRef: ElementRef<HTMLDivElement>;
};

type ModalEntry = { dismiss: () => void; overlay: HTMLDialogElement };

const documentDialogs = new WeakMap<
  Document,
  { overlays: ModalEntry[]; previousOverflow: string }
>();

const useModalAccessibility = ({
  initialFocus,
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
    const entry = {
      dismiss: () => {
        if (!escapeHandlerRef.current?.()) {
          onClose();
        }
      },
      overlay,
    };
    stack.overlays.push(entry);
    const activeEntry = () =>
      stack.overlays.findLast((item) => item.overlay.isConnected) ??
      stack.overlays.at(-1);
    const onCancel = (event: Event): void => {
      event.preventDefault();
      activeEntry()?.dismiss();
    };
    // eslint-disable-next-line react/immutability -- Lock scrolling until the last dialog closes.
    doc.body.style.overflow = "hidden";
    const onKeydown = (event: KeyboardEvent): void => {
      if (activeEntry() !== entry || event.defaultPrevented) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        entry.dismiss();
        return;
      }
      const surface = surfaceRef.current;
      if (surface) {
        trapFocus(event, overlay, surface);
      }
    };
    overlay.addEventListener("cancel", onCancel);
    doc.addEventListener("keydown", onKeydown);
    const frame = requestAnimationFrame(() => {
      if (initialFocus !== "native" && activeEntry() === entry) {
        surfaceRef.current?.focus({ preventScroll: true });
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      doc.removeEventListener("keydown", onKeydown);
      overlay.removeEventListener("cancel", onCancel);
      const entryIndex = stack.overlays.indexOf(entry);
      if (entryIndex !== -1) {
        stack.overlays.splice(entryIndex, 1);
      }
      if (stack.overlays.length === 0) {
        doc.body.style.overflow = stack.previousOverflow;
        documentDialogs.delete(doc);
      }
    };
  }, [initialFocus, onClose, overlayRef, surfaceRef]);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) {
      return;
    }
    let pressOnBackdrop = false;
    const onPointerDown = (event: PointerEvent): void => {
      pressOnBackdrop = event.target === overlay;
    };
    const onClick = (event: MouseEvent): void => {
      if (event.target === overlay && (pressOnBackdrop || event.detail === 0)) {
        onClose();
      }
      pressOnBackdrop = false;
    };
    overlay.addEventListener("pointerdown", onPointerDown);
    overlay.addEventListener("click", onClick);
    return () => {
      overlay.removeEventListener("pointerdown", onPointerDown);
      overlay.removeEventListener("click", onClick);
    };
  }, [onClose, overlayRef]);
};

export { useModalAccessibility };
