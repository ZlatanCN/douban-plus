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

import { reviewNumericId } from "./review-identity";

type ReviewCommentReplyTarget = RexxarCommentReplyTarget & {
  rootCommentId: string;
};

const reviewTopic = (rid: string): RexxarCommentTopic => {
  const id = reviewNumericId(rid);
  return {
    id,
    kind: "review",
    pageHref: `https://movie.douban.com/review/${id}/`,
  };
};

const fetchReviewCommentPage = (rid: string, start: number) =>
  fetchRexxarCommentPage(reviewTopic(rid), start);

const fetchReviewCommentReplies = (
  rid: string,
  commentId: string,
  start: number
) => fetchRexxarCommentReplies(reviewTopic(rid), commentId, start);

const canAddReviewComment = (rid: string) =>
  canAddRexxarComment(reviewTopic(rid));

const submitReviewComment = (
  rid: string,
  text: string,
  syncToStatus: boolean,
  image: File | null,
  replyTo: ReviewCommentReplyTarget | null
) => submitRexxarComment(reviewTopic(rid), text, syncToStatus, image, replyTo);

export {
  canAddReviewComment,
  fetchReviewCommentPage,
  fetchReviewCommentReplies,
  submitReviewComment,
};
export type { ReviewComment, ReviewCommentPage, ReviewCommentReplyTarget };
