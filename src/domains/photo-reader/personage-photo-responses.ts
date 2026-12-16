import type {
  MediaCommentReplyTarget,
  MediaComment,
} from "@/shared/components/media-responses/types";
import {
  canAddRexxarComment,
  fetchRexxarCommentPage,
  rexxarCommentPageSize,
  submitRexxarComment,
} from "@/shared/utils/rexxar-comments";
import type {
  RexxarComment,
  RexxarCommentTopic,
} from "@/shared/utils/rexxar-comments";

import type { PhotoDetail } from "./types";

const personagePhotoTopic = (url: URL): RexxarCommentTopic | null => {
  const id = url.pathname.match(/^\/personage\/\d+\/photo\/(?<id>\d+)\/?$/u)
    ?.groups?.id;
  if (url.origin !== "https://www.douban.com" || !id) {
    return null;
  }
  const pageUrl = new URL(url);
  pageUrl.search = "";
  return { id, kind: "photo", pageHref: pageUrl.href };
};

const photoComment = (comment: RexxarComment, start: number): MediaComment => ({
  author: comment.author.name,
  authorHref: comment.author.url ?? "",
  avatarSrc: comment.author.avatar ?? "",
  content: comment.text,
  id: comment.id,
  replies: comment.reference
    ? [
        {
          author: comment.reference.author,
          authorHref: "",
          content: comment.reference.text,
        },
      ]
    : [],
  start,
  time: comment.createdAt,
});

const loadPersonagePhotoResponses = async (
  detail: PhotoDetail,
  topic: RexxarCommentTopic,
  pageUrl: URL
): Promise<PhotoDetail> => {
  const start = Number(pageUrl.searchParams.get("start")) || 0;
  const [page, canComment] = await Promise.all([
    fetchRexxarCommentPage(topic, start),
    canAddRexxarComment(topic).catch(() => false),
  ]);
  const nextPage = new URL(topic.pageHref);
  nextPage.searchParams.set("start", String(page.nextStart));
  return {
    ...detail,
    commentForm: canComment
      ? { kind: "rexxar", pageHref: topic.pageHref }
      : null,
    comments: page.comments.flatMap((comment) =>
      [comment, ...comment.replies].map((item) => photoComment(item, start))
    ),
    pagination: {
      lastPageHref: pageUrl.href,
      nextPageHref:
        page.nextStart > start && page.nextStart < page.total
          ? nextPage.href
          : "",
      pageCount: Math.max(1, Math.ceil(page.total / rexxarCommentPageSize)),
      pageNumber: Math.floor(start / rexxarCommentPageSize) + 1,
      totalComments: page.total,
    },
  };
};

const submitPersonagePhotoResponse = async (
  doc: Document,
  detail: PhotoDetail,
  topic: RexxarCommentTopic,
  text: string,
  syncToStatus: boolean,
  replyTo: MediaCommentReplyTarget | null
): Promise<PhotoDetail> => {
  const response = await submitRexxarComment(
    topic,
    text,
    syncToStatus,
    null,
    replyTo
      ? {
          author: replyTo.author,
          commentId: replyTo.cid,
          text: replyTo.content,
        }
      : null,
    doc
  );
  if (!response) {
    const refreshed = await loadPersonagePhotoResponses(
      detail,
      topic,
      new URL(topic.pageHref)
    );
    return refreshed;
  }

  return {
    ...detail,
    comments: [
      ...detail.comments.filter(({ id }) => id !== response.id),
      photoComment(response, 0),
    ],
    pagination: {
      ...detail.pagination,
      totalComments:
        (detail.pagination.totalComments ?? detail.comments.length) +
        Number(!replyTo),
    },
  };
};

export {
  loadPersonagePhotoResponses,
  personagePhotoTopic,
  submitPersonagePhotoResponse,
};
