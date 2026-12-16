/* ── Display Title ─────────────────────────────────────── */
/* The season belongs to a show's name, not to a separate     */
/* line: "风骚律师" + "第三季" reads as "风骚律师 第三季".      */

import type { TitleInfo } from "./domain";

type TitleParts = Pick<TitleInfo, "full" | "primary" | "seasonLabel">;

const displayTitle = (title: TitleParts): string => {
  const { full, primary, seasonLabel } = title;
  if (!(seasonLabel && primary)) {
    return primary || full;
  }
  if (primary.endsWith(seasonLabel)) {
    return primary;
  }
  return `${primary} ${seasonLabel}`;
};

export { displayTitle };
