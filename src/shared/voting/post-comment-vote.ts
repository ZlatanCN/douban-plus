import {
  getCk,
  gmPost,
  GmResponseUnavailableError,
} from "@/shared/utils/request";

import type { VoteOutcome } from "./vote-state";

const API_VOTE = "https://movie.douban.com/j/comment/vote";

type CommentVoteResult = VoteOutcome & {
  count?: number;
};

const postCommentVote = async (
  cid: string,
  subjectId?: string
): Promise<CommentVoteResult> => {
  const ck = getCk();
  if (!ck) {
    return { ok: false };
  }

  try {
    const text = await gmPost(
      API_VOTE,
      `id=${cid}&ck=${ck}`,
      subjectId ? `https://movie.douban.com/subject/${subjectId}/` : undefined
    );
    const data = JSON.parse(text) as { count?: unknown; r?: unknown } | null;
    if (data?.r === 0) {
      return {
        ...(typeof data.count === "number" ? { count: data.count } : {}),
        ok: true,
      };
    }
    return typeof data?.r === "number"
      ? { ok: false }
      : { ok: false, unconfirmed: true };
  } catch (error) {
    console.warn("[ATV-Douban] postCommentVote error:", error);
    return error instanceof GmResponseUnavailableError ||
      error instanceof SyntaxError
      ? { ok: false, unconfirmed: true }
      : { ok: false };
  }
};

export { postCommentVote };
export type { CommentVoteResult };
