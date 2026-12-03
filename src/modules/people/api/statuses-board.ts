import type { PeopleBoardItem, PeopleStatusReplyItem } from "../domain";
import {
  buildPeopleProfileUrl,
  isDoubanDefaultCover,
  toSafeHttpUrl,
} from "../domain";
import { extractBoard } from "../extract/profile";
import {
  fetchDoubanText,
  hasStandardError,
  isRecord,
  mapDoubanErrorMessage,
  parseActionPayloadText,
  postDoubanForm,
  postDoubanFormRaw,
  requirePeopleCk,
  resolveSafeActionUrl,
} from "./hero-actions";

const DEFAULT_BASE_URL = "https://www.douban.com/";

const extractCommentsArray = (parsed: Record<string, unknown>): unknown[] => {
  if (Array.isArray(parsed.comments)) {
    return parsed.comments;
  }
  if (isRecord(parsed.data) && Array.isArray(parsed.data.comments)) {
    return parsed.data.comments;
  }
  return [];
};

const extractCreatedComment = (payload: unknown): unknown => {
  if (!isRecord(payload)) {
    return null;
  }
  if (isRecord(payload.data)) {
    return payload.data;
  }
  return "comment" in payload ? payload.comment : null;
};

const pickNonEmptyString = (...values: unknown[]): string => {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      return value.trim();
    }
  }
  return "";
};

const parseStatusReplyItem = (raw: unknown): PeopleStatusReplyItem | null => {
  if (!isRecord(raw)) {
    return null;
  }
  const text = pickNonEmptyString(raw.text, raw.content);
  if (!text) {
    return null;
  }
  const authorObj = isRecord(raw.author) ? raw.author : null;
  const author =
    pickNonEmptyString(authorObj?.name, raw.author_name, raw.author) || "豆友";
  const authorHref = toSafeHttpUrl(
    pickNonEmptyString(authorObj?.url, raw.author_url),
    DEFAULT_BASE_URL
  );
  const rawAvatar = toSafeHttpUrl(
    pickNonEmptyString(authorObj?.avatar, raw.avatar),
    DEFAULT_BASE_URL
  );
  const avatar = isDoubanDefaultCover(rawAvatar) ? null : rawAvatar;
  const id =
    typeof raw.id === "number" || typeof raw.id === "string"
      ? String(raw.id)
      : pickNonEmptyString(raw.cid);

  return {
    author,
    authorHref,
    avatar,
    id: id || `${author}-${text.slice(0, 12)}`,
    text,
    time: pickNonEmptyString(raw.create_time, raw.created_at, raw.time),
  };
};

const togglePeopleStatusLike = async ({
  ck,
  liked,
  sid,
}: {
  ck?: string | null;
  liked: boolean;
  sid: string;
}): Promise<void> => {
  const resolvedCk = requirePeopleCk(ck);
  const endpoint = liked ? "/j/status/unlike" : "/j/status/like";
  const fallbackMessage = liked ? "取消赞失败，请重试" : "点赞失败，请重试";
  await postDoubanForm(
    endpoint,
    { ck: resolvedCk, sid },
    fallbackMessage,
    false,
    { "X-CSRF-TOKEN": resolvedCk }
  );
};

const fetchPeopleStatusComments = async ({
  sid,
}: {
  sid: string;
}): Promise<{
  canAddComment: boolean;
  comments: PeopleStatusReplyItem[];
  count: number;
}> => {
  const text = await fetchDoubanText(
    `/j/status/comments?sid=${encodeURIComponent(sid)}&resp_type=c_dict`,
    {
      credentials: "include",
      headers: {
        "X-Requested-With": "XMLHttpRequest",
      },
      method: "GET",
    },
    "加载广播回应失败"
  );

  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed)) {
    throw new Error("加载广播回应失败，响应格式异常");
  }
  const payload = parseActionPayloadText(text);
  if (payload && hasStandardError(payload)) {
    throw new Error(mapDoubanErrorMessage(payload, "加载广播回应失败"));
  }

  const rawComments = extractCommentsArray(parsed);
  const comments = rawComments.flatMap((entry) => {
    const item = parseStatusReplyItem(entry);
    return item ? [item] : [];
  });
  const count =
    typeof parsed.count === "number" ? parsed.count : comments.length;
  const canAddComment = parsed.can_add_comment !== false;

  return {
    canAddComment,
    comments,
    count,
  };
};

const postPeopleStatusComment = async ({
  ck,
  sid,
  text,
}: {
  ck?: string | null;
  sid: string;
  text: string;
}): Promise<{
  comment: PeopleStatusReplyItem | null;
  count: number | null;
}> => {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error("回应内容不能为空");
  }
  const resolvedCk = requirePeopleCk(ck);
  const payload = await postDoubanForm(
    `/j/status/${encodeURIComponent(sid)}/add_comment`,
    {
      ck: resolvedCk,
      resp_type: "c_dict",
      rv_comment: trimmed,
      sync_to_mb: "false",
    },
    "发送回应失败，请重试",
    false,
    { "X-CSRF-TOKEN": resolvedCk }
  );
  const comment = parseStatusReplyItem(extractCreatedComment(payload));
  const rawCount =
    payload && isRecord(payload) && "count" in payload ? payload.count : null;
  const count = typeof rawCount === "number" ? rawCount : null;
  return { comment, count };
};

const resharePeopleStatus = async ({
  ck,
  sid,
  text,
}: {
  ck?: string | null;
  sid: string;
  text?: string;
}): Promise<{ reshareId: string | null }> => {
  const resolvedCk = requirePeopleCk(ck);
  const trimmed = text?.trim() ?? "";
  const params: Record<string, string> = {
    ck: resolvedCk,
    sid,
  };
  if (trimmed) {
    params.text = trimmed;
  }
  const payload = await postDoubanForm(
    "/j/status/reshare",
    params,
    "转发广播失败，请重试",
    false,
    { "X-CSRF-TOKEN": resolvedCk }
  );
  const rawId = payload?.reshare_id;
  const reshareId =
    typeof rawId === "number" || typeof rawId === "string"
      ? String(rawId)
      : null;
  return { reshareId };
};

const deletePeopleStatus = async ({
  ck,
  sid,
}: {
  ck?: string | null;
  sid: string;
}): Promise<void> => {
  const resolvedCk = requirePeopleCk(ck);
  await postDoubanForm(
    "/j/status/delete",
    { ck: resolvedCk, sid },
    "删除广播失败，请重试",
    false,
    { "X-CSRF-TOKEN": resolvedCk }
  );
};

const postPeopleBoardMessage = async ({
  ck,
  id,
  postAction,
  slug,
  text,
}: {
  ck?: string | null;
  id: string;
  postAction?: string | null;
  slug?: string | null;
  text: string;
}): Promise<{ items: PeopleBoardItem[] | null }> => {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error("留言内容不能为空");
  }
  const resolvedCk = requirePeopleCk(ck);
  const fallbackUrl = buildPeopleProfileUrl({ id, slug: slug ?? null });
  const targetUrl = resolveSafeActionUrl(postAction, fallbackUrl);
  const { payload, text: responseText } = await postDoubanFormRaw(
    targetUrl,
    {
      bp_submit: " 留言 ",
      bp_text: trimmed,
      ck: resolvedCk,
    },
    "留言发送失败，请重试"
  );
  if (payload && hasStandardError(payload)) {
    throw new Error(mapDoubanErrorMessage(payload, "留言发送失败，请重试"));
  }
  if (!responseText.includes("<")) {
    return { items: null };
  }
  const parsedDoc = new DOMParser().parseFromString(responseText, "text/html");
  const board = extractBoard(parsedDoc, targetUrl);
  if (!board && /<title>[^<]*错误/iu.test(responseText)) {
    throw new Error("留言发送失败，请重试");
  }
  return { items: board?.items ?? null };
};

const deletePeopleBoardMessage = async ({
  cid,
  ck,
  deleteHref,
  id,
  slug,
}: {
  cid: string;
  ck?: string | null;
  deleteHref?: string | null;
  id: string;
  slug?: string | null;
}): Promise<void> => {
  const resolvedCk = requirePeopleCk(ck);
  const profileUrl = buildPeopleProfileUrl({ id, slug: slug ?? null });
  const fallbackUrl = `${profileUrl}?del_comment=${encodeURIComponent(cid)}&ck=${encodeURIComponent(resolvedCk)}`;
  const candidate = resolveSafeActionUrl(deleteHref, fallbackUrl);
  const url = candidate.includes("del_comment=") ? candidate : fallbackUrl;

  const text = await fetchDoubanText(
    url,
    {
      credentials: "include",
      method: "GET",
    },
    "删除留言失败"
  );
  const payload = parseActionPayloadText(text);
  if (payload && hasStandardError(payload)) {
    throw new Error(mapDoubanErrorMessage(payload, "删除留言失败，请重试"));
  }
};

export {
  deletePeopleBoardMessage,
  deletePeopleStatus,
  fetchPeopleStatusComments,
  postPeopleBoardMessage,
  postPeopleStatusComment,
  resharePeopleStatus,
  togglePeopleStatusLike,
};
