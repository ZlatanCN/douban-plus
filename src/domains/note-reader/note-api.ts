import { safePhotoImageUrl } from "@/shared/components/media-responses/legacy-responses";
import { getCk, gmGetResponse, gmPostResponse } from "@/shared/utils/request";

import { canonicalNoteUrl, extractNoteId } from "./note-identity";

const DOUBAN_MAIN_ORIGIN = "https://www.douban.com";
const SHARE_RECOMMEND_URL = `${DOUBAN_MAIN_ORIGIN}/share/recommend`;
const MAX_RESHARE_LENGTH = 140;

const RESHARE_PARAM_KEYS = [
  "name",
  "redir",
  "href",
  "type",
  "image",
  "properties",
  "desc",
  "target_type",
  "target_action",
  "object_kind",
  "object_id",
  "action_props",
  "sanity_key",
] as const;

type NoteSeed = {
  author?: string;
  authorHref?: string;
  avatar?: string;
  date?: string;
  href: string;
  id: string;
  replyCount?: number | null;
  title: string;
};

type NoteTag = {
  href: string;
  label: string;
};

type NoteDetail = {
  apiPath: string;
  author: string;
  authorHref: string;
  authorId: string | null;
  avatar: string;
  bodyHtml: string;
  canCollect: boolean;
  canLike: boolean;
  canReshare: boolean;
  collected: boolean;
  collects: number;
  copyright: string;
  currentUserId: string | null;
  date: string;
  edited: boolean;
  id: string;
  ipLocation: string;
  liked: boolean;
  likes: number;
  pageHref: string;
  reshareParams: Record<string, string> | null;
  reshares: number;
  tags: NoteTag[];
  title: string;
};

const parseCount = (value: string | null | undefined): number => {
  const digits = value?.replaceAll(",", "").match(/\d+/u)?.[0];
  return digits ? Number(digits) : 0;
};

const readSafePeopleHref = (href: string | null, base: URL): string => {
  const resolved = URL.parse(href ?? "", base);
  if (
    resolved?.origin === DOUBAN_MAIN_ORIGIN &&
    resolved.pathname.startsWith("/people/")
  ) {
    return resolved.href;
  }
  return "";
};

const readPublishMeta = (
  page: Document,
  author: string
): { date: string; edited: boolean; ipLocation: string } => {
  const pubDateEl = page.querySelector(".note-header .pub-date");
  const metaContainer =
    pubDateEl?.parentElement ?? page.querySelector(".note-header > div");
  const rawPub = pubDateEl?.textContent?.trim() ?? "";
  const rawMeta = metaContainer?.textContent?.trim() ?? rawPub;
  const dateMatch = rawMeta.match(
    /\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2}(?::\d{2})?)?/u
  );
  const date = dateMatch?.[0] ?? rawPub;
  const edited = /已编辑/u.test(rawMeta);

  const explicitIp = page
    .querySelector(".note-header .ip-location")
    ?.textContent?.trim();
  if (explicitIp) {
    return { date, edited, ipLocation: explicitIp };
  }

  let remainder = rawPub;
  if (date) {
    remainder = remainder.replace(date, "");
  }
  remainder = remainder.replaceAll("已编辑", "").trim();
  if (!remainder && rawMeta) {
    remainder = rawMeta
      .replace(author, "")
      .replace(date, "")
      .replaceAll("已编辑", "")
      .replaceAll(/^[·•\s|]+|[·•\s|]+$/gu, "")
      .trim();
  }
  const ipLocation =
    remainder.length > 0 && remainder.length <= 24 ? remainder : "";
  return { date, edited, ipLocation };
};

const readHeader = (page: Document, url: URL) => {
  const title =
    page.querySelector(".note-header h1")?.textContent?.trim() ??
    page.querySelector("#content h1")?.textContent?.trim() ??
    "";
  const authorEl = page.querySelector(".note-header .note-author");
  const author = authorEl?.textContent?.trim() || "豆瓣用户";
  const authorHref = readSafePeopleHref(
    authorEl?.getAttribute("href") ?? null,
    url
  );
  const avatarSrc = page.querySelector(".note-header img")?.getAttribute("src");
  const avatar = avatarSrc ? safePhotoImageUrl(avatarSrc, url.href) : "";
  const publish = readPublishMeta(page, author);

  return {
    author,
    authorHref,
    avatar,
    title,
    ...publish,
  };
};

const readCommentsConfigIds = (
  page: Document
): { authorId: string | null; currentUserId: string | null } => {
  const script =
    [...page.scripts].find((item) => item.text.includes("_COMMENTS_CONFIG"))
      ?.text ?? "";
  if (!script) {
    return { authorId: null, currentUserId: null };
  }
  const userId =
    script.match(
      /["']?user["']?\s*:\s*\{[^}]*?["']?id["']?\s*:\s*["']?(?<id>\d+)["']?/u
    )?.groups?.id ?? null;
  const authorId =
    script.match(
      /["']?author["']?\s*:\s*\{[^}]*?["']?id["']?\s*:\s*["']?(?<id>\d+)["']?/u
    )?.groups?.id ?? null;
  return { authorId, currentUserId: userId };
};

const readReshareParams = (
  page: Document,
  url: URL
): Record<string, string> | null => {
  const link = page.querySelector<HTMLAnchorElement>(
    '.lnk-douban-sharing, a[href*="/share/recommend"]'
  );
  const resolved = URL.parse(link?.getAttribute("href") ?? "", url);
  if (!resolved || resolved.pathname !== "/share/recommend") {
    return null;
  }
  const params: Record<string, string> = {};
  for (const key of RESHARE_PARAM_KEYS) {
    const value = resolved.searchParams.get(key);
    if (value !== null) {
      params[key] = value;
    }
  }
  return Object.keys(params).length > 0 ? params : null;
};

const readSocialActions = (page: Document, url: URL, id: string) => {
  const like = page.querySelector<HTMLElement>(".react-btn[data-object_id]");
  const collection =
    [...page.scripts].find((script) =>
      /\bvar\s+__LESTA_CONFIG__\s*=/u.test(script.text)
    )?.text ?? "";
  const collectionMount = page.querySelector(".lesta-trigger-root");
  const collectCountFromConfig = collection.match(
    /\bcollectCount:\s*(?<count>\d+)/u
  )?.groups?.count;
  const collectCountFromDom = page.querySelector(
    ".lesta-trigger-count"
  )?.textContent;
  const reshareParams = readReshareParams(page, url);
  const reshareCountText = page.querySelector(".rec-num")?.textContent;

  return {
    apiPath: `note/${id}`,
    canCollect:
      Boolean(collection || collectionMount) &&
      !/\bdisabled:\s*true/u.test(collection),
    canLike: Boolean(like),
    canReshare: Boolean(reshareParams),
    collected: /\bisCollected:\s*true/u.test(collection),
    collects:
      collectCountFromConfig === undefined
        ? parseCount(collectCountFromDom)
        : Number(collectCountFromConfig),
    liked: like?.dataset.reaction_type === "1",
    likes: parseCount(like?.querySelector(".react-num")?.textContent),
    reshareParams,
    reshares: parseCount(reshareCountText),
  };
};

const readTags = (page: Document, url: URL): NoteTag[] => {
  const tags: NoteTag[] = [];
  for (const anchor of page.querySelectorAll(".mod-tags a")) {
    const label = anchor.textContent?.trim();
    const resolved = URL.parse(anchor.getAttribute("href") ?? "", url);
    if (
      label &&
      (resolved?.protocol === "https:" || resolved?.protocol === "http:")
    ) {
      tags.push({ href: resolved.href, label });
    }
  }
  return tags;
};

const readCopyright = (page: Document): string => {
  const node = page.querySelector(".copyright-claim");
  if (!node) {
    return "";
  }
  const clone = node.cloneNode(true);
  if (!(clone instanceof HTMLElement)) {
    return node.textContent?.trim() ?? "";
  }
  for (const anchor of clone.querySelectorAll("a")) {
    if (anchor.textContent?.includes("了解版权计划")) {
      anchor.remove();
    }
  }
  return clone.textContent.replaceAll(/\s+/gu, " ").trim();
};

const normalizeBodyUrls = (body: Element, url: URL): void => {
  for (const link of body.querySelectorAll("a[href]")) {
    const target = URL.parse(link.getAttribute("href") ?? "", url);
    if (target?.protocol === "https:" || target?.protocol === "http:") {
      link.setAttribute("href", target.href);
    } else {
      link.removeAttribute("href");
    }
  }
  for (const img of body.querySelectorAll("img")) {
    const raw =
      img.getAttribute("src") ??
      img.dataset.origin ??
      img.dataset.original ??
      "";
    const resolved = URL.parse(raw, url);
    if (resolved?.protocol === "https:" || resolved?.protocol === "http:") {
      img.setAttribute("src", resolved.href);
    }
  }
};

const readNoteBody = (page: Document): Element | null => {
  const candidates = [
    ...page.querySelectorAll("#link-report > .note, #link-report .note"),
    ...page.querySelectorAll('.note-container .note:not([id$="_short"])'),
  ];
  return (
    candidates.find((node) => node.innerHTML.trim().length > 0) ??
    candidates[0] ??
    null
  );
};

const readNotePage = async (
  href: string,
  signal?: AbortSignal
): Promise<NoteDetail> => {
  const expectedId = extractNoteId(href);
  if (!expectedId) {
    throw new Error("无效的日记链接");
  }
  const targetHref = canonicalNoteUrl(expectedId);
  const response = await gmGetResponse(
    targetHref,
    location.href,
    signal ? { signal } : {}
  );
  const url = new URL(response.finalUrl);
  if (extractNoteId(url.href) !== expectedId) {
    throw new Error("豆瓣将这篇日记转到了其他页面");
  }
  const page = new DOMParser().parseFromString(
    response.responseText,
    "text/html"
  );
  const body = readNoteBody(page);
  const header = readHeader(page, url);
  if (!body || !header.title) {
    throw new Error("无法读取这篇日记");
  }
  normalizeBodyUrls(body, url);

  return {
    ...header,
    ...readCommentsConfigIds(page),
    ...readSocialActions(page, url, expectedId),
    bodyHtml: body.innerHTML,
    copyright: readCopyright(page),
    id: expectedId,
    pageHref: targetHref,
    tags: readTags(page, url),
  };
};

const reshareNote = async (detail: NoteDetail, text: string): Promise<void> => {
  if (!detail.reshareParams) {
    throw new Error("这篇日记暂不支持转发");
  }
  const ck = getCk();
  if (!ck) {
    throw new Error("登录状态已过期，请刷新后重试");
  }
  const trimmed = text.trim().slice(0, MAX_RESHARE_LENGTH);
  const params = new URLSearchParams({
    ...detail.reshareParams,
    ck,
    comment: trimmed,
    text: trimmed,
  });
  const response = await gmPostResponse(
    SHARE_RECOMMEND_URL,
    params.toString(),
    detail.pageHref,
    { "X-Requested-With": "XMLHttpRequest" }
  );
  const finalUrl = URL.parse(response.finalUrl);
  if (finalUrl?.pathname.includes("/accounts/login")) {
    throw new Error("请先登录豆瓣账号");
  }
};

export { MAX_RESHARE_LENGTH, readNotePage, reshareNote };
export type { NoteDetail, NoteSeed, NoteTag };
