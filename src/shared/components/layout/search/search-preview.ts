import { gmGetResponse } from "@/shared/utils/request";

import type { SearchSuggestion } from "./search-suggestions-api";

type SearchPreview = {
  credits: string[];
  genres: string[];
  rating: number | null;
  summary: string;
};

const previews = new Map<string, SearchPreview>();

const text = (node: Element | null): string =>
  node?.textContent?.trim().replaceAll(/\s+/gu, " ") ?? "";

const names = (doc: Document, selector: string, count: number): string[] =>
  [...doc.querySelectorAll(selector)].map(text).filter(Boolean).slice(0, count);

const parseSearchPreview = (
  doc: Document,
  kind: SearchSuggestion["kind"]
): SearchPreview => {
  if (kind === "celebrity") {
    return {
      credits: names(
        doc,
        ".subject-creations .creation > a[title]:not(.img_wrap), #movie .info a.name",
        3
      ),
      genres: [],
      rating: null,
      summary:
        text(doc.querySelector(".subject-intro p")) ||
        text(doc.querySelector(".subject-intro .content")) ||
        text(doc.querySelector("#intro .all")) ||
        text(doc.querySelector("#intro .bd")),
    };
  }

  const rating = Number(
    text(doc.querySelector('strong[property="v:average"], strong.rating_num'))
  );
  return {
    credits: [
      ...names(
        doc,
        '#info [rel="v:directedBy"], #info [property="v:directedBy"], #info > span:first-child .attrs a',
        1
      ),
      ...names(doc, '#info [rel="v:starring"]', 2),
    ],
    genres: names(doc, '#info [property="v:genre"]', 3),
    rating: rating > 0 && rating <= 10 ? rating : null,
    summary:
      text(
        doc.querySelector("#link-report-intra .all, #link-report .all > span")
      ) || text(doc.querySelector('[property="v:summary"]')),
  };
};

const fetchSearchPreview = async (
  { destinationUrl, id, kind }: SearchSuggestion,
  signal: AbortSignal
): Promise<SearchPreview> => {
  const cached = previews.get(id);
  if (cached) {
    return cached;
  }
  const source = new URL(destinationUrl);
  const { finalUrl, responseText } = await gmGetResponse(
    `${source.origin}${source.pathname}`,
    `${source.origin}/`,
    { signal, timeoutMs: 6000 }
  );
  const final = new URL(finalUrl);
  const samePage =
    final.origin === source.origin &&
    final.pathname.replace(/\/$/u, "") === source.pathname.replace(/\/$/u, "");
  const personagePage =
    kind === "celebrity" &&
    final.origin === "https://www.douban.com" &&
    /^\/personage\/\d+\/?$/u.test(final.pathname);
  if (!(samePage || personagePage)) {
    throw new Error("Unexpected search preview page");
  }
  const doc = new DOMParser().parseFromString(responseText, "text/html");
  const preview = parseSearchPreview(doc, kind);
  if (
    preview.summary ||
    preview.credits.length ||
    preview.genres.length ||
    preview.rating
  ) {
    if (previews.size >= 48) {
      const oldest = previews.keys().next().value;
      if (oldest !== undefined) {
        previews.delete(oldest);
      }
    }
    previews.set(id, preview);
  }
  return preview;
};

export { fetchSearchPreview };
export type { SearchPreview };
