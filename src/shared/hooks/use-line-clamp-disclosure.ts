import { useLayoutEffect, useRef, useState } from "preact/hooks";

/**
 * Measures whether a multi-line text block exceeds `previewLineCount` lines
 * and provides expand/collapse state for line-clamp disclosure controls.
 */
const useLineClampDisclosure = (textKey: string, previewLineCount: number) => {
  const measurementRef = useRef<HTMLDivElement>(null);
  const previousKeyRef = useRef(textKey);
  const [canExpand, setCanExpand] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  useLayoutEffect(() => {
    if (previousKeyRef.current !== textKey) {
      previousKeyRef.current = textKey;
      setCanExpand(false);
      setIsExpanded(false);
    }
  }, [textKey]);

  useLayoutEffect(() => {
    const measurement = measurementRef.current;
    if (!measurement || !textKey) {
      setCanExpand(false);
      setIsExpanded(false);
      return;
    }

    const measureOverflow = () => {
      const lineHeight = Number(
        window.getComputedStyle(measurement).lineHeight.replace("px", "")
      );
      const fullHeight = measurement.scrollHeight;
      const hasHiddenContent =
        Number.isFinite(lineHeight) &&
        lineHeight > 0 &&
        fullHeight > lineHeight * previewLineCount + 1;

      setCanExpand(hasHiddenContent);
      if (!hasHiddenContent) {
        setIsExpanded(false);
      }
    };

    measureOverflow();
    const frame = window.requestAnimationFrame(measureOverflow);
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measureOverflow);
    observer?.observe(measurement);

    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [previewLineCount, textKey]);

  return { canExpand, isExpanded, measurementRef, setIsExpanded };
};

export { useLineClampDisclosure };
