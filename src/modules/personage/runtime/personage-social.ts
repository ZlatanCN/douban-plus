import { getCk } from "@/shared/utils/request";

const personageKind = "1065";
const pageSize = 20;

type NativeList = {
  id: string | number;
  name: string;
  is_collected?: boolean;
  is_private?: boolean;
  is_syncing_from_note?: boolean;
};

type NativeLists = {
  r: number;
  comment?: string;
  doulist?: NativeList[];
  doulists?: NativeList[];
  total?: number;
};

const readJson = async <T extends { r: number }>(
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
  if (!response.ok) {
    throw new Error("豆瓣暂时无法处理请求");
  }
  const result = (await response.json()) as T;
  if (result.r !== 0) {
    throw new Error("豆瓣暂时无法处理请求");
  }
  return result;
};

const readPersonageLists = async (
  id: string,
  query: string,
  start: number,
  signal: AbortSignal
) => {
  const pagination = { limit: String(pageSize), start: String(start) };
  const result = query
    ? await readJson<NativeLists>(
        "/j/doulist/search_user_doulists",
        { ...pagination, category: "", q: query },
        "GET",
        signal
      )
    : await readJson<NativeLists>(
        "/j/doulist/cat",
        { ...pagination, tid: id, tkind: personageKind },
        "GET",
        signal
      );
  const rows = result.doulist ?? result.doulists ?? [];
  const nextStart = start + rows.length;
  return {
    comment: result.comment,
    lists: rows.map((row) => ({
      id: String(row.id),
      name: row.name,
      collected: row.is_collected,
      private: row.is_private === true,
      readOnly: row.is_syncing_from_note === true,
    })),
    nextStart: (
      result.total === undefined
        ? rows.length === pageSize
        : nextStart < result.total && rows.length > 0
    )
      ? nextStart
      : null,
  };
};

type PersonageList = Awaited<
  ReturnType<typeof readPersonageLists>
>["lists"][number];

const createPersonageList = async (
  title: string,
  isPrivate: boolean
): Promise<PersonageList> => {
  const result = await readJson<{
    id: string | number;
    name: string;
    r: number;
  }>("/j/doulist/add", { is_private: String(isPrivate), title }, "POST");
  return {
    id: String(result.id),
    name: result.name || title,
    collected: false,
    private: isPrivate,
    readOnly: false,
  };
};

const setPersonageCollection = async (
  id: string,
  listId: string,
  collect: boolean,
  comment: string
) => {
  await readJson(
    `/j/doulist/${encodeURIComponent(listId)}/${collect ? "additem" : "removeitem"}`,
    collect
      ? { comment, sid: id, skind: personageKind }
      : { tid: id, tkind: personageKind },
    "POST"
  );
};

const personageFollowUrl = (id: string) =>
  `https://m.douban.com/rexxar/api/v2/elessar/subject/${id}`;

const readPersonageFollow = async (id: string, signal?: AbortSignal) => {
  const params = new URLSearchParams({ ck: getCk() });
  const response = await fetch(`${personageFollowUrl(id)}?${params}`, {
    cache: "no-store",
    credentials: "include",
    referrerPolicy: "unsafe-url",
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) {
    throw new Error("无法读取关注状态");
  }
  const result = (await response.json()) as { is_followed?: boolean };
  return result.is_followed;
};

const setPersonageFollow = async (id: string, following: boolean) => {
  const action = following ? "follow" : "unfollow";
  const response = await fetch(`${personageFollowUrl(id)}/${action}`, {
    body: new URLSearchParams({ ck: getCk() }),
    credentials: "include",
    method: "POST",
    referrerPolicy: "unsafe-url",
  });
  if (!response.ok) {
    throw new Error("豆瓣暂时无法处理请求");
  }
};

export {
  createPersonageList,
  readPersonageFollow,
  readPersonageLists,
  setPersonageCollection,
  setPersonageFollow,
};
export type { PersonageList };
