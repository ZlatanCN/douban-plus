import type {
  MediaComment,
  MediaResponseData,
} from "@/shared/components/media-responses/types";
import {
  canAddRexxarComment,
  fetchRexxarCommentPage,
} from "@/shared/utils/rexxar-comments";
import type {
  RexxarComment,
  RexxarCommentTopic,
} from "@/shared/utils/rexxar-comments";

const modernDiscussionTopic = (url: URL): RexxarCommentTopic | null => {
  const id = url.pathname.match(/^\/topic\/(?<id>\d+)\/?$/u)?.groups?.id;
  return url.origin === "https://www.douban.com" && id
    ? { id, kind: "group/topic", pageHref: url.href }
    : null;
};

const toMediaComment = (
  comment: RexxarComment,
  start: number
): MediaComment => ({
  author: comment.author.name,
  authorHref: comment.author.url ?? "",
  avatarSrc: comment.author.avatar ?? "",
  content: comment.text,
  id: comment.id,
  ...(comment.images?.length ? { images: comment.images } : {}),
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
  ...(comment.likes === undefined
    ? {}
    : { vote: { count: comment.likes, liked: comment.liked ?? false } }),
});

const readModernDiscussionResponses = async (
  topic: RexxarCommentTopic,
  signal?: AbortSignal
): Promise<MediaResponseData> => {
  const url = new URL(topic.pageHref);
  const start = Number(url.searchParams.get("start")) || 0;
  const [page, allow] = await Promise.all([
    fetchRexxarCommentPage(topic, start, signal),
    canAddRexxarComment(topic, signal).catch(() => false),
  ]);
  const next = new URL(url);
  next.searchParams.set("start", String(page.nextStart));
  return {
    commentForm: allow ? { kind: "rexxar", pageHref: topic.pageHref } : null,
    comments: page.comments.map((comment) => toMediaComment(comment, start)),
    loginHref: "",
    pageHref: topic.pageHref,
    pagination: {
      lastPageHref: "",
      nextPageHref:
        page.nextStart > start && page.nextStart < page.total ? next.href : "",
      pageCount: 0,
      pageNumber: 0,
      totalComments: page.total,
    },
  };
};

export { modernDiscussionTopic, readModernDiscussionResponses, toMediaComment };
