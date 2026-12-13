import type { ComponentChildren } from "preact";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "preact/hooks";

import {
  animateWithReducedMotion,
  springConfigs,
  stopMotionAnimation,
} from "@/shared/utils/springs";

import {
  EXITING_SURFACE_TRANSFORM,
  finishClosingAnimation,
  prefersReducedMotion,
  reducedMotionQuery,
} from "./modal-animation";
import type { ModalAnimation } from "./modal-animation";
import { ModalCloseContext } from "./modal-close-context";
import { useModalSession } from "./modal-session";
import { useModalAccessibility } from "./use-modal-accessibility";

type ModalPhase = "open" | "closing";
type SurfaceMotion = "drawer" | "fade" | "scale";

const surfaceTransform = (motion: SurfaceMotion, opening: boolean): string => {
  if (motion === "fade") {
    return "none";
  }
  return opening ? "scale(1) translateY(0)" : EXITING_SURFACE_TRANSFORM;
};

type ModalShellProps = {
  ariaDescribedBy?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  children: ComponentChildren;
  className: string;
  id: string;
  onClose: () => void;
  preventClose?: boolean;
  focusSurface?: boolean;
  onEscape?: () => boolean;
  onRequestClose?: () => boolean;
  overlayContent?: ComponentChildren;
  surfaceMotion?: SurfaceMotion;
  surfaceClassName: string;
  surfaceInert?: boolean;
};

const ModalShell = ({
  ariaDescribedBy,
  ariaLabel,
  ariaLabelledBy,
  children,
  className,
  id,
  focusSurface,
  onClose,
  preventClose,
  onEscape,
  onRequestClose,
  overlayContent,
  surfaceMotion = "scale",
  surfaceClassName,
  surfaceInert,
}: ModalShellProps) => {
  const overlayRef = useRef<HTMLDialogElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const realOnCloseRef = useRef(onClose);
  const requestCloseRef = useRef(onRequestClose);
  const preventCloseRef = useRef(preventClose);
  const [phase, setPhase] = useState<ModalPhase>("open");
  const [reducedMotion, setReducedMotion] = useState(prefersReducedMotion);
  const didFinishCloseRef = useRef(false);
  const animationIdRef = useRef(0);
  const animationsRef = useRef<ModalAnimation[]>([]);
  const session = useModalSession();
  const cssDrawer = surfaceMotion === "drawer";
  const previousSessionRef = useRef(session);

  useLayoutEffect(() => {
    realOnCloseRef.current = onClose;
    requestCloseRef.current = onRequestClose;
    preventCloseRef.current = preventClose;
  }, [onClose, onRequestClose, preventClose]);

  useEffect(() => {
    const mediaQuery = window.matchMedia?.(reducedMotionQuery);
    if (!mediaQuery) {
      return;
    }
    const updateReducedMotion = (): void =>
      setReducedMotion(mediaQuery.matches);
    mediaQuery.addEventListener("change", updateReducedMotion);
    return () => mediaQuery.removeEventListener("change", updateReducedMotion);
  }, []);

  const finishClose = useCallback((): void => {
    if (didFinishCloseRef.current) {
      return;
    }
    didFinishCloseRef.current = true;
    realOnCloseRef.current();
  }, []);

  const animateModal = useCallback(
    (state: "open" | "closed"): void => {
      const overlay = overlayRef.current;
      const surface = surfaceRef.current;
      if (!overlay || !surface) {
        return;
      }

      for (const animation of animationsRef.current) {
        stopMotionAnimation(animation);
      }

      const animationId = animationIdRef.current + 1;
      animationIdRef.current = animationId;
      const opening = state === "open";
      const backdropAnimation = animateWithReducedMotion(overlay, {
        properties: { opacity: opening ? 1 : 0 },
        reducedMotionProperties: { opacity: opening ? 1 : 0 },
        springConfig: springConfigs.modalBackdrop,
      });
      const surfaceAnimation = animateWithReducedMotion(surface, {
        properties: {
          opacity: opening ? 1 : 0,
          ...(surfaceMotion === "fade"
            ? {}
            : {
                transform: surfaceTransform(surfaceMotion, opening),
              }),
        },
        reducedMotionProperties: { opacity: opening ? 1 : 0 },
        springConfig: springConfigs.modalSurface,
      });
      animationsRef.current = [backdropAnimation, surfaceAnimation];

      if (!opening) {
        void finishClosingAnimation(
          animationId,
          [backdropAnimation, surfaceAnimation],
          animationIdRef,
          finishClose
        );
      }
    },
    [finishClose, surfaceMotion]
  );

  useLayoutEffect(() => {
    if (previousSessionRef.current === session) {
      return;
    }
    previousSessionRef.current = session;
    didFinishCloseRef.current = false;
    setPhase("open");
    if (!cssDrawer) {
      animateModal("open");
    }
  }, [animateModal, cssDrawer, session]);

  useLayoutEffect(() => {
    if (!cssDrawer || phase !== "closing") {
      return;
    }

    const transitions = surfaceRef.current?.getAnimations?.() ?? [];
    let current = true;
    const finishAfterTransition = async () => {
      await Promise.allSettled(transitions.map(({ finished }) => finished));
      if (current) {
        finishClose();
      }
    };
    void finishAfterTransition();
    return () => {
      current = false;
    };
  }, [cssDrawer, finishClose, phase]);

  const handleClose = useCallback((): void => {
    if (preventCloseRef.current || didFinishCloseRef.current) {
      return;
    }
    didFinishCloseRef.current = false;
    setPhase("closing");
    if (!cssDrawer) {
      animateModal("closed");
    }
  }, [animateModal, cssDrawer]);

  useEffect(() => {
    if (cssDrawer) {
      return;
    }
    const animationId = animationIdRef.current;
    const frame = requestAnimationFrame(() => {
      if (animationId === animationIdRef.current) {
        animateModal("open");
      }
    });

    return () => {
      cancelAnimationFrame(frame);
      for (const animation of animationsRef.current) {
        stopMotionAnimation(animation);
      }
    };
  }, [animateModal, cssDrawer]);

  useLayoutEffect(() => {
    const overlay = overlayRef.current;
    if (!cssDrawer || !overlay) {
      return;
    }
    if (focusSurface) {
      surfaceRef.current?.setAttribute("autofocus", "");
    }
    if (overlay.isConnected && typeof overlay.showModal === "function") {
      overlay.showModal();
    } else {
      overlay.setAttribute("open", "");
    }
  }, [cssDrawer, focusSurface]);

  const requestClose = useCallback(() => {
    if (!requestCloseRef.current?.()) {
      handleClose();
    }
  }, [handleClose]);

  useModalAccessibility({
    ...(cssDrawer ? { initialFocus: "native" } : {}),
    onClose: requestClose,
    ...(onEscape ? { onEscape } : {}),
    overlayRef,
    surfaceRef,
  });

  return (
    <ModalCloseContext.Provider value={handleClose}>
      <dialog
        aria-describedby={ariaDescribedBy}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-modal="true"
        class={className}
        data-phase={cssDrawer ? phase : undefined}
        id={id}
        open={cssDrawer ? undefined : true}
        ref={overlayRef}
        style={{
          opacity: cssDrawer ? undefined : 0,
          pointerEvents: phase === "open" ? "auto" : "none",
        }}
      >
        <div
          class={surfaceClassName}
          inert={surfaceInert}
          onClick={(event) => event.stopPropagation()}
          ref={surfaceRef}
          role="none"
          style={
            cssDrawer
              ? undefined
              : {
                  opacity: 0,
                  transform: reducedMotion
                    ? "none"
                    : surfaceTransform(surfaceMotion, false),
                }
          }
          tabindex={-1}
        >
          {children}
        </div>
        {overlayContent}
      </dialog>
    </ModalCloseContext.Provider>
  );
};

export { ModalShell };
