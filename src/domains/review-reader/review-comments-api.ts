import { getCk, gmGet } from "@/shared/utils/request";

import { reviewNumericId } from "./review-identity";

type ReviewComment = {
  author: {
    avatar: string | null;
    name: string;
    url: string | null;
  };
  createdAt: string;
  id: string;
  nextReplyStart: number;
  pendingReplies: ReviewComment[];
  replies: ReviewComment[];
  repliesError?: string;
  repliesLoading?: boolean;
  text: string;
  totalReplies: number;
};

type ReviewCommentPage = {
  comments: ReviewComment[];
  nextStart: number;
  total: number;
};

type ReviewCommentReplyTarget = {
  author: string;
  commentId: string;
  rootCommentId: string;
  text: string;
};

const COMMENTS_PAGE_SIZE = 50;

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

const isDoubanImageUrl = (value: unknown): value is string => {
  if (typeof value !== "string") {
    return false;
  }
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      /^img\d+\.doubanio\.com$/u.test(url.hostname) &&
      !url.port &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
};

const nonNegativeInteger = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.floor(value))
    : fallback;

const parseReviewComment = (value: unknown): ReviewComment | null => {
  if (!isRecord(value)) {
    return null;
  }

  const id =
    typeof value.id === "string" || typeof value.id === "number"
      ? String(value.id)
      : "";
  if (!id) {
    return null;
  }

  const author = isRecord(value.author) ? value.author : null;
  const rawReplies = Array.isArray(value.replies) ? value.replies : [];
  const replies = rawReplies
    .map(parseReviewComment)
    .filter((reply): reply is ReviewComment => reply !== null);
  const totalReplies = nonNegativeInteger(value.total_replies, replies.length);
  const avatar = author?.avatar;
  const authorUrl = author?.url;

  return {
    author: {
      avatar: isDoubanImageUrl(avatar) ? avatar : null,
      name:
        typeof author?.name === "string" && author.name.trim()
          ? author.name.trim()
          : "匿名用户",
      url: isDoubanProfileUrl(authorUrl) ? authorUrl : null,
    },
    createdAt: typeof value.create_time === "string" ? value.create_time : "",
    id,
    nextReplyStart: rawReplies.length,
    pendingReplies: [],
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

const reviewPageUrl = (rid: string): string =>
  `https://movie.douban.com/review/${reviewNumericId(rid)}/`;

const reviewApiUrl = (rid: string, resource: string): URL =>
  new URL(
    `https://m.douban.com/rexxar/api/v2/review/${reviewNumericId(rid)}/${resource}`
  );

const reviewQuery = (url: URL, rid: string): void => {
  url.searchParams.set("resp_type", "c_dict");
  url.searchParams.set("ck", getCk());
  url.searchParams.set("topic_id", reviewNumericId(rid));
};

const fetchReviewCommentPage = async (
  rid: string,
  start: number
): Promise<ReviewCommentPage> => {
  const url = reviewApiUrl(rid, "comments");
  reviewQuery(url, rid);
  url.searchParams.set("start", String(start));
  url.searchParams.set("count", String(COMMENTS_PAGE_SIZE));
  url.searchParams.set("order_by", "time_asc");
  url.searchParams.set("nested", "1");

  const payload: unknown = parsePayload(
    await gmGet(url.href, reviewPageUrl(rid))
  );
  if (!isRecord(payload) || !Array.isArray(payload.comments)) {
    throw new Error("豆瓣没有返回影评评论列表");
  }

  const rawComments = payload.comments;
  const comments = rawComments
    .map(parseReviewComment)
    .filter((comment): comment is ReviewComment => comment !== null);
  return {
    comments,
    nextStart: start + rawComments.length,
    total: nonNegativeInteger(payload.total, comments.length),
  };
};

const fetchReviewCommentReplies = async (
  rid: string,
  commentId: string,
  start: number
): Promise<ReviewCommentPage> => {
  const url = new URL(
    `https://m.douban.com/rexxar/api/v2/review/comment/${encodeURIComponent(commentId)}/replies`
  );
  url.searchParams.set("resp_type", "c_dict");
  url.searchParams.set("ck", getCk());
  url.searchParams.set("start", String(start));
  url.searchParams.set("count", String(COMMENTS_PAGE_SIZE));

  const payload: unknown = parsePayload(
    await gmGet(url.href, reviewPageUrl(rid))
  );
  if (!isRecord(payload) || !Array.isArray(payload.replies)) {
    throw new Error("豆瓣没有返回影评回复列表");
  }

  const rawReplies = payload.replies;
  const replies = rawReplies
    .map(parseReviewComment)
    .filter((reply): reply is ReviewComment => reply !== null);
  return {
    comments: replies,
    nextStart: start + rawReplies.length,
    total: nonNegativeInteger(payload.total, replies.length),
  };
};

const canAddReviewComment = async (rid: string): Promise<boolean> => {
  const url = reviewApiUrl(rid, "allow_comment");
  reviewQuery(url, rid);
  const payload: unknown = parsePayload(
    await gmGet(url.href, reviewPageUrl(rid))
  );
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

const submitReviewComment = async (
  rid: string,
  text: string,
  syncToStatus: boolean,
  image: File | null,
  replyTo: ReviewCommentReplyTarget | null
): Promise<ReviewComment | null> => {
  const pageWindow = document.defaultView;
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
  const response = await request(reviewApiUrl(rid, "create_comment").href, {
    body,
    credentials: "include",
    headers: {
      Accept: "application/json, text/javascript, */*; q=0.01",
    },
    method: "POST",
    referrer: reviewPageUrl(rid),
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

  let commentPayload = payload;
  if (isRecord(payload)) {
    if (isRecord(payload.comment)) {
      commentPayload = payload.comment;
    } else if (isRecord(payload.data) && isRecord(payload.data.comment)) {
      commentPayload = payload.data.comment;
    }
  }
  return parseReviewComment(commentPayload);
};

export {
  canAddReviewComment,
  fetchReviewCommentPage,
  fetchReviewCommentReplies,
  parseReviewComment,
  submitReviewComment,
};
export type { ReviewComment, ReviewCommentPage, ReviewCommentReplyTarget };
