import { $$, safeText } from "@/shared/utils/dom";

import type {
  PhotoComment,
  PhotoCommentForm,
  PhotoCommentReply,
  PhotoDetail,
  PhotoFavoriteAction,
  PhotoRecommendationForm,
} from "./types";

const photoPageUrl = (value: string, baseHref?: string): URL | null => {
  try {
    const url = new URL(value, baseHref);
    const isMoviePhoto =
      url.origin === "https://movie.douban.com" &&
      /^\/photos\/photo\/\d+\/?$/u.test(url.pathname);
    const isPersonagePhoto =
      url.origin === "https://www.douban.com" &&
      /^\/personage\/\d+\/photo\/\d+\/?$/u.test(url.pathname);
    if (!(isMoviePhoto || isPersonagePhoto) || url.username || url.password) {
      return null;
    }
    url.hash = "";
    return url;
  } catch {
    return null;
  }
};

const safePhotoImageUrl = (value: string, baseHref: string): string => {
  try {
    const url = new URL(value, baseHref);
    return url.protocol === "https:" && url.hostname.endsWith(".doubanio.com")
      ? url.href
      : "";
  } catch {
    return "";
  }
};

const safePersonHref = (value: string, baseHref: string): string => {
  try {
    const url = new URL(value, baseHref);
    return url.protocol === "https:" && url.hostname === "www.douban.com"
      ? url.href
      : "";
  } catch {
    return "";
  }
};

const safeLoginHref = (value: string, baseHref: string): string => {
  try {
    const url = new URL(value, baseHref);
    return url.protocol === "https:" &&
      (url.hostname === "accounts.douban.com" ||
        url.hostname === "www.douban.com") &&
      /login/u.test(url.pathname)
      ? url.href
      : "";
  } catch {
    return "";
  }
};

const countFromText = (value: string | null | undefined): number => {
  const match = value?.match(/[\d,]+/u)?.[0];
  const count = Number(match?.replaceAll(",", ""));
  return Number.isSafeInteger(count) && count >= 0 ? count : 0;
};

const commentRepliesFromElement = (
  item: Element,
  baseHref: string
): PhotoCommentReply[] =>
  $$(".reply-quote", item).flatMap((reply) => {
    const authorAnchor =
      reply.querySelector<HTMLAnchorElement>(".pubdate a[href]");
    const content =
      safeText(reply.querySelector(".all")) ||
      safeText(reply.querySelector(".short"));
    if (!content) {
      return [];
    }
    return [
      {
        author: safeText(authorAnchor) || "豆瓣用户",
        authorHref: authorAnchor
          ? safePersonHref(authorAnchor.href, baseHref)
          : "",
        content,
      },
    ];
  });

const photoCommentsFromDocument = (
  doc: Document,
  baseHref: string,
  start: number
): PhotoComment[] =>
  $$<HTMLElement>("#comments > .comment-item", doc).flatMap((item) => {
    const author = item.querySelector<HTMLAnchorElement>(
      ".content > .author a[href]"
    );
    const authorName = safeText(author) || "豆瓣用户";
    const paragraphs = $$(".content > p", item).map(safeText).filter(Boolean);
    const content = paragraphs.join("\n");
    if (!content) {
      return [];
    }

    const avatar = item.querySelector<HTMLImageElement>(".pic img[src]");
    const id = item.dataset.cid || item.id;
    return [
      {
        author: authorName,
        authorHref: author ? safePersonHref(author.href, baseHref) : "",
        avatarSrc: avatar
          ? safePhotoImageUrl(avatar.getAttribute("src") || "", baseHref)
          : "",
        content,
        id,
        replies: commentRepliesFromElement(item, baseHref),
        start,
        time: safeText(item.querySelector(".content > .author span")),
      },
    ];
  });

const commentFormFromDocument = (
  doc: Document,
  pageUrl: URL
): PhotoCommentForm | null => {
  const form = doc.querySelector<HTMLFormElement>(
    "#add_comment form[name='comment_form']"
  );
  if (!form) {
    return null;
  }

  const actionHref = form.getAttribute("action") || "";
  const ck = form.querySelector<HTMLInputElement>("input[name='ck']")?.value;
  const action = new URL(actionHref, pageUrl);
  const expectedPath = `${pageUrl.pathname.replace(/\/$/u, "")}/add_comment`;
  if (
    action.origin !== pageUrl.origin ||
    action.pathname !== expectedPath ||
    !ck
  ) {
    return null;
  }

  return {
    action: action.href,
    ck,
    kind: "legacy",
    pageHref: pageUrl.href,
    start:
      form.querySelector<HTMLInputElement>("input[name='start']")?.value || "0",
  };
};

const photoFavoriteActionFromDocument = (
  doc: Document,
  pageUrl: URL
): PhotoFavoriteAction | null => {
  const link = doc.querySelector<HTMLAnchorElement>(
    ".movie-bar-fav a.fav-add, .movie-bar-fav a.fav-cancel"
  );
  const photoId = pageUrl.pathname.match(/^\/photos\/photo\/(?<id>\d+)\/?$/u)
    ?.groups?.id;
  if (!link || !photoId) {
    return null;
  }

  const fieldNames = [
    "user_id",
    "name",
    "type",
    "desc",
    "href",
    "image",
    "properties",
    "text",
    "apikey",
    "object_kind",
    "object_id",
    "target_type",
    "target_action",
    "action_props",
    "tid",
    "sanity_key",
    "update_num",
    "tag_align",
    "privacy",
    "tkind",
  ];
  const fields = Object.fromEntries(
    fieldNames.flatMap((name) => {
      const value = link.getAttribute(`data-${name}`);
      return value === null ? [] : [[name, value]];
    })
  );
  const targetHref = photoPageUrl(fields.href || "");
  if (
    fields.object_id !== photoId ||
    fields.target_type !== "fav" ||
    fields.target_action === undefined ||
    targetHref?.pathname !== pageUrl.pathname
  ) {
    return null;
  }

  return {
    count: countFromText(
      doc.querySelector(".movie-bar-fav .fav-num")?.textContent
    ),
    fields,
    isLiked: link.classList.contains("fav-cancel"),
  };
};

const isValidRecommendationTarget = (
  action: URL,
  redir: URL,
  photoId: string,
  pageUrl: URL,
  targetId: string,
  targetType: string
): boolean =>
  action.origin === pageUrl.origin &&
  action.pathname === "/j/share" &&
  targetId === photoId &&
  targetType === "4" &&
  redir.origin === pageUrl.origin &&
  redir.pathname === `/photos/photo/${photoId}/vote`;

const photoRecommendationFormFromDocument = (
  doc: Document,
  pageUrl: URL
): PhotoRecommendationForm | null => {
  const photoId = pageUrl.pathname.match(/^\/photos\/photo\/(?<id>\d+)\/?$/u)
    ?.groups?.id;
  const template =
    doc.querySelector<HTMLScriptElement>("#movie-share")?.textContent;
  if (!photoId || !template) {
    return null;
  }

  const templateDoc = new DOMParser().parseFromString(template, "text/html");
  const form = templateDoc.querySelector<HTMLFormElement>("form.movie-share");
  if (!form) {
    return null;
  }

  const field = (name: string): string =>
    form.querySelector<HTMLInputElement>(`input[name='${name}']`)?.value || "";
  const action = new URL(form.getAttribute("action") || "", pageUrl);
  const redir = new URL(field("redir"), pageUrl);
  const rawMaxLength = countFromText(
    templateDoc.querySelector(".avail-num-indicator")?.textContent
  );
  const targetId = field("target-id");
  const targetType = field("target-type");

  if (
    !isValidRecommendationTarget(
      action,
      redir,
      photoId,
      pageUrl,
      targetId,
      targetType
    )
  ) {
    return null;
  }

  const broadcast = form.querySelector<HTMLInputElement>(
    "input[name='share-shuo']"
  );

  return {
    action: action.href,
    broadcastDefault: Boolean(broadcast?.checked),
    broadcastValue: broadcast?.value || "douban",
    ck: field("ck"),
    count: countFromText(
      doc.querySelector(".movie-bar-rec .rec-num")?.textContent
    ),
    description: field("desc"),
    maxLength: rawMaxLength > 0 && rawMaxLength <= 1000 ? rawMaxLength : 140,
    pageHref: pageUrl.href,
    photoId,
    redir: redir.href,
    targetType,
    title: field("title"),
  };
};

const photoPaginationFromDocument = (
  doc: Document,
  pageUrl: URL,
  commentCount: number
) => {
  const currentStart = Number(pageUrl.searchParams.get("start") || "0");
  const pageHrefs = new Map<number, string>([[currentStart, pageUrl.href]]);
  for (const link of $$<HTMLAnchorElement>(".paginator a[href]", doc)) {
    const target = photoPageUrl(link.href);
    if (!target || target.pathname !== pageUrl.pathname) {
      continue;
    }
    const start = Number(target.searchParams.get("start") || "0");
    if (Number.isSafeInteger(start) && start >= 0) {
      pageHrefs.set(start, target.href);
    }
  }

  const starts = [...pageHrefs.keys()].toSorted((left, right) => left - right);
  const lastStart = Math.max(...starts);
  const nextStarts = starts.filter((start) => start > currentStart);
  const nextStart = nextStarts.length ? Math.min(...nextStarts) : null;

  return {
    lastPageHref: pageHrefs.get(lastStart) || pageUrl.href,
    nextPageHref: nextStart === null ? "" : pageHrefs.get(nextStart) || "",
    pageCount: starts.length,
    pageNumber: Math.max(1, starts.indexOf(currentStart) + 1),
    totalComments:
      currentStart === lastStart ? currentStart + commentCount : null,
  };
};

const extractPhotoDetail = (
  html: string,
  pageHref: string
): PhotoDetail | null => {
  const pageUrl = photoPageUrl(pageHref);
  if (!pageUrl) {
    return null;
  }

  const doc = new DOMParser().parseFromString(html, "text/html");
  const mainImage = doc.querySelector<HTMLImageElement>("a.mainphoto img[src]");
  const previewSrc = safePhotoImageUrl(
    mainImage?.getAttribute("src") || "",
    pageUrl.href
  );
  const [largeImageAnchor] = $$<HTMLAnchorElement>(
    "a[href*='/view/photo/xl/']",
    doc
  );
  const fullImageSrc = largeImageAnchor
    ? safePhotoImageUrl(largeImageAnchor.href, pageUrl.href) || previewSrc
    : previewSrc;
  if (!previewSrc || !fullImageSrc) {
    return null;
  }

  const loginLink = $$<HTMLAnchorElement>("#add_comment a[href]", doc).find(
    (link) => safeLoginHref(link.href, pageUrl.href) !== ""
  );
  const currentStart = Number(pageUrl.searchParams.get("start") || "0");
  const comments = photoCommentsFromDocument(doc, pageUrl.href, currentStart);

  return {
    commentForm: commentFormFromDocument(doc, pageUrl),
    comments,
    favoriteAction: photoFavoriteActionFromDocument(doc, pageUrl),
    fullImageSrc,
    loginHref: loginLink ? safeLoginHref(loginLink.href, pageUrl.href) : "",
    pageHref: pageUrl.href,
    pagination: photoPaginationFromDocument(doc, pageUrl, comments.length),
    previewSrc,
    recommendationForm: photoRecommendationFormFromDocument(doc, pageUrl),
  };
};

export { extractPhotoDetail, photoPageUrl };
