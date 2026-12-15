import {
  useCallback,
  useLayoutEffect,
  useEffect,
  useRef,
  useState,
} from "preact/hooks";

import { stickyNavPreference } from "@/shared/runtime/sticky-nav-preference";
import {
  animateWithReducedMotion,
  springConfigs,
  stopMotionAnimation,
} from "@/shared/utils/springs";

type StickyNavigationSection = {
  id: string;
  label: string;
};

const REVEAL_THRESHOLD = 300;
const SCROLL_BOUNDARY_TOLERANCE = 1;

const getScrollMarginTop = (element: Element, view: Window): number => {
  const scrollMarginTop = Number(
    (view.getComputedStyle(element).scrollMarginTop ?? "").replace("px", "")
  );
  return Number.isFinite(scrollMarginTop) ? scrollMarginTop : 0;
};

const useStickyNavigation = (
  doc: Document,
  sections: readonly StickyNavigationSection[],
  loginOpen = false
) => {
  const view = doc.defaultView ?? window;
  const [activeSectionId, setActiveSectionId] = useState("");
  const [scrolledPastThreshold, setScrolledPastThreshold] = useState(
    () => view.scrollY > REVEAL_THRESHOLD
  );
  const [scrolling, setScrolling] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mode, setMode] = useState(stickyNavPreference.getMode);
  // Scroll and preference events can arrive before the open state renders.
  const searchOpenRef = useRef(false);
  const lastScrolledPastThresholdRef = useRef(scrolledPastThreshold);
  const navRef = useRef<HTMLElement | null>(null);
  const visible =
    mode === "always" || scrolledPastThreshold || searchOpen || loginOpen;

  const moveFocusOutOfNavigation = useCallback(() => {
    const nav = navRef.current;
    if (!nav || !nav.contains(doc.activeElement)) {
      return;
    }
    const focusTarget =
      doc.querySelector<HTMLElement>("#atv-douban-root") ?? doc.body;
    focusTarget.focus({ preventScroll: true });
  }, [doc]);

  const changeSearchOpen = useCallback(
    (open: boolean) => {
      searchOpenRef.current = open;
      if (
        !open &&
        stickyNavPreference.getMode() === "auto" &&
        view.scrollY <= REVEAL_THRESHOLD
      ) {
        moveFocusOutOfNavigation();
      }
      setSearchOpen(open);
    },
    [moveFocusOutOfNavigation, view]
  );

  useLayoutEffect(() => {
    if (!visible) {
      moveFocusOutOfNavigation();
    }
  }, [visible, moveFocusOutOfNavigation]);
  /* ── User visibility preference ───────────────────────── */
  useEffect(
    () =>
      stickyNavPreference.subscribe((nextMode) => {
        if (
          nextMode === "auto" &&
          view.scrollY <= REVEAL_THRESHOLD &&
          !searchOpenRef.current
        ) {
          moveFocusOutOfNavigation();
        }
        setMode(nextMode);
      }),
    [moveFocusOutOfNavigation, view]
  );

  /* ── Scroll visibility & activity ───────────────────── */
  useEffect(() => {
    let scrollTimer: number | undefined;

    const handleScroll = (): void => {
      const isPastRevealThreshold = view.scrollY > REVEAL_THRESHOLD;
      if (isPastRevealThreshold !== lastScrolledPastThresholdRef.current) {
        lastScrolledPastThresholdRef.current = isPastRevealThreshold;
        if (
          !isPastRevealThreshold &&
          stickyNavPreference.getMode() === "auto" &&
          !searchOpenRef.current
        ) {
          moveFocusOutOfNavigation();
        }
        setScrolledPastThreshold(isPastRevealThreshold);
      }

      setScrolling(true);
      view.clearTimeout(scrollTimer);
      scrollTimer = view.setTimeout(() => setScrolling(false), 150);
    };

    view.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();

    return () => {
      view.removeEventListener("scroll", handleScroll);
      view.clearTimeout(scrollTimer);
    };
  }, [moveFocusOutOfNavigation, view]);

  /* ── Spring animation on visibility change ────────────── */
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) {
      return;
    }

    const animation = animateWithReducedMotion(nav, {
      properties: visible
        ? { opacity: 1, transform: "translateY(0)" }
        : { opacity: 0, transform: "translateY(-100%)" },
      reducedMotionProperties: { opacity: visible ? 1 : 0 },
      springConfig: springConfigs.stickyNav,
    });
    return () => stopMotionAnimation(animation);
  }, [visible]);

  /* ── Section intersection tracking ──────────────────── */
  useEffect(() => {
    if (sections.length === 0) {
      setActiveSectionId("");
      return;
    }
    const elements = new Map<string, Element>();
    const scrollMargins = new Map<string, number>();
    for (const section of sections) {
      const element = doc.querySelector(`#${section.id}`);
      if (element) {
        elements.set(section.id, element);
        scrollMargins.set(section.id, getScrollMarginTop(element, view));
      }
    }
    const refreshScrollMargins = (): void => {
      for (const [id, element] of elements) {
        scrollMargins.set(id, getScrollMarginTop(element, view));
      }
    };
    let pending = false;
    let frame: number | undefined;

    const pick = (): void => {
      let activeId = sections[0]?.id ?? "";
      for (const section of sections) {
        const element = elements.get(section.id);
        if (!element) {
          continue;
        }
        const rect = element.getBoundingClientRect();
        const scrollMarginTop = scrollMargins.get(section.id) ?? 0;
        if (rect.top <= scrollMarginTop + SCROLL_BOUNDARY_TOLERANCE) {
          activeId = section.id;
        }
      }
      setActiveSectionId(activeId);
      pending = false;
      frame = undefined;
    };

    const schedulePick = (): void => {
      if (pending) {
        return;
      }
      pending = true;
      frame = view.requestAnimationFrame(pick);
    };

    const handleResize = (): void => {
      refreshScrollMargins();
      schedulePick();
    };

    const observer = new view.IntersectionObserver(schedulePick, {
      threshold: [0, 0.25, 0.5],
    });

    for (const element of elements.values()) {
      observer.observe(element);
    }
    view.addEventListener("scroll", schedulePick, { passive: true });
    view.addEventListener("resize", handleResize, { passive: true });
    pick();

    return () => {
      observer.disconnect();
      view.removeEventListener("scroll", schedulePick);
      view.removeEventListener("resize", handleResize);
      if (frame !== undefined) {
        view.cancelAnimationFrame(frame);
      }
    };
  }, [doc, sections, view]);

  return {
    activeSectionId,
    changeSearchOpen,
    navRef,
    scrolling,
    searchOpen,
    visible,
  };
};

export { useStickyNavigation };
export type { StickyNavigationSection };
