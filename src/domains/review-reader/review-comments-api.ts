import {
  canAddRexxarComment,
  fetchRexxarCommentPage,
  fetchRexxarCommentReplies,
  submitRexxarComment,
} from "@/shared/utils/rexxar-comments";
import type {
  RexxarComment as ReviewComment,
  RexxarCommentPage as ReviewCommentPage,
  RexxarCommentReplyTarget,
  RexxarCommentTopic,
} from "@/shared/utils/rexxar-comments";

import { resolveReviewTarget } from "./review-identity";

type ReviewCommentReplyTarget = RexxarCommentReplyTarget & {
  rootCommentId: string;
};

const reviewTopic = (rid: string, reviewUrl?: string): RexxarCommentTopic => {
  const { id, pageHref } = resolveReviewTarget(rid, reviewUrl);
  return {
    id,
    kind: "review",
    pageHref,
  };
};

const fetchReviewCommentPage = (
  rid: string,
  start: number,
  reviewUrl?: string
) => fetchRexxarCommentPage(reviewTopic(rid, reviewUrl), start);

const fetchReviewCommentReplies = (
  rid: string,
  commentId: string,
  start: number,
  reviewUrl?: string
) => fetchRexxarCommentReplies(reviewTopic(rid, reviewUrl), commentId, start);

const canAddReviewComment = (rid: string, reviewUrl?: string) =>
  canAddRexxarComment(reviewTopic(rid, reviewUrl));

const submitReviewComment = (
  rid: string,
  text: string,
  syncToStatus: boolean,
  image: File | null,
  replyTo: ReviewCommentReplyTarget | null,
  reviewUrl?: string
) =>
  submitRexxarComment(
    reviewTopic(rid, reviewUrl),
    text,
    syncToStatus,
    image,
    replyTo
  );

export {
  canAddReviewComment,
  fetchReviewCommentPage,
  fetchReviewCommentReplies,
  submitReviewComment,
};
export type { ReviewComment, ReviewCommentPage, ReviewCommentReplyTarget };
