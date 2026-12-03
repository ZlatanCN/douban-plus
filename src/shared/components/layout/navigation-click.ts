import { isPlainPrimaryClick } from "@/shared/utils/click";

const scrollToSection = (doc: Document, sectionId: string): void => {
  const target = doc.querySelector<HTMLElement>(`#${sectionId}`);
  if (!target) {
    return;
  }

  const view = doc.defaultView ?? window;
  const prefersReducedMotion = view.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  view.history.pushState(view.history.state, "", `#${sectionId}`);
  target.scrollIntoView({
    behavior: prefersReducedMotion ? "auto" : "smooth",
    block: "start",
  });
  target.focus({ preventScroll: true });
};

const handleLayoutNavigationClick = (
  event: MouseEvent,
  doc: Document,
  sectionId: string
): void => {
  if (event.defaultPrevented || !isPlainPrimaryClick(event)) {
    return;
  }
  event.preventDefault();
  scrollToSection(doc, sectionId);
};

export { handleLayoutNavigationClick, scrollToSection };
