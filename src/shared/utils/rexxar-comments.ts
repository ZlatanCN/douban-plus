import {
  getCk,
  gmGet,
  gmGetResponse,
  gmPostResponse,
} from "@/shared/utils/request";

import { isDoubanImageUrl } from "./douban-image-url";

type RexxarComment = {
  author: {
    avatar: string | null;
    id?: string;
    name: string;
    url: string | null;
  };
  createdAt: string;
  id: string;
  images?: string[];
  ipLocation?: string;
  isAuthor?: boolean;
  liked?: boolean;
  likes?: number;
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
  const authorId = parseCommentId(author?.id);
  const authorUrl = author?.url;
  const ipLocation =
    typeof value.ip_location === "string" ? value.ip_location.trim() : "";

  const images = (Array.isArray(value.photos) ? value.photos : []).flatMap(
    (photo: unknown) => {
      if (!isRecord(photo) || !isRecord(photo.image)) {
        return [];
      }
      const size = photo.image.large ?? photo.image.normal;
      return isRecord(size) && isDoubanImageUrl(size.url) ? [size.url] : [];
    }
  );
  return {
    author: {
      avatar: isDoubanImageUrl(avatar) ? avatar : null,
      ...(authorId ? { id: authorId } : {}),
      name: commentAuthorName(author),
      url: isDoubanProfileUrl(authorUrl) ? authorUrl : null,
    },
    createdAt: typeof value.create_time === "string" ? value.create_time : "",
    id,
    ...(images.length ? { images } : {}),
    ...(ipLocation ? { ipLocation } : {}),
    ...(value.is_from_creator === true ? { isAuthor: true } : {}),
    ...(typeof value.reaction_type === "number"
      ? { liked: value.reaction_type === 1 }
      : {}),
    ...(typeof value.vote_count === "number"
      ? { likes: nonNegativeInteger(value.vote_count, 0) }
      : {}),
    nextReplyStart: rawReplies.length,
    pendingReplies: [],
    reference: parseReference(value.ref_comment),
    replies,
    text: typeof value.text === "string" ? value.text : "",
    totalReplies,
  };
};

const tryParsePayload = (body: string): unknown => {
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return null;
  }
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
  kind: "note" | "photo" | "review" | "group/topic";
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

const readRexxarCommentBody = async (
  url: URL,
  pageHref: string,
  signal?: AbortSignal
) => {
  if (!signal) {
    return gmGet(url.href, pageHref);
  }
  const response = await gmGetResponse(url.href, pageHref, { signal });
  return response.responseText;
};

const fetchRexxarCommentPage = async (
  topic: RexxarCommentTopic,
  start: number,
  signal?: AbortSignal
): Promise<RexxarCommentPage> => {
  const url = topicApiUrl(topic, "comments");
  topicQuery(url, topic.id);
  url.searchParams.set("start", String(start));
  url.searchParams.set("count", String(rexxarCommentPageSize));
  url.searchParams.set("order_by", "time_asc");
  url.searchParams.set("nested", "1");

  const body = await readRexxarCommentBody(url, topic.pageHref, signal);
  const payload: unknown = parsePayload(body);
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
  topic: RexxarCommentTopic,
  signal?: AbortSignal
): Promise<boolean> => {
  const url = topicApiUrl(topic, "allow_comment");
  topicQuery(url, topic.id);
  const body = await readRexxarCommentBody(url, topic.pageHref, signal);
  const payload: unknown = parsePayload(body);
  return isRecord(payload) && payload.allow_comment === true;
};

const payloadErrorMessage = (payload: unknown): string | null => {
  if (!isRecord(payload)) {
    return null;
  }
  return (
    [payload.localized_message, payload.msg, payload.message]
      .find(
        (value): value is string =>
          typeof value === "string" && value.trim().length > 0
      )
      ?.trim() ?? null
  );
};

const apiErrorMessage = (payload: unknown): string | null => {
  if (!isRecord(payload)) {
    return null;
  }
  const message = payloadErrorMessage(payload);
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

const buildCommentBody = (
  target: FormData | URLSearchParams,
  ck: string,
  text: string,
  syncToStatus: boolean,
  image: File | null,
  replyTo: RexxarCommentReplyTarget | null
): void => {
  target.set("resp_type", "c_dict");
  target.set("ck", ck);
  target.set("text", text);
  if (syncToStatus) {
    target.set("sync_to_status", "1");
  }
  if (replyTo) {
    target.set("ref_cid", replyTo.commentId);
  }
  if (image && target instanceof FormData) {
    target.set("image", image);
  }
};

const postRexxarCommentRequest = async (
  topic: RexxarCommentTopic,
  endpoint: string,
  text: string,
  syncToStatus: boolean,
  image: File | null,
  replyTo: RexxarCommentReplyTarget | null,
  doc: Document
): Promise<{ ok: boolean; responseText: string }> => {
  const pageWindow = doc.defaultView;
  const topicOrigin = new URL(topic.pageHref).origin;
  const sameOrigin = Boolean(
    pageWindow?.location && pageWindow.location.origin === topicOrigin
  );
  const ck = getCk();

  if (sameOrigin && pageWindow) {
    const body = new pageWindow.FormData();
    buildCommentBody(body, ck, text, syncToStatus, image, replyTo);
    const response = await pageWindow.fetch(endpoint, {
      body,
      credentials: "include",
      headers: {
        Accept: "application/json, text/javascript, */*; q=0.01",
      },
      method: "POST",
      referrer: topic.pageHref,
    });
    return {
      ok: response.ok,
      responseText: await response.text(),
    };
  }

  let body: string | FormData;
  if (image || topic.kind === "group/topic") {
    const formBody = new (pageWindow?.FormData ?? FormData)();
    buildCommentBody(formBody, ck, text, syncToStatus, image, replyTo);
    body = formBody;
  } else {
    const params = new URLSearchParams();
    buildCommentBody(params, ck, text, syncToStatus, null, replyTo);
    body = params.toString();
  }

  const response = await gmPostResponse(
    endpoint,
    body,
    topic.pageHref,
    {
      Accept: "application/json, text/javascript, */*; q=0.01",
      Origin: topicOrigin,
      ...(ck ? { "X-CSRF-Token": ck } : {}),
    },
    { acceptErrorStatus: true }
  );
  return {
    ok: response.status >= 200 && response.status < 300,
    responseText: response.responseText,
  };
};

const submitRexxarComment = async (
  topic: RexxarCommentTopic,
  text: string,
  syncToStatus: boolean,
  image: File | null,
  replyTo: RexxarCommentReplyTarget | null,
  doc = document
): Promise<RexxarComment | null> => {
  const resource =
    topic.kind === "photo" && replyTo ? "add_comment" : "create_comment";
  const endpoint = topicApiUrl(topic, resource).href;
  const { ok, responseText } = await postRexxarCommentRequest(
    topic,
    endpoint,
    text,
    syncToStatus,
    image,
    replyTo,
    doc
  );
  if (!ok) {
    const errorPayload = responseText ? tryParsePayload(responseText) : null;
    throw new Error(
      payloadErrorMessage(errorPayload) || "评论没有发送成功，请稍后重试"
    );
  }
  const readPayload =
    topic.kind === "group/topic" ? tryParsePayload : parsePayload;
  const payload = responseText ? readPayload(responseText) : null;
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

const postRexxarAction = async (
  topic: RexxarCommentTopic,
  endpoint: string,
  params: URLSearchParams,
  fallbackError: string
): Promise<unknown> => {
  const ck = getCk();
  const topicOrigin = new URL(topic.pageHref).origin;
  const response = await gmPostResponse(
    endpoint,
    params.toString(),
    topic.pageHref,
    {
      Accept: "application/json, text/javascript, */*; q=0.01",
      Origin: topicOrigin,
      ...(ck ? { "X-CSRF-Token": ck } : {}),
    },
    { acceptErrorStatus: true }
  );
  const ok = response.status >= 200 && response.status < 300;
  const payload = response.responseText
    ? tryParsePayload(response.responseText)
    : null;
  if (!ok) {
    throw new Error(payloadErrorMessage(payload) || fallbackError);
  }
  const apiError = apiErrorMessage(payload);
  if (apiError) {
    throw new Error(apiError);
  }
  return payload;
};

const reactRexxarComment = async (
  topic: RexxarCommentTopic,
  commentId: string,
  liked: boolean
): Promise<{ liked: boolean; likes?: number }> => {
  const resource =
    topic.kind === "group/topic"
      ? `${encodeURIComponent(topic.id)}/comment/${encodeURIComponent(commentId)}`
      : `comment/${encodeURIComponent(commentId)}`;
  const endpoint = `https://m.douban.com/rexxar/api/v2/${topic.kind}/${resource}/react`;
  const params = new URLSearchParams({
    ck: getCk(),
    reaction_type: liked ? "1" : "0",
  });
  const payload = await postRexxarAction(
    topic,
    endpoint,
    params,
    "点赞回应失败，请重试"
  );
  const confirmedLiked =
    isRecord(payload) && typeof payload.reaction_type === "number"
      ? payload.reaction_type === 1
      : liked;
  const likes =
    isRecord(payload) && typeof payload.vote_count === "number"
      ? nonNegativeInteger(payload.vote_count, 0)
      : undefined;
  return {
    liked: confirmedLiked,
    ...(likes === undefined ? {} : { likes }),
  };
};

const deleteRexxarComment = async (
  topic: RexxarCommentTopic,
  commentId: string
): Promise<void> => {
  const endpoint = topicApiUrl(topic, "delete_comment").href;
  const params = new URLSearchParams({
    cid: commentId,
    ck: getCk(),
  });
  await postRexxarAction(topic, endpoint, params, "删除回应失败，请重试");
};

export {
  canAddRexxarComment,
  deleteRexxarComment,
  fetchRexxarCommentPage,
  fetchRexxarCommentReplies,
  reactRexxarComment,
  rexxarCommentPageSize,
  submitRexxarComment,
};
export type {
  RexxarComment,
  RexxarCommentPage,
  RexxarCommentReplyTarget,
  RexxarCommentTopic,
};
