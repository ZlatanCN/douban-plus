import { validateCaptchaUrl } from "@/shared/components/captcha/tencent-captcha-frame";
import type { CaptchaProof } from "@/shared/components/captcha/tencent-captcha-frame";
import {
  hasDoubanLoginForm,
  isDoubanLoginUrl,
  isRecord,
  parseHtml,
} from "@/shared/utils/dom";
import { isDoubanImageUrl } from "@/shared/utils/douban-image-url";
import { getCk, gmGetResponse, gmPostResponse } from "@/shared/utils/request";

import {
  discussionComposerUrl,
  publishedDiscussionUrl,
  publishedNoteUrl,
} from "./compose-navigation";
import { GROUP_ORIGIN as composeOrigin, readNumericParam } from "./navigation";

type DiscussionComposeKind = "forum" | "group" | "note";
const composeSubtype = {
  forum: "subject_discussion",
  group: "group",
  note: "note",
} as const;
type NoteVisibility = "public" | "following" | "private";

type DiscussionComposeOption = {
  id: string;
  label: string;
  rule?: string;
  season?: string;
};

type DiscussionComposeSession = {
  kind: DiscussionComposeKind;
  id: string;
  href: string;
  ck: string;
  userId?: string;
  uploadAuthToken: string;
  title: string;
  tabs: DiscussionComposeOption[];
  episodes: DiscussionComposeOption[];
  initialTabId?: string;
  initialEpisode?: number;
  initialEpisodeTagId?: string;
  topicTag?: string;
};

type DiscussionComposeInput = {
  title: string;
  content: object;
  imageIds?: readonly string[];
  tabId?: string;
  episode?: number;
  episodeTagId?: string;
  interestTags?: readonly string[];
  anthologyId?: string | number;
  hobbit?: { title: string; sectionId?: string; recordId?: string | undefined };
  replyLimit?: string;
  visibility?: NoteVisibility;
  original?: boolean;
  sendStatus?: boolean;
  explanationTypes?: readonly string[];
  imageLayout?: "vertical" | "horizontal";
};

type DiscussionComposeImage = Record<string, unknown> & {
  id: string;
  url: string;
  src: string;
  raw_src: string;
};

const rexxar = "https://m.douban.com/rexxar/api/v2";
const uploadEndpoint = "https://upload.douban.com/j/group/topic/add_photo";
const bootstrapError = "无法读取豆瓣发讨论页面";
const loginError = "请先登录豆瓣";
const publishError = "豆瓣未确认发布结果";
const uploadError = "图片上传失败";

const asObject = (value: unknown): Record<string, unknown> | undefined =>
  isRecord(value) && !Array.isArray(value) ? value : undefined;

const readArray = (value: unknown): unknown[] =>
  Array.isArray(value) ? value : [];

const readString = (value: unknown): string | undefined =>
  typeof value === "string" && value.length > 0 ? value : undefined;

const readId = (value: unknown): string | undefined => {
  if (typeof value !== "string" && typeof value !== "number") {
    return;
  }
  const id = String(value);
  return /^\d+$/u.test(id) ? id : undefined;
};

const readPositiveInteger = (value: unknown): number | undefined => {
  const id = readId(value);
  const number = Number(id);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
};

const parseBootstrap = (doc: Document): Record<string, unknown> | undefined => {
  for (const script of doc.scripts) {
    const source = script.textContent ?? "";
    const marker = /\b__INIT_STATE__\s*=\s*(?=\{)/u.exec(source);
    if (!marker) {
      continue;
    }

    // The top-level wrapper uses bare keys and a single-quoted upload token.
    // Nested data is JSON. Read tokens without executing the page script.
    const start = marker.index + marker[0].length;
    const tokens =
      /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[A-Za-z_$][\w$]*(?=\s*:)|[{}]/gu;
    let depth = 0;
    let end = start;
    let json = "";
    for (const match of source.slice(start).matchAll(tokens)) {
      const [token] = match;
      const index = start + match.index;
      json += source.slice(end, index);
      end = index + token.length;
      if (token === "{") {
        depth += 1;
      } else if (token === "}") {
        depth -= 1;
      }
      if (token.startsWith("'")) {
        const value = token
          .slice(1, -1)
          .replaceAll(/\\'|\\"|"/gu, (char) => (char === "\\'" ? "'" : '\\"'));
        json += `"${value}"`;
      } else {
        json += /^[A-Za-z_$]/u.test(token) ? JSON.stringify(token) : token;
      }
      if (depth === 0) {
        try {
          const state = asObject(JSON.parse(json));
          // Group editors can populate a null group after the initial object.
          if (state?.group === null) {
            const assignment =
              /^\s*__INIT_STATE__\.group\s*=\s*(?<group>\{[^\r\n]*\})[ \t]*;?[ \t]*$/mu.exec(
                source.slice(end)
              );
            if (assignment?.groups?.group) {
              state.group = JSON.parse(assignment.groups.group);
            }
          }
          return state;
        } catch {
          return;
        }
      }
    }
  }
};

const readComposeUrl = (
  href: string,
  kind: DiscussionComposeKind,
  id: string
): URL => {
  const safeHref = discussionComposerUrl(href, kind, id);
  if (!safeHref) {
    throw new Error(bootstrapError);
  }
  return new URL(safeHref);
};

class DiscussionCaptchaError extends Error {
  readonly appId: string;
  readonly scriptUrl: string;

  constructor(appId: string, scriptUrl: string) {
    super("请完成安全验证后继续");
    this.name = "DiscussionCaptchaError";
    this.appId = appId;
    this.scriptUrl = scriptUrl;
  }
}

const requestOptions = (signal?: AbortSignal) => {
  signal?.throwIfAborted();
  return { acceptErrorStatus: true, ...(signal ? { signal } : {}) };
};

const requiresLogin = ({
  status,
  finalUrl,
}: {
  status: number;
  finalUrl: string;
}) => status === 401 || isDoubanLoginUrl(finalUrl);

const readResponse = (
  response: { responseText: string; status: number; finalUrl: string },
  message: string
): Record<string, unknown> => {
  if (requiresLogin(response)) {
    throw new Error(loginError);
  }
  let data: Record<string, unknown> | undefined;
  try {
    data = asObject(JSON.parse(response.responseText));
  } catch {
    throw new Error(message);
  }
  if (!data) {
    throw new Error(message);
  }
  if (Number(data.code) === 1078) {
    const extra = asObject(data.extra);
    const appId = readId(extra?.tc_app_id);
    const scriptUrl = validateCaptchaUrl(
      readString(extra?.tencent_captcha_js_url) ?? ""
    );
    if (appId && scriptUrl) {
      throw new DiscussionCaptchaError(appId, scriptUrl);
    }
  }
  const error = readString(data.localized_message) ?? readString(data.err);
  if (
    error ||
    response.status < 200 ||
    response.status >= 300 ||
    (data.code && data.code !== "0") ||
    (data.r !== undefined && data.r !== 0)
  ) {
    throw new Error(error ?? readString(data.msg) ?? message);
  }
  return data;
};

const readGroupOption = (
  value: unknown,
  label?: string,
  season?: string
): DiscussionComposeOption[] => {
  const item = asObject(value);
  const id = readId(item?.id);
  const name = label ?? readString(item?.name);
  const rule = readString(asObject(item?.rule)?.text);
  return id && name
    ? [
        {
          id,
          label: name,
          ...(rule ? { rule } : {}),
          ...(season ? { season } : {}),
        },
      ]
    : [];
};

const readGroupEpisodes = (value: unknown): DiscussionComposeOption[] =>
  readArray(value).flatMap((row) => {
    const entries = readArray(row);
    const first = asObject(entries[0]);
    const season = first?.season
      ? readString(asObject(first.episode)?.name)
      : undefined;
    return entries.flatMap((item, index) => {
      const entry = asObject(item);
      const label = season && index === 0 ? "整季" : readString(entry?.label);
      return readGroupOption(entry?.episode, label, season);
    });
  });

const readGroupOptions = (
  group: Record<string, unknown>,
  topic: Record<string, unknown> | undefined
) => {
  const tabs = readArray(group.group_tabs).flatMap((tab) =>
    readGroupOption(tab)
  );
  const episodes = readGroupEpisodes(group.topic_tags_episode);
  const selectedTags = new Set(
    readArray(topic?.topic_tags).map((tag) => readId(asObject(tag)?.id))
  );
  const initialTabId = tabs.find((tab) => selectedTags.has(tab.id))?.id;
  const initialEpisodeTagId = episodes.find((episode) =>
    selectedTags.has(episode.id)
  )?.id;
  return {
    title: readString(group.name) ?? "",
    tabs,
    episodes,
    ...(initialTabId ? { initialTabId } : {}),
    ...(initialEpisodeTagId ? { initialEpisodeTagId } : {}),
  };
};

const readForumOptions = async (
  id: string,
  ck: string,
  url: URL,
  state: Record<string, unknown>,
  topic: Record<string, unknown> | undefined,
  signal?: AbortSignal
) => {
  const subjectType =
    readString(state.subject_type) ??
    readString(topic?.subject_type) ??
    url.searchParams.get("subject_type");
  if (!subjectType || !/^[a-z_]+$/u.test(subjectType)) {
    throw new Error(bootstrapError);
  }
  const subjectUrl = new URL(`${rexxar}/${subjectType}/${id}`);
  subjectUrl.searchParams.set("ck", ck);
  const subject = readResponse(
    await gmGetResponse(subjectUrl.href, url.href, requestOptions(signal)),
    "无法读取豆瓣条目"
  );
  if (
    subject.id !== undefined &&
    subject.id !== null &&
    readId(subject.id) !== id
  ) {
    throw new Error(bootstrapError);
  }
  const episodeCount = readPositiveInteger(subject.episodes_count) ?? 0;
  const episodes = Array.from({ length: episodeCount }, (_, index) => ({
    id: String(index + 1),
    label: `第${index + 1}集`,
  }));
  const initialEpisode =
    readPositiveInteger(topic?.episode_num) ??
    readPositiveInteger(readNumericParam(url, "ep_num"));
  return {
    title: readString(subject.title) ?? "",
    tabs: [],
    episodes,
    ...(initialEpisode && initialEpisode <= episodeCount
      ? { initialEpisode }
      : {}),
  };
};

const readCredentials = (state: Record<string, unknown>) => {
  const ck = getCk();
  const rawUserId = asObject(state.user)?.id;
  const userId = readString(rawUserId)?.trim() ?? readId(rawUserId);
  if (!userId || !ck.trim()) {
    throw new Error(loginError);
  }
  return { ck, userId };
};

const ensurePostingAllowed = (kind: DiscussionComposeKind, doc: Document) => {
  if (
    kind === "group" &&
    (doc.title.includes("没有访问权限") ||
      doc.body.textContent?.includes("没有执行该操作(post)的权限"))
  ) {
    throw new Error("你暂时无法在这个小组发言，请检查入组状态和小组发言权限");
  }
};
const ensureForumSubject = (id: string, subjectId: unknown) => {
  if (
    subjectId !== undefined &&
    subjectId !== null &&
    readId(subjectId) !== id
  ) {
    throw new Error(bootstrapError);
  }
};
const ensureNoteEditor = (
  state: Record<string, unknown>,
  id: string,
  userId: string
) => {
  if (
    state.is_personal !== true ||
    state.group ||
    state.topic ||
    state.subject_id
  ) {
    throw new Error("无法读取豆瓣写日记页面");
  }
  if (/^\d+$/u.test(id) && id !== userId) {
    throw new Error("登录账号已切换，请刷新个人主页");
  }
};
const loadDiscussionComposeSession = async (
  href: string,
  kind: DiscussionComposeKind,
  id: string,
  signal?: AbortSignal
): Promise<DiscussionComposeSession> => {
  const url = readComposeUrl(href, kind, id);
  const result = await gmGetResponse(
    url.href,
    composeOrigin,
    requestOptions(signal)
  );
  signal?.throwIfAborted();
  const doc = parseHtml(result.responseText);
  if (requiresLogin(result) || hasDoubanLoginForm(doc, result.finalUrl)) {
    throw new Error(loginError);
  }
  ensurePostingAllowed(kind, doc);
  const state = parseBootstrap(doc);
  if (
    result.status < 200 ||
    result.status >= 300 ||
    !state ||
    (result.finalUrl && !discussionComposerUrl(result.finalUrl, kind, id))
  ) {
    throw new Error(bootstrapError);
  }
  const { ck, userId } = readCredentials(state);
  const group = asObject(state.group);
  const topic = asObject(state.topic);
  const topicTag =
    readString(state.topic_tag) ??
    readString(url.searchParams.get("topic_tag"));
  const base = {
    kind,
    id,
    href: url.href,
    ck,
    userId,
    uploadAuthToken: readString(state.upload_auth_token) ?? "",
    ...(topicTag ? { topicTag } : {}),
  };
  if (kind === "group") {
    if (!group || readId(group.id) !== id) {
      throw new Error(bootstrapError);
    }
    return { ...base, ...readGroupOptions(group, topic) };
  }
  if (kind === "note") {
    ensureNoteEditor(state, id, userId);
    return { ...base, id: userId, title: "", episodes: [], tabs: [] };
  }
  ensureForumSubject(id, state.subject_id ?? topic?.subject_id);
  return {
    ...base,
    ...(await readForumOptions(id, ck, url, state, topic, signal)),
  };
};

const authenticatedUrl = (session: DiscussionComposeSession): URL => {
  if (!session.ck.trim() || session.ck !== getCk()) {
    throw new Error(loginError);
  }
  return readComposeUrl(session.href, session.kind, session.id);
};

const postJson = (
  session: DiscussionComposeSession,
  url: URL,
  endpoint: string,
  body: object,
  signal?: AbortSignal
) =>
  gmPostResponse(
    endpoint,
    JSON.stringify(body),
    url.href,
    { "Content-Type": "application/json", "X-CSRF-TOKEN": session.ck },
    requestOptions(signal)
  );

const verifyDiscussionCaptcha = async (
  session: DiscussionComposeSession,
  proof: CaptchaProof,
  signal?: AbortSignal
): Promise<void> => {
  const { ticket, randstr, tc_app_id: appId } = proof;
  if (!ticket || !randstr || !readId(appId)) {
    throw new Error("验证失败");
  }
  const response = await postJson(
    session,
    authenticatedUrl(session),
    `${composeOrigin}/j/group/verify_captcha`,
    { ticket, randstr, tc_app_id: appId },
    signal
  );
  if (readResponse(response, "验证失败").r !== 0) {
    throw new Error("验证失败");
  }
};

// A captcha or a failed topic POST can follow a successful record POST.
const createHobbitRecordWriter = (session: DiscussionComposeSession) => {
  let saved: { hobbit: string; id: string; body: string } | undefined;
  return async (
    id: string | undefined,
    values: Record<string, string>,
    signal?: AbortSignal
  ) => {
    if (session.kind !== "group") {
      return;
    }
    const hasValues = Object.keys(values).length > 0;
    if (!hasValues && !saved) {
      return;
    }
    const url = authenticatedUrl(session);
    const failure = "保存小事记录失败";
    if (saved && (!hasValues || saved.hobbit !== id)) {
      const deletion = await gmPostResponse(
        `${rexxar}/hobbit/${saved.hobbit}/record/${saved.id}/delete`,
        "delete=true",
        url.href,
        {
          "Content-Type": "application/x-www-form-urlencoded",
          "X-CSRF-TOKEN": session.ck,
        },
        requestOptions(signal)
      );
      if (readResponse(deletion, failure).deleted !== true) {
        throw new Error(failure);
      }
      saved = undefined;
    }
    if (!hasValues) {
      return;
    }
    if (!id || !/^\d+$/u.test(id)) {
      throw new Error(failure);
    }
    const existing = saved;
    const params = new URLSearchParams(values);
    params.sort();
    const body = params.toString();
    if (existing?.body === body) {
      return existing.id;
    }
    const endpoint = `${rexxar}/hobbit/${id}/record${existing ? `/${existing.id}/edit` : ""}`;
    const response = await gmPostResponse(
      endpoint,
      body,
      url.href,
      {
        "Content-Type": "application/x-www-form-urlencoded",
        "X-CSRF-TOKEN": session.ck,
      },
      requestOptions(signal)
    );
    const result = readResponse(response, failure);
    const recordId = existing?.id ?? readId(result.id);
    if (!recordId || !/^\d+$/u.test(recordId)) {
      throw new Error(failure);
    }
    saved = { hobbit: id, id: recordId, body };
    return recordId;
  };
};
const discussionHobbitFields = (hobbit: DiscussionComposeInput["hobbit"]) => ({
  hobbit_tag: hobbit?.title,
  hobbit_record_id: hobbit?.recordId,
  hobbit_section_id: hobbit?.sectionId ? Number(hobbit.sectionId) : undefined,
});
const targetFields = (
  session: DiscussionComposeSession,
  input: DiscussionComposeInput
) => {
  if (session.kind === "note") {
    return {
      reply_limit: { public: "A", following: "F", private: "N" }[
        input.visibility ?? "public"
      ],
      topic_tag_ids: "",
    };
  }
  if (session.kind === "forum") {
    return {
      subject_id: session.id,
      reply_limit: input.replyLimit,
      topic_tag_ids: input.episode ? String(input.episode) : "",
    };
  }
  return {
    group_id: session.id,
    ...discussionHobbitFields(input.hobbit),
    topic_tag_ids: [input.episodeTagId, input.tabId].filter(Boolean).join(","),
  };
};
const createDiscussionTopic = async (
  session: DiscussionComposeSession,
  input: DiscussionComposeInput,
  signal?: AbortSignal
): Promise<{ url: string }> => {
  const url = authenticatedUrl(session);
  const isForum = session.kind === "forum";
  const note = session.kind === "note";
  const privateNote = note && input.visibility === "private";
  const imageIds = [...new Set(input.imageIds)];
  const body = {
    ...targetFields(session, input),
    subtype: composeSubtype[session.kind],
    title: input.title,
    content: JSON.stringify(input.content),
    image_ids: imageIds.map((id, index) => `${index + 1}_${id}`).join(","),
    ...(imageIds.length > 0
      ? { image_layout: input.imageLayout ?? "vertical" }
      : {}),
    topic_tag: session.topicTag,

    interest_tags: (input.interestTags ?? []).join("#"),
    anthology_id: input.anthologyId || undefined,

    is_event: false,
    accessible: privateNote ? "private" : "public",
    send_status: privateNote ? false : (input.sendStatus ?? true),
    explanation_types: (input.explanationTypes ?? []).join(","),
    original: input.original ?? false,
    is_activity_rule:
      url.searchParams.get("event_rule_topic")?.toLowerCase() === "true",
    enable_item_tag: Boolean(url.searchParams.get("enable_item_tag")),
  };
  const response = await postJson(
    session,
    url,
    `${rexxar}/topic/post`,
    body,
    signal
  );
  const result = readResponse(response, publishError);
  const href = readString(result.url) ?? "";
  const outputUrl = note
    ? publishedNoteUrl(href)
    : publishedDiscussionUrl(href, isForum ? session.id : undefined);
  if (!outputUrl) {
    throw new Error(publishError);
  }
  return { url: outputUrl };
};

const uploadDiscussionImage = async (
  session: DiscussionComposeSession,
  file: File,
  signal?: AbortSignal
): Promise<DiscussionComposeImage> => {
  if (!file.type.startsWith("image/")) {
    throw new Error("只支持图片上传");
  }
  if (!session.uploadAuthToken.trim()) {
    throw new Error("无法读取豆瓣图片上传凭证");
  }
  const form = new FormData();
  form.set("ck", session.ck);
  form.set("image_file", file);
  form.set("primary_color", "");
  form.set("upload_auth_token", session.uploadAuthToken);
  const response = await gmPostResponse(
    uploadEndpoint,
    form,
    authenticatedUrl(session).href,
    undefined,
    requestOptions(signal)
  );
  const result = readResponse(response, uploadError);
  const photo = asObject(result.photo);
  const id = readId(photo?.id);
  const url = readString(photo?.url);
  if (result.r !== 0 || !id || !isDoubanImageUrl(url)) {
    throw new Error(uploadError);
  }
  return { ...photo, id, url, src: url, raw_src: url };
};

export {
  composeSubtype,
  createDiscussionTopic,
  createHobbitRecordWriter,
  DiscussionCaptchaError,
  verifyDiscussionCaptcha,
  loadDiscussionComposeSession,
  uploadDiscussionImage,
};
export type {
  NoteVisibility,
  DiscussionComposeImage,
  DiscussionComposeInput,
  DiscussionComposeKind,
  DiscussionComposeOption,
  DiscussionComposeSession,
};
