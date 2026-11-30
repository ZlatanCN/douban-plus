import { getCk, gmGet } from "@/shared/utils/request";

import { isDoubanImageUrl } from "./douban-image-url";

type RexxarComment = {
  author: {
    avatar: string | null;
    name: string;
    url: string | null;
  };
  createdAt: string;
  id: string;
  nextReplyStart: number;
  pendingReplies: RexxarComment[];
  reference: { author: string; id: string; text: string } | null;
  replies: RexxarComment[];
  repliesError?: string;
  repliesLoading?: boolean;
  text: string;
  totalReplies: number;
};

type RexxarCommentPage = {
  comments: RexxarComment[];
  nextStart: number;
  total: number;
};

type RexxarCommentReplyTarget = {
  author: string;
  commentId: string;
  text: string;
};

const rexxarCommentPageSize = 50;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isDoubanProfileUrl = (value: unknown): value is string => {
  if (typeof value !== "string") {
    return false;
  }
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "www.douban.com" &&
      !url.port &&
      !url.username &&
      !url.password &&
      /^\/people\/[^/]+\/?$/u.test(url.pathname)
    );
  } catch {
    return false;
  }
};

const nonNegativeInteger = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : fallback;

const parseCommentId = (value: unknown): string =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

const commentAuthorName = (value: unknown): string => {
  const name = isRecord(value) ? value.name : null;
  return typeof name === "string" && name.trim() ? name.trim() : "匿名用户";
};

const parseReference = (value: unknown): RexxarComment["reference"] => {
  if (!isRecord(value) || value.is_deleted === true) {
    return null;
  }
  const id = parseCommentId(value.id);
  return id
    ? {
        author: commentAuthorName(value.author),
        id,
        text: typeof value.text === "string" ? value.text : "",
      }
    : null;
};

const parseRexxarComment = (value: unknown): RexxarComment | null => {
  if (!isRecord(value)) {
    return null;
  }

  const id = parseCommentId(value.id);
  if (!id) {
    return null;
  }

  const author = isRecord(value.author) ? value.author : null;
  const rawReplies = Array.isArray(value.replies) ? value.replies : [];
  const replies = rawReplies
    .map(parseRexxarComment)
    .filter((reply): reply is RexxarComment => reply !== null);
  const totalReplies = nonNegativeInteger(value.total_replies, replies.length);
  const avatar = author?.avatar;
  const authorUrl = author?.url;

  return {
    author: {
      avatar: isDoubanImageUrl(avatar) ? avatar : null,
      name: commentAuthorName(author),
      url: isDoubanProfileUrl(authorUrl) ? authorUrl : null,
    },
    createdAt: typeof value.create_time === "string" ? value.create_time : "",
    id,
    nextReplyStart: rawReplies.length,
    pendingReplies: [],
    reference: parseReference(value.ref_comment),
    replies,
    text: typeof value.text === "string" ? value.text : "",
    totalReplies,
  };
};

const parsePayload = (body: string): unknown => {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new Error("豆瓣返回了无法识别的评论数据");
  }
};

type RexxarCommentTopic = {
  id: string;
  kind: "photo" | "review";
  pageHref: string;
};

const topicApiUrl = (topic: RexxarCommentTopic, resource: string): URL =>
  new URL(
    `https://m.douban.com/rexxar/api/v2/${topic.kind}/${encodeURIComponent(topic.id)}/${resource}`
  );

const topicQuery = (url: URL, id: string): void => {
  url.searchParams.set("resp_type", "c_dict");
  url.searchParams.set("ck", getCk());
  url.searchParams.set("topic_id", id);
};

const fetchRexxarCommentPage = async (
  topic: RexxarCommentTopic,
  start: number
): Promise<RexxarCommentPage> => {
  const url = topicApiUrl(topic, "comments");
  topicQuery(url, topic.id);
  url.searchParams.set("start", String(start));
  url.searchParams.set("count", String(rexxarCommentPageSize));
  url.searchParams.set("order_by", "time_asc");
  url.searchParams.set("nested", "1");

  const payload: unknown = parsePayload(await gmGet(url.href, topic.pageHref));
  if (!isRecord(payload) || !Array.isArray(payload.comments)) {
    throw new Error("豆瓣没有返回评论列表");
  }

  const rawComments = payload.comments;
  const comments = rawComments
    .map(parseRexxarComment)
    .filter((comment): comment is RexxarComment => comment !== null);
  return {
    comments,
    nextStart: start + rawComments.length,
    total: nonNegativeInteger(payload.total, comments.length),
  };
};

const fetchRexxarCommentReplies = async (
  topic: RexxarCommentTopic,
  commentId: string,
  start: number
): Promise<RexxarCommentPage> => {
  const url = new URL(
    `https://m.douban.com/rexxar/api/v2/${topic.kind}/comment/${encodeURIComponent(commentId)}/replies`
  );
  url.searchParams.set("resp_type", "c_dict");
  url.searchParams.set("ck", getCk());
  url.searchParams.set("start", String(start));
  url.searchParams.set("count", String(rexxarCommentPageSize));

  const payload: unknown = parsePayload(await gmGet(url.href, topic.pageHref));
  if (!isRecord(payload) || !Array.isArray(payload.replies)) {
    throw new Error("豆瓣没有返回回复列表");
  }

  const rawReplies = payload.replies;
  const replies = rawReplies
    .map(parseRexxarComment)
    .filter((reply): reply is RexxarComment => reply !== null);
  return {
    comments: replies,
    nextStart: start + rawReplies.length,
    total: nonNegativeInteger(payload.total, replies.length),
  };
};

const canAddRexxarComment = async (
  topic: RexxarCommentTopic
): Promise<boolean> => {
  const url = topicApiUrl(topic, "allow_comment");
  topicQuery(url, topic.id);
  const payload: unknown = parsePayload(await gmGet(url.href, topic.pageHref));
  return isRecord(payload) && payload.allow_comment === true;
};

const apiErrorMessage = (payload: unknown): string | null => {
  if (!isRecord(payload)) {
    return null;
  }
  const message = [payload.localized_message, payload.msg, payload.message]
    .find(
      (value): value is string =>
        typeof value === "string" && value.trim().length > 0
    )
    ?.trim();
  const code = payload.code ?? payload.r;
  const hasErrorCode =
    (typeof code === "number" && code !== 0 && code !== 200) ||
    (typeof code === "string" && code !== "0" && code !== "200");
  if (payload.success === false || payload.status === "error" || hasErrorCode) {
    return message || "评论没有发送成功，请稍后重试";
  }
  return null;
};

const submittedCommentFromPayload = (
  payload: unknown
): RexxarComment | null => {
  let commentPayload = payload;
  if (isRecord(payload)) {
    if (isRecord(payload.comment)) {
      commentPayload = payload.comment;
    } else if (isRecord(payload.data) && isRecord(payload.data.comment)) {
      commentPayload = payload.data.comment;
    }
  }
  return parseRexxarComment(commentPayload);
};

const submitRexxarComment = async (
  topic: RexxarCommentTopic,
  text: string,
  syncToStatus: boolean,
  image: File | null,
  replyTo: RexxarCommentReplyTarget | null,
  doc = document
): Promise<RexxarComment | null> => {
  const pageWindow = doc.defaultView;
  const FormDataConstructor = pageWindow?.FormData ?? FormData;
  const body = new FormDataConstructor();
  body.set("resp_type", "c_dict");
  body.set("ck", getCk());
  body.set("text", text);
  if (syncToStatus) {
    body.set("sync_to_status", "1");
  }
  if (replyTo) {
    body.set("ref_cid", replyTo.commentId);
  }
  if (image) {
    body.set("image", image);
  }

  const request = pageWindow?.fetch.bind(pageWindow) ?? fetch;
  const resource =
    topic.kind === "photo" && replyTo ? "add_comment" : "create_comment";
  const response = await request(topicApiUrl(topic, resource).href, {
    body,
    credentials: "include",
    headers: {
      Accept: "application/json, text/javascript, */*; q=0.01",
    },
    method: "POST",
    referrer: topic.pageHref,
  });
  const textResponse = await response.text();
  const payload = textResponse ? parsePayload(textResponse) : null;
  if (!response.ok) {
    throw new Error(apiErrorMessage(payload) || "评论没有发送成功，请稍后重试");
  }
  const apiError = apiErrorMessage(payload);
  if (apiError) {
    throw new Error(apiError);
  }

  const comment = submittedCommentFromPayload(payload);
  if (comment && !comment.reference && replyTo) {
    return {
      ...comment,
      reference: {
        author: replyTo.author,
        id: replyTo.commentId,
        text: replyTo.text,
      },
    };
  }
  return comment;
};

export {
  canAddRexxarComment,
  fetchRexxarCommentPage,
  fetchRexxarCommentReplies,
  rexxarCommentPageSize,
  submitRexxarComment,
};
export type {
  RexxarComment,
  RexxarCommentPage,
  RexxarCommentReplyTarget,
  RexxarCommentTopic,
};
