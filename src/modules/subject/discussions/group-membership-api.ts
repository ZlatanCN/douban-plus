import { getCk, gmGetResponse, gmPostResponse } from "@/shared/utils/request";

const apiOrigin = "https://m.douban.com";
const groupOrigin = "https://www.douban.com";

const readResponse = (text: string): Record<string, unknown> => {
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("无法读取豆瓣小组状态");
  }
  const data: Record<string, unknown> = { ...value };
  if (data.msg || (typeof data.r === "number" && data.r !== 0)) {
    throw new Error(
      typeof data.msg === "string" ? data.msg : "豆瓣未能完成操作"
    );
  }
  return data;
};

const groupUrl = (id: string) => `${groupOrigin}/group/${id}/`;
const apiUrl = (id: string) => `${apiOrigin}/rexxar/api/v2/group/${id}`;

const readGroup = async (id: string, suffix = "", signal?: AbortSignal) => {
  const url = new URL(apiUrl(id) + suffix);
  url.searchParams.set("ck", getCk());
  const result = await gmGetResponse(
    url.href,
    groupUrl(id),
    signal ? { signal } : undefined
  );
  return readResponse(result.responseText);
};

const readGroupMembership = async (id: string, signal?: AbortSignal) => {
  const data = await readGroup(id, "", signal);
  if (String(data.id) !== id || typeof data.member_role !== "number") {
    throw new Error("无法确认豆瓣小组状态");
  }
  return {
    followed: data.is_subscribed === true,
    canFollow: data.enable_subscribe === true,
    joined: [1001, 1002, 1004].includes(data.member_role),
    requested: data.member_role === 1005,
    joinType: data.join_type,
    quizUrl:
      typeof data.group_joining_quiz_url === "string"
        ? data.group_joining_quiz_url
        : undefined,
  };
};

const readJoinRequirement = async (id: string) => {
  const data = await readGroup(id, "/allow_join");
  if (typeof data.approve_join_apply !== "string") {
    throw new TypeError("无法读取入组条件");
  }
  return data;
};

const postJoin = async (
  id: string,
  type: "join" | "request_join",
  reason?: string
) => {
  const result = await gmPostResponse(
    `${apiUrl(id)}/join`,
    JSON.stringify({ type, ...(reason ? { reason } : {}) }),
    groupUrl(id),
    { "Content-Type": "application/json", "X-CSRF-TOKEN": getCk() }
  );
  readResponse(result.responseText);
};

const postGroupAction = async (
  id: string,
  action: "quit" | "subscribe" | "unsubscribe"
) => {
  const url =
    action === "quit"
      ? `${groupUrl(id)}quit`
      : `${groupOrigin}/j/group/${id}/${action}`;
  const result = await gmPostResponse(
    url,
    new URLSearchParams({ ck: getCk() }).toString(),
    groupUrl(id)
  );
  if (action !== "quit") {
    readResponse(result.responseText);
  }
};

export { postGroupAction, postJoin, readGroupMembership, readJoinRequirement };
