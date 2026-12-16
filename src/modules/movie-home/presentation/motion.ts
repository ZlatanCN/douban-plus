import { useEffect, useLayoutEffect, useRef } from "preact/hooks";

const useIndicator = (activeIndex: number) => {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const track = ref.current;
    const active = track?.querySelector<HTMLElement>('[data-active="true"]');
    if (!track || !active || activeIndex < 0) {
      return;
    }
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = active;
        track.style.setProperty("--indicator-x", `${offsetLeft}px`);
        track.style.setProperty("--indicator-y", `${offsetTop}px`);
        track.style.setProperty("--indicator-w", `${offsetWidth}px`);
        track.style.setProperty("--indicator-h", `${offsetHeight}px`);
      });
    };
    measure();
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    observer?.observe(track);
    observer?.observe(active);
    return () => {
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  });
  return ref;
};

const useSheen = () => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = ref.current;
    const media = window.matchMedia?.(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)"
    );
    if (!container || !media) {
      return;
    }
    const move = (event: PointerEvent) => {
      if (!media.matches || !(event.target instanceof Element)) {
        return;
      }
      const card = event.target.closest<HTMLElement>("[data-sheen]");
      if (!card) {
        return;
      }
      const rect = card.getBoundingClientRect();
      card.style.setProperty(
        "--mx",
        `${(100 * (event.clientX - rect.left)) / rect.width}%`
      );
      card.style.setProperty(
        "--my",
        `${(100 * (event.clientY - rect.top)) / rect.height}%`
      );
    };
    container.addEventListener("pointermove", move, { passive: true });
    return () => container.removeEventListener("pointermove", move);
  }, []);
  return ref;
};

const useChapterReveal = () => {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const main = ref.current;
    if (
      !main ||
      typeof IntersectionObserver === "undefined" ||
      !window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches
    ) {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        if (isIntersecting) {
          target.classList.remove("is-waiting");
          observer.unobserve(target);
        }
      }
    });
    for (const chapter of main.querySelectorAll(":scope > section")) {
      if (chapter.getBoundingClientRect().top >= window.innerHeight) {
        chapter.classList.add("is-waiting");
        observer.observe(chapter);
      }
    }
    return () => observer.disconnect();
  }, []);
  return ref;
};

export { useChapterReveal, useIndicator, useSheen };
