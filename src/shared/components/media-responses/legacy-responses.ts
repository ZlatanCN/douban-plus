import { $$, safeText } from "@/shared/utils/dom";
import { gmPostResponse } from "@/shared/utils/request";

import type {
  MediaComment,
  MediaCommentForm,
  MediaCommentReply,
  MediaCommentReplyTarget,
  MediaResponseData,
} from "./types";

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

const commentRepliesFromElement = (
  item: Element,
  baseHref: string
): MediaCommentReply[] =>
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

const commentsFromDocument = (
  doc: Document,
  baseHref: string,
  start: number
): MediaComment[] =>
  $$<HTMLElement>("#comments > .comment-item", doc).flatMap((item) => {
    const author = item.querySelector<HTMLAnchorElement>(
      ".content > .author a[href*='/people/'], .reply-doc h4 a[href*='/people/']"
    );
    const authorName = safeText(author) || "豆瓣用户";
    const paragraphs = $$(".content > p, .reply-content .markdown > p", item)
      .map(safeText)
      .filter(Boolean);
    const content = paragraphs.join("\n");
    const images = [
      ...new Set(
        $$<HTMLImageElement>(
          ".cmt-img img:not(.loading), .reply-content .image-wrapper img:not(.loading)",
          item
        )
          .map((image) =>
            safePhotoImageUrl(
              image.dataset.orig || image.getAttribute("src") || "",
              baseHref
            )
          )
          .filter((src) => src && !/\/loading\.gif(?:[?#]|$)/iu.test(src))
      ),
    ];
    if (!content && !images.length) {
      return [];
    }

    const avatar = item.querySelector<HTMLImageElement>(
      ".pic img[src], .user-face img[src]"
    );
    const id = item.dataset.cid || item.id;
    const voteControl = item.querySelector(
      ".op-lnks .comment-vote, .operation-div .comment-vote.lnk-reaction"
    );
    const voteText = safeText(voteControl);
    const vote = voteControl
      ? {
          count:
            Number(voteText.match(/\d[\d,]*/u)?.[0]?.replaceAll(",", "")) || 0,
          liked: voteText.startsWith("已赞"),
        }
      : undefined;
    return [
      {
        author: authorName,
        authorHref: author ? safePersonHref(author.href, baseHref) : "",
        avatarSrc: avatar
          ? safePhotoImageUrl(avatar.getAttribute("src") || "", baseHref)
          : "",
        content,
        id,
        ...(images.length ? { images } : {}),
        replies: commentRepliesFromElement(item, baseHref),
        start,
        time: safeText(
          item.querySelector(".content > .author span, .reply-doc .pubtime")
        ),
        ...(vote ? { vote } : {}),
      },
    ];
  });

const commentFormFromDocument = (
  doc: Document,
  pageUrl: URL
): MediaCommentForm | null => {
  const form = doc.querySelector<HTMLFormElement>("form[name='comment_form']");
  if (!form) {
    return null;
  }

  const actionHref = form.getAttribute("action") || "";
  const ck = form.querySelector<HTMLInputElement>("input[name='ck']")?.value;
  const base = new URL(pageUrl);
  base.pathname = `${base.pathname.replace(/\/$/u, "")}/`;
  const action = URL.parse(actionHref, base);
  const expectedPath = `${pageUrl.pathname.replace(/\/$/u, "")}/add_comment`;
  if (
    action?.origin !== pageUrl.origin ||
    action.pathname !== expectedPath ||
    !ck
  ) {
    return null;
  }

  const image = form.querySelector<HTMLInputElement>(
    "input[type='file'][name='img']"
  );
  const broadcast = form.querySelector<HTMLInputElement>(
    "input[type='checkbox'][name='sync_to_mb']"
  );
  return {
    action: action.href,
    ck,
    ...(image && !image.disabled
      ? { imageAccept: image.accept || "image/*" }
      : {}),
    kind: "legacy",
    pageHref: pageUrl.href,
    start:
      form.querySelector<HTMLInputElement>("input[name='start']")?.value || "0",
    ...(broadcast && !broadcast.disabled
      ? { syncToBroadcast: broadcast.checked }
      : {}),
  };
};

const paginationFromDocument = (
  doc: Document,
  pageUrl: URL,
  commentCount: number
) => {
  const currentStart = Number(pageUrl.searchParams.get("start") || "0");
  const pageHrefs = new Map<number, string>([[currentStart, pageUrl.href]]);
  for (const link of $$<HTMLAnchorElement>(".paginator a[href]", doc)) {
    const target = URL.parse(link.getAttribute("href") || "", pageUrl);
    if (
      !target ||
      target.origin !== pageUrl.origin ||
      target.pathname.replace(/\/$/u, "") !==
        pageUrl.pathname.replace(/\/$/u, "")
    ) {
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

const extractLegacyResponses = (
  doc: Document,
  pageUrl: URL
): MediaResponseData => {
  const loginLink = $$<HTMLAnchorElement>("#add_comment a[href]", doc).find(
    (link) => safeLoginHref(link.href, pageUrl.href) !== ""
  );
  const currentStart = Number(pageUrl.searchParams.get("start") || "0");
  const comments = commentsFromDocument(doc, pageUrl.href, currentStart);
  return {
    commentForm: commentFormFromDocument(doc, pageUrl),
    comments,
    loginHref: loginLink ? safeLoginHref(loginLink.href, pageUrl.href) : "",
    pageHref: pageUrl.href,
    pagination: paginationFromDocument(doc, pageUrl, comments.length),
  };
};
class MediaResponseLoginRequiredError extends Error {
  constructor() {
    super("请先登录豆瓣，再发表回应");
    this.name = "MediaResponseLoginRequiredError";
  }
}

const serverMessage = (html: string): string => {
  const responseDoc = new DOMParser().parseFromString(html, "text/html");
  return (
    responseDoc
      .querySelector(
        "#add_comment .error, #add_comment .message, #wrapper .error, #wrapper .message, #content .error"
      )
      ?.textContent?.trim() || ""
  );
};

const legacyResponseBody = (
  form: Extract<MediaCommentForm, { kind: "legacy" }>,
  value: string,
  syncToBroadcast: boolean,
  replyTo: MediaCommentReplyTarget | null,
  multipart: boolean,
  image?: File | null
): FormData | URLSearchParams => {
  const body = multipart || image ? new FormData() : new URLSearchParams();
  body.set("ck", form.ck);
  body.set("rv_comment", value);
  body.set("start", replyTo ? String(replyTo.start) : form.start);
  if (replyTo) {
    body.set("ref_cid", replyTo.cid);
  }
  if (syncToBroadcast) {
    body.set("sync_to_mb", "on");
  }
  if (image && body instanceof FormData) {
    body.set("img", image);
  }
  return body;
};

const postLegacyResponse = async (
  doc: Document,
  form: Extract<MediaCommentForm, { kind: "legacy" }>,
  value: string,
  syncToBroadcast: boolean,
  replyTo: MediaCommentReplyTarget | null,
  {
    image,
    multipart = false,
  }: { image?: File | null; multipart?: boolean } = {}
): Promise<{ html: string; url: URL }> => {
  const view = doc.defaultView;
  if (!view) {
    throw new Error("无法访问豆瓣页面");
  }

  const body = legacyResponseBody(
    form,
    value,
    syncToBroadcast,
    replyTo,
    multipart,
    image
  );
  const sameOrigin = new URL(form.action).origin === view.location.origin;
  const result = sameOrigin
    ? await view
        .fetch(form.action, {
          body,
          credentials: "same-origin",
          method: "POST",
          referrer: form.pageHref,
        })
        .then(async (response) => ({
          finalUrl: response.url,
          responseText: await response.text(),
          status: response.status,
        }))
    : await gmPostResponse(
        form.action,
        body instanceof URLSearchParams ? body.toString() : body,
        form.pageHref
      );
  const responseUrl = new URL(result.finalUrl || form.action);
  if (
    responseUrl.hostname === "accounts.douban.com" ||
    /\/passport\/login/u.test(responseUrl.pathname)
  ) {
    throw new MediaResponseLoginRequiredError();
  }
  if (result.status < 200 || result.status >= 300) {
    throw new Error(`回应发送失败（HTTP ${result.status}）`);
  }

  const responseHtml = result.responseText;
  const expectedPath = new URL(form.pageHref).pathname.replace(/\/$/u, "");
  const responsePage =
    responseUrl.origin === new URL(form.pageHref).origin &&
    responseUrl.pathname.replace(/\/$/u, "") === expectedPath
      ? responseUrl
      : null;
  if (!responsePage) {
    const message = serverMessage(responseHtml);
    if (/登录|未登录/u.test(message)) {
      throw new MediaResponseLoginRequiredError();
    }
    throw new Error(message || "豆瓣暂时没有接受这条回应，请检查后重试");
  }

  return { html: responseHtml, url: responsePage };
};

export {
  extractLegacyResponses,
  MediaResponseLoginRequiredError,
  postLegacyResponse,
  safePhotoImageUrl,
};
