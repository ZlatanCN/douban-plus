import { useEffect, useState } from "preact/hooks";

import type { SeriesItem } from "@/modules/subject/domain";
import { extractSeries } from "@/modules/subject/extract/series";
import type { ResolvedSeriesItem } from "@/modules/subject/runtime/types";

const subjectPath = (url: string): string => {
  try {
    return new URL(url).pathname;
  } catch {
    return "";
  }
};

const resolveCurrentSeries = (
  items: SeriesItem[],
  doc: Document
): ResolvedSeriesItem[] => {
  const pathname = doc.defaultView?.location.pathname ?? doc.location.pathname;
  return items.map((item) => ({
    ...item,
    isCurrent: Boolean(item.link && subjectPath(item.link) === pathname),
  }));
};

const readSeriesRuntime = (
  initial: SeriesItem[],
  doc: Document
): ResolvedSeriesItem[] => {
  const items = doc.querySelector("#series-items .items-swiper")
    ? extractSeries(doc)
    : initial;
  return resolveCurrentSeries(items, doc);
};

const useSeriesRuntime = (
  initial: SeriesItem[],
  doc: Document
): ResolvedSeriesItem[] => {
  const [result, setResult] = useState(() => readSeriesRuntime(initial, doc));

  useEffect(() => {
    const container = doc.querySelector("#series-items");
    if (!container) {
      setResult(readSeriesRuntime(initial, doc));
      return;
    }
    const update = (): void => setResult(readSeriesRuntime(initial, doc));
    update();
    const observer = new MutationObserver(update);
    observer.observe(container, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [doc, initial]);

  return result;
};

export { useSeriesRuntime };
