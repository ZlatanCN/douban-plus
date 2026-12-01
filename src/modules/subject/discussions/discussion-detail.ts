import {
  extractLegacyResponses,
  safePhotoImageUrl,
} from "@/shared/components/media-responses/legacy-responses";
import { getCk, gmGetResponse, gmPost } from "@/shared/utils/request";

const readByline = (page: Document, url: URL) => {
  const author = page.querySelector(
    ".post-author-name a, #topic-content .from a"
  );
  const authorUrl = URL.parse(author?.getAttribute("href") || "", url);
  const avatar = page.querySelector(
    ".post-author-avatar img, #topic-content .user-face img"
  );
  const avatarSrc = avatar?.getAttribute("src");
  return {
    author: author?.textContent?.trim() || "豆瓣用户",
    authorHref:
      authorUrl?.origin === "https://www.douban.com" &&
      authorUrl.pathname.startsWith("/people/")
        ? authorUrl.href
        : "",
    avatar: avatarSrc ? safePhotoImageUrl(avatarSrc, url.href) : "",
    time:
      page
        .querySelector(".post-publish-date, #topic-content .create-time")
        ?.textContent?.trim() ?? "",
  };
};

const readDiscussionActions = (page: Document, url: URL) => {
  const like = page.querySelector<HTMLElement>(".react-btn[data-object_id]");
  const collection =
    [...page.scripts].find((script) =>
      /\bvar\s+__LESTA_CONFIG__\s*=/u.test(script.text)
    )?.text ?? "";
  const group = url.hostname === "www.douban.com";
  const id = url.pathname.match(/\/(?<id>\d+)\/?$/u)?.groups?.id ?? "";
  const apiPath = `${group ? "group/topic" : "forum_topic"}/${id}`;
  // Douban can ship the collection mount before it provides the runtime config.
  const collectionMount = page.querySelector(".lesta-trigger-root");

  return {
    apiPath,
    canCollect:
      Boolean(collection || collectionMount) &&
      !/\bdisabled:\s*true/u.test(collection),
    canLike: Boolean(like),
    collected: /\bisCollected:\s*true/u.test(collection),
    liked: like?.dataset.reaction_type === "1",
    likes: Number(like?.querySelector(".react-num")?.textContent?.trim()) || 0,
  };
};

const readDiscussionPage = async (href: string, signal?: AbortSignal) => {
  const requested = new URL(href);
  const response = await gmGetResponse(
    href,
    location.href,
    signal ? { signal } : {}
  );
  const url = new URL(response.finalUrl);
  if (
    url.origin !== requested.origin ||
    url.pathname.replace(/\/$/u, "") !== requested.pathname.replace(/\/$/u, "")
  ) {
    throw new Error("豆瓣将此讨论转到了其他页面");
  }
  const page = new DOMParser().parseFromString(
    response.responseText,
    "text/html"
  );
  const body = page.querySelector(
    ".post-content #link-report > div:not(.post-author), #topic-content #link-report .rich-content"
  );
  const title = page.querySelector("#content h1")?.textContent?.trim();
  if (!body || !title) {
    throw new Error("无法读取这篇讨论");
  }

  // The shared HTML renderer sanitizes the body. Resolve relative URLs against
  // the topic page before handing it to that renderer.
  for (const link of body.querySelectorAll("a[href]")) {
    const target = URL.parse(link.getAttribute("href") || "", url);
    if (target?.protocol === "https:" || target?.protocol === "http:") {
      link.setAttribute("href", target.href);
    } else {
      link.removeAttribute("href");
    }
  }
  return {
    ...readByline(page, url),
    ...readDiscussionActions(page, url),
    body: body.innerHTML,
    responses: extractLegacyResponses(page, url),
    title,
  };
};

type DiscussionDetail = Awaited<ReturnType<typeof readDiscussionPage>>;

type DiscussionList = {
  id: string;
  title: string;
  is_collected: boolean;
  cover?: string;
};

type DoulistPayload = {
  id: string | number;
  title: string;
  is_collected: boolean;
  cover_url?: string;
};

const toDiscussionList = (list: DoulistPayload): DiscussionList => ({
  id: String(list.id),
  title: list.title,
  is_collected: list.is_collected,
  ...(list.cover_url
    ? { cover: safePhotoImageUrl(list.cover_url, "https://www.douban.com/") }
    : {}),
});

const discussionApi = async <T>(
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
      referrerPolicy: "unsafe-url",
      headers: { Accept: "application/json, text/plain, */*", ...headers },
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

const setDiscussionLike = async (apiPath: string, liked: boolean) => {
  const result = await discussionApi<{ reaction_type?: number }>(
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

const setDiscussionCommentLike = async (
  apiPath: string,
  commentId: string,
  liked: boolean,
  referer: string
): Promise<number | undefined> => {
  const group = apiPath.startsWith("group/topic/");
  const topicId = apiPath.split("/").at(-1);
  const endpoint = group
    ? `https://www.douban.com/j/group/topic/${topicId}/add_comment_reaction`
    : `https://movie.douban.com/j/discussion/${topicId}/add_comment_vote`;
  const body = new URLSearchParams({ cid: commentId, ck: getCk() });
  if (group) {
    body.set("reaction_type", liked ? "1" : "0");
  }
  const result: { r?: number; count?: number } = JSON.parse(
    await gmPost(endpoint, body.toString(), referer, {
      "X-Requested-With": "XMLHttpRequest",
    })
  );
  if (group ? result.r !== 0 : !result.r) {
    throw new Error("豆瓣没有确认回应的点赞状态");
  }
  return Number.isFinite(result.count) ? result.count : undefined;
};

const readDiscussionLists = async (apiPath: string, start: number) => {
  const params = new URLSearchParams({
    start: String(start),
    count: "10",
    ck: getCk(),
  });
  const result = await discussionApi<{
    doulists: DoulistPayload[];
    total: number;
  }>(`${apiPath}/available_doulists?${params}`, "无法加载豆列，请重试");
  const nextStart = start + result.doulists.length;
  return {
    lists: result.doulists
      .filter((list) => String(list.id) !== "0")
      .map(toDiscussionList),
    nextStart: nextStart > start && nextStart < result.total ? nextStart : null,
  };
};

const createDiscussionList = async (title: string, cover: File | null) => {
  const fields = { title, desc: "", is_private: "false", type: "" };
  const body = cover ? new FormData() : new URLSearchParams(fields);
  if (cover && body instanceof FormData) {
    for (const [key, value] of Object.entries(fields)) {
      body.set(key, value);
    }
    body.set("avatar", cover);
  } else {
    body.set("avatar", "");
  }
  const result = await discussionApi<Partial<DoulistPayload>>(
    "doulist/create",
    "创建豆列失败，请重试",
    body,
    { "X-CSRF-TOKEN": getCk() }
  );
  if (!result?.id || String(result.id) === "0") {
    throw new Error("豆瓣没有返回新豆列");
  }
  return toDiscussionList({
    ...result,
    id: result.id,
    title: result.title || title,
    is_collected: false,
  });
};

const setDiscussionCollection = async (
  apiPath: string,
  list: DiscussionList,
  reason: string
) => {
  const body = list.is_collected ? new URLSearchParams() : new FormData();
  body.set("doulist_id", list.id);
  if (!list.is_collected && reason) {
    body.set("comment", reason);
  }
  const action = list.is_collected ? "uncollect" : "collect";
  const result = await discussionApi<{ is_collected?: boolean }>(
    `${apiPath}/${action}`,
    "收藏操作失败，请重试",
    body,
    { "X-CSRF-TOKEN": getCk() }
  );
  return result.is_collected;
};

export {
  createDiscussionList,
  readDiscussionLists,
  readDiscussionPage,
  setDiscussionCollection,
  setDiscussionCommentLike,
  setDiscussionLike,
};
export type { DiscussionDetail, DiscussionList };
