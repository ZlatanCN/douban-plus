import { useMemo } from "preact/hooks";

import { useRexxarComments } from "@/shared/components/media-responses/use-rexxar-comments";
import type { RexxarCommentsController } from "@/shared/components/media-responses/use-rexxar-comments";

import { resolveReviewTarget } from "./review-identity";

type ReviewCommentsController = RexxarCommentsController;

const useReviewComments = (
  rid: string,
  isAuthenticated: boolean,
  reviewUrl?: string
): ReviewCommentsController => {
  const topic = useMemo(() => {
    const { id, pageHref } = resolveReviewTarget(rid, reviewUrl);
    return { id, kind: "review" as const, pageHref };
  }, [reviewUrl, rid]);

  return useRexxarComments(topic, isAuthenticated, {
    noun: "评论",
    subjectNoun: "影评",
  });
};

export { useReviewComments };
export type { ReviewCommentsController };
