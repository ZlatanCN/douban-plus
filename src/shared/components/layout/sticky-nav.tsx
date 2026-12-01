import { useLayoutEffect, useRef } from "preact/hooks";

import { useStickyNavigation } from "@/shared/hooks/use-sticky-navigation";
import type { StickyNavigationSection } from "@/shared/hooks/use-sticky-navigation";

import { handleLayoutNavigationClick } from "./navigation-click";
import { GlobalSearch } from "./search/global-search";

type IndicatorMetrics = {
  left: number;
  width: number;
};

/**
 * Computes the offset (from the container's scroll origin) and width of the
 * currently-active jump link so a single sliding marker can be positioned
 * over it. Pure and layout-only — easy to unit test without a real browser.
 */
const computeIndicatorMetrics = (
  activeEl: HTMLElement,
  containerEl: HTMLElement
): IndicatorMetrics => {
  const containerRect = containerEl.getBoundingClientRect();
  const activeRect = activeEl.getBoundingClientRect();
  return {
    left: activeRect.left - containerRect.left + containerEl.scrollLeft,
    width: activeRect.width,
  };
};

type StickyNavProps = {
  className?: string;
  doc: Document;
  sections: readonly StickyNavigationSection[];
  title: string;
};

const StickyNav = ({
  className = "",
  doc,
  sections,
  title,
}: StickyNavProps) => {
  const {
    activeSectionId,
    changeSearchOpen,
    navRef,
    scrolling,
    searchOpen,
    visible,
  } = useStickyNavigation(doc, sections);
  const markerRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!activeSectionId) {
      return;
    }
    const nav = navRef.current;
    const marker = markerRef.current;
    if (!nav || !marker) {
      return;
    }
    const container = nav.querySelector<HTMLElement>(".atv-stickynav-jumps");
    const activeLink = nav.querySelector<HTMLElement>(
      `[data-section-id="${activeSectionId}"]`
    );
    if (!container || !activeLink) {
      return;
    }

    // Measure on the next frame so layout (fonts, widths) has settled and we
    // avoid reading layout inside the layout-effect pass (layout thrash).
    const frame = requestAnimationFrame(() => {
      const { left, width } = computeIndicatorMetrics(activeLink, container);
      marker.style.transform = `translateX(${left}px)`;
      marker.style.width = `${width}px`;
    });

    return () => {
      cancelAnimationFrame(frame);
    };
  }, [activeSectionId, navRef, sections]);

  return (
    <nav
      class={`atv-stickynav${visible ? " is-visible" : ""}${scrolling ? " is-scrolling" : ""}${className ? ` ${className}` : ""}`}
      inert={!visible}
      ref={navRef}
    >
      <div class="atv-stickynav-title">{title}</div>
      <div class="atv-stickynav-jumps">
        {sections.map((section) => (
          <a
            class={activeSectionId === section.id ? "is-active" : undefined}
            data-section-id={section.id}
            href={`#${section.id}`}
            key={section.id}
            onClick={(event) =>
              handleLayoutNavigationClick(event, doc, section.id)
            }
          >
            {section.label}
          </a>
        ))}
        <div aria-hidden="true" class="atv-stickynav-marker" ref={markerRef} />
      </div>
      <GlobalSearch
        isOpen={searchOpen}
        onOpenChange={changeSearchOpen}
        visible={visible}
      />
    </nav>
  );
};

export { StickyNav, computeIndicatorMetrics };
export type { StickyNavProps };
