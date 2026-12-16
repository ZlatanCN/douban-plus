import {
  extractLegacyResponses,
  safePhotoImageUrl,
} from "@/shared/components/media-responses/legacy-responses";
import { getCk, gmGetResponse, gmPost } from "@/shared/utils/request";
import type { RexxarCommentTopic } from "@/shared/utils/rexxar-comments";

const modernDiscussionTopic = (url: URL): RexxarCommentTopic | null => {
  const id = url.pathname.match(/^\/topic\/(?<id>\d+)\/?$/u)?.groups?.id;
  return url.origin === "https://www.douban.com" && id
    ? { id, kind: "group/topic", pageHref: url.href }
    : null;
};

const readByline = (page: Document, url: URL) => {
  const author = page.querySelector(
    ".post-author-name a, #topic-content .from a, #topic-content .author-name"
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

const fetchDiscussionDocument = async (href: string, signal?: AbortSignal) => {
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
  return {
    page: new DOMParser().parseFromString(response.responseText, "text/html"),
    url,
  };
};

const readDiscussionResponses = async (href: string, signal?: AbortSignal) => {
  const { page, url } = await fetchDiscussionDocument(href, signal);
  if (!page.querySelector("#comments")) {
    throw new Error("无法读取讨论回应");
  }
  return extractLegacyResponses(page, url);
};

const readDiscussionPage = async (href: string, signal?: AbortSignal) => {
  const { page, url } = await fetchDiscussionDocument(href, signal);
  const body = page.querySelector(
    ".post-content #link-report > div:not(.post-author), #topic-content #link-report .rich-content, #topic-content .topic-richtext"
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
    responses: modernDiscussionTopic(url)
      ? null
      : extractLegacyResponses(page, url),
    title,
  };
};

type DiscussionDetail = Awaited<ReturnType<typeof readDiscussionPage>>;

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

export {
  modernDiscussionTopic,
  readDiscussionPage,
  readDiscussionResponses,
  setDiscussionCommentLike,
};
export type { DiscussionDetail };
