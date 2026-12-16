import { isDoubanLoginUrl } from "@/shared/utils/dom";
import { isDoubanImageUrl } from "@/shared/utils/douban-image-url";
import { gmGetResponse, gmPostResponse } from "@/shared/utils/request";

import { GROUP_ORIGIN } from "./navigation";

const EDITOR_REFERER = `${GROUP_ORIGIN}/`;
const REXXAR = "https://m.douban.com/rexxar/api/v2";
const DRAFT_ROOT = `${REXXAR}/dwarf`;
const DRAFT_LIST = `${DRAFT_ROOT}/drafts`;
const HASHTAG_SEARCH =
  "https://www.douban.com/j/palantir/instant_suggested_hashtags";

const DRAFT_KEYS = [
  "title",
  "content",
  "photos",
  "subtype",
  "image_layout",
  "image_ids",
  "group",
  "group_id",
  "episode_num",
  "topic_tag_ids",
] as const;

const DISCUSSION_EXPLANATION_OPTIONS = [
  { label: "含AI生成内容", value: "A" },
  { label: "含虚构内容", value: "X" },
  { label: "含营销信息", value: "K" },
  { label: "含或影响未成年人身心健康信息", value: "M" },
  { label: "涉及时事、公共政策、社会事件", value: "P" },
  { label: "个人观点仅供参考", value: "O" },
  { label: "内容为转载，来源见正文", value: "R" },
  { label: "无需标注", value: "N" },
] as const;

type NativeId = string | number;
type DraftProps = Partial<Record<(typeof DRAFT_KEYS)[number], unknown>>;
type DraftRecord = {
  id: NativeId;
  draft_props: DraftProps;
  create_time?: string;
  update_time?: string;
  group?: { id: NativeId; name?: string };
};
type Hashtag = { name: string; id?: NativeId; read_count?: number };
type Anthology = {
  id: NativeId;
  title: string;
  cover_url?: string;
  is_private?: boolean;
  items_count?: number;
};
type DiscussionHobbit = {
  id: string;
  title: string;
  icon?: string;
  joined: boolean;
  count: number;
};
type PageQuery = { ck: string; start?: number; count?: number };
type DraftSummary = Omit<DraftRecord, "draft_props" | "group"> & {
  title?: string;
  abstract?: string;
  subtype?: string;
  group?: DraftRecord["group"] | null;
};
type DraftPage = { drafts: DraftSummary[]; total: number };
type AnthologyPage = {
  doulists: Anthology[];
  total: number;
  start: number;
  count: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isId = (value: unknown): value is NativeId =>
  typeof value === "string" || typeof value === "number";

const isHashtag = (value: unknown): value is Hashtag =>
  isRecord(value) && typeof value.name === "string";

const isAnthology = (value: unknown): value is Anthology =>
  isRecord(value) && isId(value.id) && typeof value.title === "string";

const checkRequest = (ck: string, signal?: AbortSignal) => {
  signal?.throwIfAborted();
  if (!ck.trim()) {
    throw new Error("请先登录豆瓣");
  }
};

const parseJson = (text: string, failure: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(failure);
  }
};

const parseResponse = (
  {
    responseText,
    status,
    finalUrl,
  }: { responseText: string; status: number; finalUrl?: string },
  failure: string
): Record<string, unknown> => {
  if (status === 401 || (finalUrl && isDoubanLoginUrl(finalUrl))) {
    throw new Error("请先登录豆瓣");
  }
  const result = parseJson(responseText, failure);
  if (!isRecord(result)) {
    throw new Error(failure);
  }
  const { code, localized_message: localizedMessage, msg } = result;
  if (
    status < 200 ||
    status >= 300 ||
    (code && code !== "0") ||
    (result.r !== undefined && result.r !== 0) ||
    result.err
  ) {
    const message = [localizedMessage, msg, result.err].find(
      (value) => typeof value === "string" && value.trim()
    );
    throw new Error(typeof message === "string" ? message : failure);
  }
  return result;
};

const parseDraft = (value: unknown, failure: string): DraftRecord => {
  if (!isRecord(value) || !isId(value.id) || !/^\d+$/u.test(String(value.id))) {
    throw new Error(failure);
  }
  const props =
    typeof value.draft_props === "string"
      ? parseJson(value.draft_props, failure)
      : value.draft_props;
  if (!isRecord(props)) {
    throw new Error(failure);
  }
  return { ...value, draft_props: props, id: value.id };
};

const getOptions = async (
  endpoint: string,
  query: Record<string, string> & { ck: string },
  failure: string,
  signal?: AbortSignal
): Promise<Record<string, unknown>> => {
  checkRequest(query.ck, signal);
  const response = await gmGetResponse(
    `${endpoint}?${new URLSearchParams(query)}`,
    EDITOR_REFERER,
    { acceptErrorStatus: true, ...(signal ? { signal } : {}) }
  );
  return parseResponse(response, failure);
};

const listDiscussionDrafts = async (
  { ck, start = 0, count }: PageQuery,
  signal?: AbortSignal
): Promise<DraftPage> => {
  const failure = "获取草稿失败";
  // The editor endpoint returns all summaries and ignores pagination parameters.
  const { drafts } = await getOptions(DRAFT_LIST, { ck }, failure, signal);
  if (!Array.isArray(drafts)) {
    throw new TypeError(failure);
  }
  const summaries = drafts
    .slice(start, count === undefined ? undefined : start + count)
    .map((value: unknown): DraftSummary => {
      if (
        !isRecord(value) ||
        !isId(value.id) ||
        !/^\d+$/u.test(String(value.id))
      ) {
        throw new TypeError(failure);
      }
      return { ...value, id: value.id };
    });
  return { drafts: summaries, total: drafts.length };
};

const draftUrl = (id: NativeId): string => {
  // DELETE /dwarf/drafts clears the entire draft box.
  if (!/^\d+$/u.test(String(id))) {
    throw new Error("无效的草稿编号");
  }
  return `${DRAFT_ROOT}/${id}`;
};

const getDiscussionDraft = async (
  { ck, id }: { ck: string; id: NativeId },
  signal?: AbortSignal
) => {
  const failure = "获取草稿正文失败";
  const draft = parseDraft(
    await getOptions(draftUrl(id), { ck }, failure, signal),
    failure
  );
  if (String(draft.id) !== String(id)) {
    throw new Error(failure);
  }
  return draft;
};

const saveDiscussionDraft = async (
  { ck, draftProps, id }: { ck: string; draftProps: DraftProps; id?: NativeId },
  signal?: AbortSignal
): Promise<DraftRecord> => {
  const failure = "草稿保存失败";
  const nativeProps: DraftProps = {};
  for (const key of DRAFT_KEYS) {
    nativeProps[key] = draftProps[key];
  }
  const body = JSON.stringify({ draft_props: JSON.stringify(nativeProps) });
  const postDraft = (url: string) => {
    checkRequest(ck, signal);
    return gmPostResponse(
      url,
      body,
      undefined,
      { "Content-Type": "application/json", "X-CSRF-TOKEN": ck },
      { acceptErrorStatus: true, ...(signal ? { signal } : {}) }
    );
  };
  let response = await postDraft(id === undefined ? DRAFT_LIST : draftUrl(id));
  if (id !== undefined && response.status === 404) {
    const missingDraft = parseJson(response.responseText, failure);
    if (
      isRecord(missingDraft) &&
      isId(missingDraft.code) &&
      /^[1-9]\d*$/u.test(String(missingDraft.code)) &&
      typeof missingDraft.msg === "string" &&
      missingDraft.msg.trim() &&
      !isDoubanLoginUrl(response.finalUrl)
    ) {
      response = await postDraft(DRAFT_LIST);
    }
  }
  return parseDraft(parseResponse(response, failure), failure);
};

const deleteDiscussionDraft = async (
  { ck, id }: { ck: string; id: NativeId },
  signal?: AbortSignal
): Promise<void> => {
  checkRequest(ck, signal);
  // The shared GM wrapper supports GET and POST. Dwarf permits credentialed DELETE.
  const response = await fetch(
    `${draftUrl(id)}?${new URLSearchParams({ ck })}`,
    {
      credentials: "include",
      method: "DELETE",
      ...(signal ? { signal } : {}),
    }
  );
  if (response.redirected) {
    throw new Error("请先登录豆瓣");
  }
  const responseText = await response.text();
  if (response.ok && (!responseText.trim() || responseText.trim() === "true")) {
    return;
  }
  parseResponse(
    { responseText, status: response.status, finalUrl: response.url },
    "删除草稿失败"
  );
};

const searchDiscussionHashtags = async (
  { ck, text }: { ck: string; text: string },
  signal?: AbortSignal
): Promise<{ items: Hashtag[] }> => {
  const failure = "获取话题建议失败";
  const { items } = await getOptions(
    HASHTAG_SEARCH,
    { ck, text, udid: "" },
    failure,
    signal
  );
  if (!Array.isArray(items) || !items.every(isHashtag)) {
    throw new Error(failure);
  }
  return { items };
};

const listDiscussionAnthologies = async (
  { ck, userId, start = 0, count = 20 }: PageQuery & { userId: NativeId },
  signal?: AbortSignal
): Promise<AnthologyPage> => {
  const failure = "获取文集列表失败";
  if (!String(userId).trim() || /^\.{1,2}$/u.test(String(userId))) {
    throw new Error(failure);
  }
  const page = await getOptions(
    `${REXXAR}/user/${encodeURIComponent(String(userId))}/anthologies`,
    { ck, count: String(count), start: String(start) },
    failure,
    signal
  );
  if (
    !Array.isArray(page.doulists) ||
    !page.doulists.every(isAnthology) ||
    typeof page.total !== "number" ||
    typeof page.start !== "number" ||
    typeof page.count !== "number"
  ) {
    throw new Error(failure);
  }
  return {
    count: page.count,
    doulists: page.doulists.map(({ cover_url: cover, ...item }) =>
      isDoubanImageUrl(cover) ? { ...item, cover_url: cover } : item
    ),
    start: page.start,
    total: page.total,
  };
};

const isNonNegativeInteger = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

const isNumericId = (value: unknown): value is NativeId =>
  typeof value === "string"
    ? /^\d+$/u.test(value)
    : isNonNegativeInteger(value);

const listDiscussionHobbits = async (
  { ck, userId, start = 0, count = 20 }: PageQuery & { userId: NativeId },
  signal?: AbortSignal
): Promise<{ items: DiscussionHobbit[]; next: number | undefined }> => {
  const failure = "获取小事列表失败";
  if (!isNumericId(userId)) {
    throw new Error(failure);
  }
  const page = await getOptions(
    `${REXXAR}/user/${userId}/hobbits`,
    { scope: "all", start: String(start), count: String(count), ck },
    failure,
    signal
  );
  if (
    !Array.isArray(page.items) ||
    !isNonNegativeInteger(page.start) ||
    !isNonNegativeInteger(page.count) ||
    !isNonNegativeInteger(page.total)
  ) {
    throw new Error(failure);
  }
  const items = page.items.map((item: unknown) => {
    if (
      !isRecord(item) ||
      !isNumericId(item.id) ||
      typeof item.title !== "string" ||
      typeof item.is_joined !== "boolean" ||
      !isNonNegativeInteger(item.user_post_count)
    ) {
      throw new Error(failure);
    }
    return {
      id: String(item.id),
      title: item.title,
      ...(isDoubanImageUrl(item.icon_url) ? { icon: item.icon_url } : {}),
      joined: item.is_joined,
      count: item.user_post_count,
    };
  });
  const next = page.start + page.count;
  return {
    items,
    next: page.count > 0 && next < page.total ? next : undefined,
  };
};

const getDiscussionHobbit = async (
  { ck, id }: { ck: string; id: NativeId },
  signal?: AbortSignal
): Promise<{
  id: string;
  title: string;
  sections: { id: string; label: string }[];
}> => {
  const failure = "获取小事分区失败";
  if (!isNumericId(id)) {
    throw new Error(failure);
  }
  const hobbit = await getOptions(
    `${REXXAR}/hobbit/${id}`,
    { ck },
    failure,
    signal
  );
  if (
    !isNumericId(hobbit.id) ||
    String(hobbit.id) !== String(id) ||
    typeof hobbit.title !== "string" ||
    !Array.isArray(hobbit.hobbit_sections)
  ) {
    throw new Error(failure);
  }
  const sections = hobbit.hobbit_sections.flatMap((section: unknown) => {
    if (
      !isRecord(section) ||
      !isNumericId(section.id) ||
      typeof section.tag !== "string" ||
      typeof section.is_hidden_in_publisher !== "boolean"
    ) {
      throw new Error(failure);
    }
    return section.is_hidden_in_publisher
      ? []
      : [{ id: String(section.id), label: section.tag }];
  });
  return { id: String(id), title: hobbit.title, sections };
};

export {
  deleteDiscussionDraft,
  DISCUSSION_EXPLANATION_OPTIONS,
  getDiscussionDraft,
  getOptions,
  getDiscussionHobbit,
  listDiscussionAnthologies,
  listDiscussionDrafts,
  listDiscussionHobbits,
  saveDiscussionDraft,
  searchDiscussionHashtags,
};
