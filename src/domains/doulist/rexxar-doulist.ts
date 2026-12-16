import { safePhotoImageUrl } from "@/shared/components/media-responses/legacy-responses";
import { getCk } from "@/shared/utils/request";

type RexxarDoulistItem = {
  cover?: string;
  id: string;
  is_collected: boolean;
  title: string;
};

type DoulistPayload = {
  cover_url?: string;
  id: number | string;
  is_collected: boolean;
  title: string;
};

const toDoulistItem = (list: DoulistPayload): RexxarDoulistItem => ({
  id: String(list.id),
  is_collected: list.is_collected,
  title: list.title,
  ...(list.cover_url
    ? { cover: safePhotoImageUrl(list.cover_url, "https://www.douban.com/") }
    : {}),
});

const rexxarApi = async <T>(
  resource: string,
  errorMessage: string,
  body?: FormData | URLSearchParams,
  headers?: Record<string, string>
): Promise<T> => {
  const response = await fetch(
    `https://m.douban.com/rexxar/api/v2/${resource}`,
    {
      credentials: "include",
      ...(body ? { body, method: "POST" } : {}),
      headers: { Accept: "application/json, text/plain, */*", ...headers },
      referrerPolicy: "unsafe-url",
    }
  );
  const payload = await response.json();
  if (
    !response.ok ||
    (typeof payload?.code === "number" && payload.code !== 0)
  ) {
    throw new Error(errorMessage);
  }
  return payload;
};

const setRexxarReaction = async (
  apiPath: string,
  liked: boolean
): Promise<boolean> => {
  const result = await rexxarApi<{ reaction_type?: number }>(
    `${apiPath}/react`,
    "点赞失败，请重试",
    new URLSearchParams({
      ck: getCk(),
      reaction_type: liked ? "1" : "0",
    })
  );
  if (result.reaction_type !== 0 && result.reaction_type !== 1) {
    throw new Error("豆瓣没有确认点赞状态");
  }
  return result.reaction_type === 1;
};

const readRexxarDoulists = async (
  apiPath: string,
  start: number
): Promise<{ lists: RexxarDoulistItem[]; nextStart: number | null }> => {
  const params = new URLSearchParams({
    ck: getCk(),
    count: "10",
    start: String(start),
  });
  const result = await rexxarApi<{
    doulists: DoulistPayload[];
    total: number;
  }>(`${apiPath}/available_doulists?${params}`, "无法加载豆列，请重试");
  const nextStart = start + result.doulists.length;
  return {
    lists: result.doulists
      .filter((list) => String(list.id) !== "0")
      .map(toDoulistItem),
    nextStart: nextStart > start && nextStart < result.total ? nextStart : null,
  };
};

const createRexxarDoulist = async (
  title: string,
  cover: File | null
): Promise<RexxarDoulistItem> => {
  const fields = { desc: "", is_private: "false", title, type: "" };
  const body = cover ? new FormData() : new URLSearchParams(fields);
  if (cover && body instanceof FormData) {
    for (const [key, value] of Object.entries(fields)) {
      body.set(key, value);
    }
    body.set("avatar", cover);
  } else {
    body.set("avatar", "");
  }
  const result = await rexxarApi<Partial<DoulistPayload>>(
    "doulist/create",
    "创建豆列失败，请重试",
    body,
    { "X-CSRF-TOKEN": getCk() }
  );
  if (!result?.id || String(result.id) === "0") {
    throw new Error("豆瓣没有返回新豆列");
  }
  return toDoulistItem({
    ...result,
    id: result.id,
    is_collected: false,
    title: result.title || title,
  });
};

const setRexxarCollection = async (
  apiPath: string,
  list: RexxarDoulistItem,
  reason: string
): Promise<boolean | undefined> => {
  const body = list.is_collected ? new URLSearchParams() : new FormData();
  body.set("doulist_id", list.id);
  if (!list.is_collected && reason) {
    body.set("comment", reason);
  }
  const action = list.is_collected ? "uncollect" : "collect";
  const result = await rexxarApi<{ is_collected?: boolean }>(
    `${apiPath}/${action}`,
    "收藏操作失败，请重试",
    body,
    { "X-CSRF-TOKEN": getCk() }
  );
  return result.is_collected;
};

export {
  createRexxarDoulist,
  readRexxarDoulists,
  setRexxarCollection,
  setRexxarReaction,
};
export type { RexxarDoulistItem };
