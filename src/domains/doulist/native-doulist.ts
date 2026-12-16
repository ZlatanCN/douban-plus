import { getCk } from "@/shared/utils/request";

const DOULIST_PAGE_SIZE = 20;

class NativeDoulistLoginRequiredError extends Error {
  override readonly name = "NativeDoulistLoginRequiredError";
}

type NativeListPayload = {
  count?: string;
  id: string | number;
  is_collected?: boolean;
  is_private?: boolean;
  is_syncing_from_note?: boolean;
  name: string;
};

type NativeListsPayload = {
  comment?: string;
  doulist?: NativeListPayload[];
  doulists?: NativeListPayload[];
  r: number;
  total?: number;
};

type NativeDoulistItem = {
  collected?: boolean;
  count?: string;
  id: string;
  name: string;
  private: boolean;
  readOnly: boolean;
};

type NativeDoulistPage = {
  comment?: string;
  lists: NativeDoulistItem[];
  nextStart: number | null;
};

const readDoulistJson = async <T extends { r: number }>(
  path: string,
  parameters: Record<string, string>,
  method: "GET" | "POST" = "GET",
  signal?: AbortSignal
): Promise<T> => {
  const params = new URLSearchParams(parameters);
  const posting = method === "POST";
  if (posting) {
    params.set("ck", getCk());
  }
  const response = await fetch(posting ? path : `${path}?${params}`, {
    ...(posting ? { body: params } : {}),
    ...(signal ? { signal } : {}),
    headers: { "X-Requested-With": "XMLHttpRequest" },
    method,
  });
  if (response.status === 401 || response.status === 403) {
    throw new NativeDoulistLoginRequiredError("请先登录豆瓣");
  }
  if (!response.ok) {
    throw new Error("豆瓣暂时无法处理请求");
  }
  const result = (await response.json()) as T;
  if (result.r !== 0) {
    throw new Error("豆瓣暂时无法处理请求");
  }
  return result;
};

const readNativeDoulists = async ({
  id,
  query,
  signal,
  start,
  tkind,
}: {
  id: string;
  query: string;
  signal?: AbortSignal;
  start: number;
  tkind: string;
}): Promise<NativeDoulistPage> => {
  const pagination = { limit: String(DOULIST_PAGE_SIZE), start: String(start) };
  const result = query
    ? await readDoulistJson<NativeListsPayload>(
        "/j/doulist/search_user_doulists",
        { ...pagination, category: "", q: query, tid: id, tkind },
        "GET",
        signal
      )
    : await readDoulistJson<NativeListsPayload>(
        "/j/doulist/cat",
        { ...pagination, tid: id, tkind },
        "GET",
        signal
      );
  const rows = result.doulist ?? result.doulists ?? [];
  const nextStart = start + rows.length;
  return {
    ...(result.comment === undefined ? {} : { comment: result.comment }),
    lists: rows.map((row) => ({
      ...(row.is_collected === undefined
        ? {}
        : { collected: row.is_collected }),
      ...(typeof row.count === "string" && row.count
        ? { count: row.count }
        : {}),
      id: String(row.id),
      name: row.name,
      private: row.is_private === true,
      readOnly: row.is_syncing_from_note === true,
    })),
    nextStart: (
      result.total === undefined
        ? rows.length === DOULIST_PAGE_SIZE
        : nextStart < result.total && rows.length > 0
    )
      ? nextStart
      : null,
  };
};

const createNativeDoulist = async (
  title: string,
  isPrivate: boolean
): Promise<NativeDoulistItem> => {
  const result = await readDoulistJson<{
    id: string | number;
    name: string;
    r: number;
  }>("/j/doulist/add", { is_private: String(isPrivate), title }, "POST");
  return {
    collected: false,
    id: String(result.id),
    name: result.name || title,
    private: isPrivate,
    readOnly: false,
  };
};

const setNativeDoulistCollection = async ({
  collect,
  comment,
  id,
  listId,
  tkind,
}: {
  collect: boolean;
  comment: string;
  id: string;
  listId: string;
  tkind: string;
}): Promise<void> => {
  await readDoulistJson(
    `/j/doulist/${encodeURIComponent(listId)}/${collect ? "additem" : "removeitem"}`,
    collect ? { comment, sid: id, skind: tkind } : { tid: id, tkind },
    "POST"
  );
};

export {
  createNativeDoulist,
  NativeDoulistLoginRequiredError,
  readNativeDoulists,
  setNativeDoulistCollection,
};
export type { NativeDoulistItem, NativeDoulistPage };
