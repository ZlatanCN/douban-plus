/* ── Series Extractor ──────────────────────────────────── */
/* "同系列作品" carousel from #series-items section.       */

import type { SeriesItem } from "@/modules/subject/domain";
import { $, $$, safeText } from "@/shared/utils/dom";

const extractSeries = (doc: Document): SeriesItem[] => {
  const container = $("#series-items .items-swiper", doc);
  if (!container) {
    return [];
  }

  const seen = new Set<string>();
  const items = $$<HTMLElement>(".items-swiper-item", container);
  const out: SeriesItem[] = [];

  for (const el of items) {
    if (el.closest(".swiper-slide-duplicate")) {
      continue;
    }
    const linkEl = $<HTMLAnchorElement>(".items-swiper-item-pic a", el);
    const imgEl = $<HTMLImageElement>(".items-swiper-item-pic a img", el);
    const titleEl = $<HTMLAnchorElement>(".items-swiper-item-title a", el);
    const ratingEl = $<HTMLElement>(".items-swiper-item-rating", el);
    const link = linkEl ? linkEl.href : "";
    if (!link || seen.has(link)) {
      continue;
    }
    seen.add(link);
    out.push({
      link,
      poster: imgEl ? imgEl.src || imgEl.dataset.src || "" : "",
      rating: safeText(ratingEl),
      title: safeText(titleEl),
    });
  }

  return out;
};

export { extractSeries };
