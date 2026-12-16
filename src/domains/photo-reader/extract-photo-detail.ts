import {
  extractLegacyResponses,
  safePhotoImageUrl,
} from "@/shared/components/media-responses/legacy-responses";
import { $$ } from "@/shared/utils/dom";

import type {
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

const countFromText = (value: string | null | undefined): number => {
  const match = value?.match(/[\d,]+/u)?.[0];
  const count = Number(match?.replaceAll(",", ""));
  return Number.isSafeInteger(count) && count >= 0 ? count : 0;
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

  return {
    ...extractLegacyResponses(doc, pageUrl),
    favoriteAction: photoFavoriteActionFromDocument(doc, pageUrl),
    fullImageSrc,
    previewSrc,
    recommendationForm: photoRecommendationFormFromDocument(doc, pageUrl),
  };
};

export { extractPhotoDetail, photoPageUrl };
