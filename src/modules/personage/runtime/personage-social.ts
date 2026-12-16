import { getCk } from "@/shared/utils/request";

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

export { readPersonageFollow, setPersonageFollow };
