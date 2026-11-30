import { extractPhotoDetail, photoPageUrl } from "./extract-photo-detail";
import {
  loadPersonagePhotoResponses,
  personagePhotoTopic,
  submitPersonagePhotoResponse,
} from "./personage-photo-responses";
import type {
  PhotoCommentForm,
  PhotoCommentReplyTarget,
  PhotoDetail,
} from "./types";

class PhotoCommentLoginRequiredError extends Error {
  constructor() {
    super("请先登录豆瓣，再发表照片回应");
    this.name = "PhotoCommentLoginRequiredError";
  }
}

const loadPhotoPage = async (
  doc: Document,
  photoHref: string
): Promise<PhotoDetail> => {
  const pageUrl = photoPageUrl(photoHref);
  const view = doc.defaultView;
  if (!pageUrl) {
    throw new Error("照片链接无效");
  }
  if (!view) {
    throw new Error("无法访问豆瓣页面");
  }

  const response = await view.fetch(pageUrl.href, {
    credentials: "same-origin",
  });
  if (!response.ok) {
    throw new Error(`照片回应加载失败（HTTP ${response.status}）`);
  }

  const detail = extractPhotoDetail(await response.text(), pageUrl.href);
  if (!detail) {
    throw new Error("暂时无法读取照片和回应");
  }
  const topic = personagePhotoTopic(pageUrl);
  return topic ? loadPersonagePhotoResponses(detail, topic, pageUrl) : detail;
};

const fetchPhotoCommentsPage = loadPhotoPage;

const fetchPhotoDetail = async (
  doc: Document,
  photoHref: string
): Promise<PhotoDetail> => {
  const firstPage = await loadPhotoPage(doc, photoHref);
  if (
    firstPage.commentForm ||
    firstPage.pagination.lastPageHref === firstPage.pageHref
  ) {
    return firstPage;
  }

  try {
    const lastPage = await loadPhotoPage(
      doc,
      firstPage.pagination.lastPageHref
    );
    return {
      ...firstPage,
      commentForm: lastPage.commentForm,
      loginHref: lastPage.loginHref || firstPage.loginHref,
      pagination: {
        ...firstPage.pagination,
        totalComments:
          lastPage.pagination.totalComments ??
          firstPage.pagination.totalComments,
      },
    };
  } catch {
    return firstPage;
  }
};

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

const submitLegacyPhotoComment = async (
  doc: Document,
  detail: PhotoDetail,
  form: Extract<PhotoCommentForm, { kind: "legacy" }>,
  value: string,
  syncToBroadcast: boolean,
  replyTo: PhotoCommentReplyTarget | null
): Promise<PhotoDetail> => {
  const view = doc.defaultView;
  if (!view) {
    throw new Error("无法访问豆瓣页面");
  }

  const body = new URLSearchParams({
    ck: form.ck,
    rv_comment: value,
    start: replyTo ? String(replyTo.start) : form.start,
  });
  if (replyTo) {
    body.set("ref_cid", replyTo.cid);
  }
  if (syncToBroadcast) {
    body.set("sync_to_mb", "on");
  }

  const response = await view.fetch(form.action, {
    body: body.toString(),
    credentials: "same-origin",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    method: "POST",
    referrer: form.pageHref,
  });
  const responseUrl = new URL(response.url || form.action);
  if (
    responseUrl.hostname === "accounts.douban.com" ||
    /\/passport\/login/u.test(responseUrl.pathname)
  ) {
    throw new PhotoCommentLoginRequiredError();
  }
  if (!response.ok) {
    throw new Error(`回应发送失败（HTTP ${response.status}）`);
  }

  const responseHtml = await response.text();
  const responsePage = photoPageUrl(responseUrl.href);
  if (!responsePage) {
    const message = serverMessage(responseHtml);
    if (/登录|未登录/u.test(message)) {
      throw new PhotoCommentLoginRequiredError();
    }
    throw new Error(message || "豆瓣暂时没有接受这条回应，请检查后重试");
  }

  const updated = extractPhotoDetail(responseHtml, responsePage.href);
  if (updated) {
    return {
      ...updated,
      commentForm: updated.commentForm || form,
      loginHref: updated.loginHref || detail.loginHref,
      pagination: {
        ...updated.pagination,
        totalComments:
          updated.pagination.totalComments ?? detail.pagination.totalComments,
      },
    };
  }
  return loadPhotoPage(doc, form.pageHref);
};

const submitPhotoComment = (
  doc: Document,
  detail: PhotoDetail,
  content: string,
  syncToBroadcast: boolean,
  replyTo: PhotoCommentReplyTarget | null = null
): Promise<PhotoDetail> => {
  const form = detail.commentForm;
  const value = content.trim();
  if (!form) {
    if (detail.loginHref) {
      throw new PhotoCommentLoginRequiredError();
    }
    throw new Error("这张照片暂未开放回应");
  }
  if (!value) {
    throw new Error("请先写下回应内容");
  }
  if (form.kind === "rexxar") {
    const pageUrl = photoPageUrl(form.pageHref);
    const topic = pageUrl && personagePhotoTopic(pageUrl);
    if (!topic) {
      throw new Error("照片链接无效");
    }
    return submitPersonagePhotoResponse(
      doc,
      detail,
      topic,
      value,
      syncToBroadcast,
      replyTo
    );
  }

  return submitLegacyPhotoComment(
    doc,
    detail,
    form,
    value,
    syncToBroadcast,
    replyTo
  );
};

export {
  fetchPhotoCommentsPage,
  fetchPhotoDetail,
  PhotoCommentLoginRequiredError,
  submitPhotoComment,
};
