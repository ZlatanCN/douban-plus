import {
  applyConfirmedLegacyResponse,
  confirmLegacyResponse,
  MediaResponseLoginRequiredError,
} from "@/shared/components/media-responses/legacy-responses";
import type {
  MediaCommentForm,
  MediaCommentReplyTarget,
} from "@/shared/components/media-responses/types";

import { extractPhotoDetail, photoPageUrl } from "./extract-photo-detail";
import {
  loadPersonagePhotoResponses,
  personagePhotoTopic,
  submitPersonagePhotoResponse,
} from "./personage-photo-responses";
import type { PhotoDetail } from "./types";

const loadPhotoPage = async (
  doc: Document,
  photoHref: string,
  signal?: AbortSignal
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
    ...(signal ? { signal } : {}),
  });
  const finalUrl = new URL(response.url || pageUrl.href);
  if (
    finalUrl.origin !== pageUrl.origin ||
    finalUrl.pathname.replace(/\/$/u, "") !==
      pageUrl.pathname.replace(/\/$/u, "")
  ) {
    throw new Error("豆瓣将此照片转到了其他页面");
  }
  if (!response.ok) {
    throw new Error(`照片回应加载失败（HTTP ${response.status}）`);
  }

  const detail = extractPhotoDetail(await response.text(), finalUrl.href);
  if (!detail) {
    throw new Error("暂时无法读取照片和回应");
  }
  const topic = personagePhotoTopic(pageUrl);
  return topic ? loadPersonagePhotoResponses(detail, topic, pageUrl) : detail;
};

const fetchPhotoCommentsPage = loadPhotoPage;

const fetchPhotoDetail = async (
  doc: Document,
  photoHref: string,
  signal?: AbortSignal
): Promise<PhotoDetail> => {
  const firstPage = await loadPhotoPage(doc, photoHref, signal);
  if (
    firstPage.commentForm ||
    firstPage.pagination.lastPageHref === firstPage.pageHref
  ) {
    return firstPage;
  }

  try {
    const lastPage = await loadPhotoPage(
      doc,
      firstPage.pagination.lastPageHref,
      signal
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
    signal?.throwIfAborted();
    return firstPage;
  }
};

const submitLegacyPhotoComment = async (
  doc: Document,
  detail: PhotoDetail,
  form: Extract<MediaCommentForm, { kind: "legacy" }>,
  value: string,
  syncToBroadcast: boolean,
  replyTo: MediaCommentReplyTarget | null,
  signal?: AbortSignal
): Promise<PhotoDetail> => {
  const confirmed = await confirmLegacyResponse(
    doc,
    detail,
    form,
    value,
    syncToBroadcast,
    replyTo,
    (href) => loadPhotoPage(doc, href, signal),
    signal ? { signal } : undefined
  );
  return {
    ...detail,
    ...applyConfirmedLegacyResponse(detail, confirmed, "photo"),
  };
};

const submitPhotoComment = (
  doc: Document,
  detail: PhotoDetail,
  content: string,
  syncToBroadcast: boolean,
  replyTo: MediaCommentReplyTarget | null = null,
  signal?: AbortSignal
): Promise<PhotoDetail> => {
  const form = detail.commentForm;
  const value = content.trim();
  if (!form) {
    if (detail.loginHref) {
      throw new MediaResponseLoginRequiredError();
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
    replyTo,
    signal
  );
};

export { fetchPhotoCommentsPage, fetchPhotoDetail, submitPhotoComment };
