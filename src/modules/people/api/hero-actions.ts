import { getCk } from "@/shared/utils/request";

import type { PeopleFollowGroup, PeopleIdentity } from "../domain";
import { extractIdentity, parseFollowGroups } from "../extract/identity";

class PeopleAuthRequiredError extends Error {
  override readonly name = "PeopleAuthRequiredError";
}

type DoubanActionPayload = {
  code?: unknown;
  data?: unknown;
  err?: unknown;
  error?: unknown;
  msg?: unknown;
  r?: unknown;
  reshare_id?: unknown;
  result?: unknown;
};

const ALLOWED_ACTION_HOSTNAME = "www.douban.com";
const HTML_DOCUMENT_PATTERN =
  /^\s*(?:<!doctype\b|<html\b|<head\b|<body\b|<script\b|<div\b|<form\b)/iu;
const LOGIN_HTML_PATTERN =
  /accounts\.douban\.com\/passport\/login|\/passport\/login|name=["']form_email["']|id=["']login[-_]|<title>[^<]*登录[^<]*<\/title>|请先登录|请登录|未登录/iu;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isLoginRedirectUrl = (rawUrl: string | null | undefined): boolean => {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return false;
  }
  try {
    const parsed = new URL(trimmed, "https://www.douban.com");
    return (
      parsed.hostname === "accounts.douban.com" ||
      /\/passport\/login/u.test(parsed.pathname)
    );
  } catch {
    return false;
  }
};

const assertAuthenticatedResponse = (response: Response): void => {
  if (
    response.status === 401 ||
    response.status === 403 ||
    isLoginRedirectUrl(response.url)
  ) {
    throw new PeopleAuthRequiredError("登录状态已失效，请重新登录后再试");
  }
};

const isHtmlLoginResponse = (text: string): boolean =>
  HTML_DOCUMENT_PATTERN.test(text) && LOGIN_HTML_PATTERN.test(text);

const resolvePeopleCk = (fallbackCk?: string | null): string =>
  getCk() || fallbackCk?.trim() || "";

const requirePeopleCk = (fallbackCk?: string | null): string => {
  const ck = resolvePeopleCk(fallbackCk);
  if (!ck) {
    throw new PeopleAuthRequiredError("请先登录豆瓣后再试");
  }
  return ck;
};

const resolveSafeActionUrl = (
  actionUrl: string | null | undefined,
  fallbackPath: string
): string => {
  const trimmed = actionUrl?.trim();
  if (!trimmed) {
    return fallbackPath;
  }
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      parsed.hostname === ALLOWED_ACTION_HOSTNAME
    ) {
      return parsed.href;
    }
  } catch {
    return fallbackPath;
  }
  return fallbackPath;
};

const mapDoubanErrorMessage = (
  data: DoubanActionPayload | null,
  fallbackMessage: string
): string => {
  if (!data) {
    return fallbackMessage;
  }
  if (data.msg === "need_captcha") {
    return "操作需要安全验证，请前往豆瓣原生页面完成";
  }
  if (data.msg === "readonly") {
    return "当前账号处于只读状态，暂无法操作";
  }
  if (typeof data.msg === "string" && data.msg.trim()) {
    return data.msg.trim();
  }
  if (typeof data.error === "string" && data.error.trim()) {
    return data.error.trim();
  }
  return fallbackMessage;
};

const parseActionPayloadText = (text: string): DoubanActionPayload | null => {
  const trimmed = text.trim();
  if (!trimmed || !trimmed.startsWith("{")) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return isRecord(parsed) ? (parsed as DoubanActionPayload) : null;
  } catch {
    return null;
  }
};

const hasStandardError = (data: DoubanActionPayload): boolean => {
  if (data.r !== undefined && data.r !== 0 && data.r !== "0") {
    return true;
  }
  if (data.code !== undefined && data.code !== 0 && data.code !== "0") {
    return true;
  }
  if (data.result === false) {
    return true;
  }
  return typeof data.err === "string" && Boolean(data.err) && data.err !== "ok";
};

const fetchDoubanText = async (
  input: string,
  init: RequestInit,
  fallbackMessage: string
): Promise<string> => {
  const response = await fetch(input, init);
  assertAuthenticatedResponse(response);
  const text = await response.text();
  if (isHtmlLoginResponse(text)) {
    throw new PeopleAuthRequiredError("登录状态已失效，请重新登录后再试");
  }
  if (!response.ok) {
    throw new Error(`${fallbackMessage}（${response.status}）`);
  }
  return text;
};

const postDoubanFormRaw = async (
  url: string,
  params: Record<string, string>,
  fallbackMessage: string,
  extraHeaders?: Record<string, string>
): Promise<{ payload: DoubanActionPayload | null; text: string }> => {
  const text = await fetchDoubanText(
    url,
    {
      body: new URLSearchParams(params),
      credentials: "include",
      headers: {
        "X-Requested-With": "XMLHttpRequest",
        ...extraHeaders,
      },
      method: "POST",
    },
    fallbackMessage
  );

  return {
    payload: parseActionPayloadText(text),
    text,
  };
};

const postDoubanForm = async (
  url: string,
  params: Record<string, string>,
  fallbackMessage: string,
  requireResultTrue = false,
  extraHeaders?: Record<string, string>
): Promise<DoubanActionPayload | null> => {
  const { payload } = await postDoubanFormRaw(
    url,
    params,
    fallbackMessage,
    extraHeaders
  );
  if (!payload) {
    if (requireResultTrue) {
      throw new Error(fallbackMessage);
    }
    return null;
  }

  if (
    hasStandardError(payload) ||
    (requireResultTrue && payload.result !== true)
  ) {
    throw new Error(mapDoubanErrorMessage(payload, fallbackMessage));
  }
  return payload;
};

const savePeopleSignature = async ({
  actionUrl,
  ck,
  id,
  signature,
}: {
  actionUrl?: string | null;
  ck?: string | null;
  id: string;
  signature: string;
}): Promise<void> => {
  const resolvedCk = requirePeopleCk(ck);
  const url = resolveSafeActionUrl(
    actionUrl,
    `/j/people/${encodeURIComponent(id)}/edit_signature`
  );
  await postDoubanForm(
    url,
    { ck: resolvedCk, signature },
    "签名档保存失败，请重试"
  );
};

const savePeopleBio = async ({
  actionUrl,
  bio,
  ck,
  id,
}: {
  actionUrl?: string | null;
  bio: string;
  ck?: string | null;
  id: string;
}): Promise<void> => {
  const resolvedCk = requirePeopleCk(ck);
  const url = resolveSafeActionUrl(
    actionUrl,
    `/j/people/${encodeURIComponent(id)}/edit_intro`
  );
  await postDoubanForm(
    url,
    { ck: resolvedCk, intro: bio },
    "个人简介保存失败，请重试"
  );
};

const togglePeopleFollow = async ({
  ck,
  id,
  nextFollowing,
}: {
  ck?: string | null;
  id: string;
  nextFollowing: boolean;
}): Promise<void> => {
  const resolvedCk = requirePeopleCk(ck);
  if (nextFollowing) {
    await postDoubanForm(
      "/j/contact/addcontact",
      { ck: resolvedCk, people: id },
      "关注失败，请重试",
      true
    );
    return;
  }
  await postDoubanForm(
    "/j/contact/removecontact",
    { ck: resolvedCk, people: id },
    "取消关注失败，请重试"
  );
};

const fetchPeopleDocument = async ({
  id,
  signal,
}: {
  id: string;
  signal?: AbortSignal;
}): Promise<{ doc: Document; pathname: string } | null> => {
  if (!id) {
    return null;
  }
  const path = `/people/${encodeURIComponent(id)}/`;
  const response = await fetch(path, {
    credentials: "include",
    ...(signal ? { signal } : {}),
  });
  assertAuthenticatedResponse(response);
  if (!response.ok) {
    return null;
  }
  const html = await response.text();
  if (isHtmlLoginResponse(html)) {
    throw new PeopleAuthRequiredError("登录状态已失效，请重新登录后再试");
  }
  return {
    doc: new DOMParser().parseFromString(html, "text/html"),
    pathname: response.url ? new URL(response.url).pathname : path,
  };
};

const fetchPeopleIdentity = async ({
  id,
  signal,
}: {
  id: string;
  signal?: AbortSignal;
}): Promise<PeopleIdentity | null> => {
  const page = await fetchPeopleDocument({ id, ...(signal ? { signal } : {}) });
  if (!page) {
    return null;
  }
  const { doc, pathname } = page;
  const headerEl = doc.querySelector("#db-usr-profile");
  const profileEl = doc.querySelector("#profile");
  if (!headerEl || !profileEl) {
    return null;
  }
  return extractIdentity(doc, headerEl, profileEl, pathname);
};

const fetchPeopleFollowGroups = async ({
  id,
  signal,
}: {
  id: string;
  signal?: AbortSignal;
}): Promise<PeopleFollowGroup[]> => {
  if (!id) {
    return [];
  }
  try {
    const page = await fetchPeopleDocument({
      id,
      ...(signal ? { signal } : {}),
    });
    if (!page) {
      return [];
    }
    const { doc } = page;
    return parseFollowGroups(doc.querySelector("#profile .user-opt") ?? doc);
  } catch (error) {
    if (error instanceof PeopleAuthRequiredError) {
      throw error;
    }
    return [];
  }
};

const togglePeopleFollowGroup = async ({
  ck,
  groupId,
  id,
  nextChecked,
}: {
  ck?: string | null;
  groupId: string;
  id: string;
  nextChecked: boolean;
}): Promise<void> => {
  const resolvedCk = requirePeopleCk(ck);
  await postDoubanForm(
    `/j/contact/${nextChecked ? "addtotag" : "removefromtag"}`,
    { ck: resolvedCk, people: id, tag: groupId },
    "关注分组更新失败，请重试",
    true
  );
};

const setPeopleBlacklist = async ({
  ck,
  id,
  nextBlocked,
  unbanHref,
}: {
  ck?: string | null;
  id: string;
  nextBlocked: boolean;
  unbanHref?: string | null;
}): Promise<void> => {
  const resolvedCk = requirePeopleCk(ck);
  if (nextBlocked) {
    await postDoubanForm(
      "/j/contact/addtoblacklist",
      { ck: resolvedCk, people: id },
      "加入黑名单失败，请重试",
      true
    );
    return;
  }

  const safeUnbanUrl = resolveSafeActionUrl(unbanHref, "/j/contact/unban");
  const parsedUnban = new URL(safeUnbanUrl, "https://www.douban.com");
  if (
    parsedUnban.pathname === "/contacts/blacklist" &&
    Boolean(parsedUnban.searchParams.get("remove"))
  ) {
    await fetchDoubanText(
      safeUnbanUrl,
      {
        credentials: "include",
        method: "GET",
      },
      "移出黑名单失败"
    );
    return;
  }

  const targetUrl = parsedUnban.pathname.startsWith("/j/contact/")
    ? safeUnbanUrl
    : "/j/contact/unban";
  await postDoubanForm(
    targetUrl,
    { ck: resolvedCk, people: id },
    "移出黑名单失败，请重试"
  );
};

export {
  assertAuthenticatedResponse,
  fetchDoubanText,
  fetchPeopleFollowGroups,
  fetchPeopleIdentity,
  hasStandardError,
  isHtmlLoginResponse,
  isRecord,
  mapDoubanErrorMessage,
  parseActionPayloadText,
  PeopleAuthRequiredError,
  postDoubanForm,
  postDoubanFormRaw,
  requirePeopleCk,
  resolvePeopleCk,
  resolveSafeActionUrl,
  savePeopleBio,
  savePeopleSignature,
  setPeopleBlacklist,
  togglePeopleFollow,
  togglePeopleFollowGroup,
};
