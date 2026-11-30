import {
  animateWithReducedMotion,
  springConfigs,
} from "@/shared/utils/springs";

const modalEndTransform = (
  from: DOMRect,
  to: DOMRect,
  direction: string
): string => {
  const x = direction === "rtl" ? from.left - to.left : from.right - to.right;
  return `translate(${x}px, ${from.top - to.top}px)`;
};

const animateModalPosition = (
  element: HTMLElement | null,
  from: DOMRect | null | undefined,
  transform: (from: DOMRect, to: DOMRect, direction: string) => string,
  reducedMotion: boolean
) => {
  if (!element) {
    return null;
  }

  element.style.transform = "";
  const to = element.getBoundingClientRect();
  if (
    reducedMotion ||
    !from?.width ||
    !from.height ||
    !to.width ||
    !to.height
  ) {
    return null;
  }

  const { direction } = getComputedStyle(element);
  return animateWithReducedMotion(element, {
    properties: {
      transform: [transform(from, to, direction), transform(to, to, direction)],
    },
    springConfig: springConfigs.photoFrame,
  });
};

const modalStartTransform = (
  from: DOMRect,
  to: DOMRect,
  direction: string
): string => {
  const x = direction === "rtl" ? from.right - to.right : from.left - to.left;
  return `translate(${x}px, ${from.top - to.top}px)`;
};

export { animateModalPosition, modalEndTransform, modalStartTransform };
