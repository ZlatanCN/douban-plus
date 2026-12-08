/* ── Rating / Summary Extractors ────────────────────────── */

import {
  RE_HSPACE,
  RE_NL_MULTI,
  RE_NON_DIGIT,
} from "@/modules/subject/constants";
import type { RatingInfo } from "@/modules/subject/domain";
import { $, safeText } from "@/shared/utils/dom";

const RE_CRLF = /\r\n?/gu;
const RE_LINE_EDGE_HSPACE = /^[ \t\u00A0\u3000]+|[ \t\u00A0\u3000]+$/gu;

/**
 * Extract rating score and vote count from the page.
 * Returns null when no valid score is found.
 */
const extractRating = (doc: Document): RatingInfo | null => {
  const scoreEl =
    $<HTMLElement>("strong.rating_num", doc) ||
    $<HTMLElement>('strong[property="v:average"]', doc);
  const raw = safeText(scoreEl);
  const score = raw ? Number(raw) : Number.NaN;
  if (!Number.isFinite(score) || score <= 0 || score > 10) {
    return null;
  }

  const votesEl =
    $<HTMLElement>('span[property="v:votes"]', doc) ||
    $<HTMLElement>(".rating_people span", doc);
  const count = votesEl
    ? Math.trunc(Number(safeText(votesEl).replace(RE_NON_DIGIT, ""))) || 0
    : 0;

  return { count, score };
};

const normalizeSummaryText = (text: string): string =>
  text
    .replaceAll(RE_CRLF, "\n")
    .split("\n")
    .map((line) =>
      line.replaceAll(RE_LINE_EDGE_HSPACE, "").replaceAll(RE_HSPACE, " ")
    )
    .join("\n")
    .replace(RE_NL_MULTI, "\n")
    .trim();

/**
 * Extract the movie summary / description text.
 * Returns null if no summary element exists.
 */
const extractSummary = (doc: Document): string | null => {
  const summary = $<HTMLElement>('span[property="v:summary"]', doc);
  if (!summary) {
    return null;
  }

  const txt = normalizeSummaryText(summary.textContent || "");
  return txt || null;
};

/* ── Exports ──────────────────────────────────────────── */

export { extractRating, extractSummary, normalizeSummaryText };
