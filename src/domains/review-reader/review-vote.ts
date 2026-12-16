import {
  getCk,
  gmPost,
  GmResponseUnavailableError,
} from "@/shared/utils/request";

import type { ReviewVoteCallback } from "./domain";
import { resolveReviewTarget } from "./review-identity";

const postReviewVote = async (
  subjectId: string,
  rid: string,
  type: "useful" | "useless",
  reviewUrl?: string
): ReturnType<ReviewVoteCallback> => {
  const ck = getCk();
  if (!ck) {
    return { ok: false };
  }
  const target = resolveReviewTarget(rid, reviewUrl);
  const referer = subjectId
    ? `${target.origin}/subject/${encodeURIComponent(subjectId)}/`
    : target.pageHref;
  try {
    const text = await gmPost(
      `${target.origin}/j/review/${encodeURIComponent(target.id)}/${type}`,
      `ck=${ck}`,
      referer,
      { "x-csrf-token": `${ck} ck` }
    );
    const data = JSON.parse(text) as {
      r?: unknown;
      useful_count?: unknown;
      useless_count?: unknown;
    } | null;
    if (typeof data?.r !== "number") {
      return { ok: false, unconfirmed: true };
    }
    return data.r === 0
      ? {
          ok: true,
          ...(typeof data.useful_count === "number"
            ? { usefulCount: data.useful_count }
            : {}),
          ...(typeof data.useless_count === "number"
            ? { uselessCount: data.useless_count }
            : {}),
        }
      : { ok: false };
  } catch (error) {
    return error instanceof GmResponseUnavailableError ||
      error instanceof SyntaxError
      ? { ok: false, unconfirmed: true }
      : { ok: false };
  }
};
export { postReviewVote };
