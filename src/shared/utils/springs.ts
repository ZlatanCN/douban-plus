/* ── Spring Parameter Constants & Reduced‑Motion Utility ── */
/* Single source of truth for all Apple‑style spring params.  */

import { animate } from "motion";

/* ── Spring Configs ──────────────────────────────────── */

const springConfigs = {
  contentEntrance: { damping: 28, stiffness: 300, type: "spring" as const },
  modalBackdrop: { bounce: 0, duration: 0.28, type: "spring" as const },
  modalSurface: { bounce: 0, duration: 0.24, type: "spring" as const },
  photoFrame: { bounce: 0, duration: 0.34, type: "spring" as const },
  ratingEntrance: { bounce: 0, duration: 0.3, type: "spring" as const },
  reviewBodyEntrance: { bounce: 0, duration: 0.3, type: "spring" as const },
  stickyNav: { bounce: 0, duration: 0.3, type: "spring" as const },
  summaryEntrance: { bounce: 0, duration: 0.3, type: "spring" as const },
};

type SpringConfig = (typeof springConfigs)[keyof typeof springConfigs];
type MotionSpringConfig = SpringConfig & { velocity?: number };

const ignoreAnimationCancellation = (error: unknown): void => {
  if (
    error &&
    typeof error === "object" &&
    Reflect.get(error, "name") === "AbortError"
  ) {
    return;
  }
  throw error;
};

/* ── Reduced‑Motion Utility ──────────────────────────── */

const animateWithReducedMotion = (
  element: Element,
  options: {
    properties: Record<string, string | number | (string | number)[]>;
    reducedMotionProperties?: Record<
      string,
      string | number | (string | number)[]
    >;
    springConfig?: MotionSpringConfig;
  }
) => {
  const prefersReduced = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  if (prefersReduced) {
    return animate(
      element,
      options.reducedMotionProperties ?? options.properties,
      { duration: 0.2 }
    );
  }

  return animate(
    element,
    options.properties,
    options.springConfig ?? springConfigs.contentEntrance
  );
};

const stopMotionAnimation = (
  animation: ReturnType<typeof animateWithReducedMotion>
): void => {
  void animation.finished.catch(ignoreAnimationCancellation);
  animation.stop();
};

/** Standard one-shot entrance animation: fade in + slide up 4px. */
const playEntrance = (element: Element, springConfig: SpringConfig) =>
  animateWithReducedMotion(element, {
    properties: {
      opacity: [0, 1],
      transform: ["translateY(4px)", "translateY(0)"],
    },
    reducedMotionProperties: { opacity: [0, 1] },
    springConfig,
  });

export {
  animateWithReducedMotion,
  playEntrance,
  springConfigs,
  stopMotionAnimation,
  type SpringConfig,
};
