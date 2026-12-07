import { gmGetResponse, gmPostResponse } from "@/shared/utils/request";

import type {
  ReviewComposeDocument,
  ReviewComposeSession,
  ReviewComposeSubjectInfo,
  ReviewComposeUserInfo,
  SubjectSuggestItem,
  VideoInfoResult,
} from "./domain";
import { serializeToDraftRaw } from "./draft-serializer";

const MOVIE_ORIGIN = "https://movie.douban.com";
const DOUBAN_MAIN_ORIGIN = "https://www.douban.com";
const UPLOAD_IMAGE_ENDPOINT = `${MOVIE_ORIGIN}/j/review/upload_image`;
const CREATE_REVIEW_ENDPOINT = `${MOVIE_ORIGIN}/j/review/create`;
const UPDATE_REVIEW_ENDPOINT = `${MOVIE_ORIGIN}/j/review/{id}/update`;
const VIDEO_INFO_ENDPOINT = `${DOUBAN_MAIN_ORIGIN}/j/note/get_video_info`;
const SUBJECT_SUGGEST_ENDPOINT = `${DOUBAN_MAIN_ORIGIN}/j/note/get_subject_suggest`;
const CAPTCHA_ENDPOINT = `${DOUBAN_MAIN_ORIGIN}/j/misc/captcha`;

const isLoginUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (
      url.origin === "https://accounts.douban.com" &&
      /^\/passport\/login\/?$/u.test(url.pathname)
    );
  } catch {
    return false;
  }
};

const hasLoginForm = (doc: Document, base: string): boolean =>
  [...doc.forms].some((form) => {
    const action = form.getAttribute("action");
    if (!action) {
      return false;
    }
    try {
      return isLoginUrl(new URL(action, base).href);
    } catch {
      return false;
    }
  });

const readBalancedBlock = (source: string, marker: string): string => {
  const match = new RegExp(`\\b${marker}\\s*=\\s*\\{`, "u").exec(source);
  if (!match) {
    return "";
  }
  const start = match.index + match[0].length - 1;
  let depth = 0;
  let quote: string | null = null;
  let escaped = false;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (!char) {
      break;
    }
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quote) {
      if (char === "\\") {
        escaped = true;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return source.slice(start, index + 1);
      }
    }
  }
  return "";
};

const readJsField = (block: string, field: string): string => {
  const pattern = new RegExp(
    `(?:^|[{,\\s])["']?${field}["']?\\s*:\\s*(?:"(?<dq>(?:[^"\\\\]|\\\\.)*)"|'(?<sq>(?:[^'\\\\]|\\\\.)*)')`,
    "u"
  );
  const raw =
    pattern.exec(block)?.groups?.dq ?? pattern.exec(block)?.groups?.sq ?? "";
  return raw.replaceAll("\\'", "'").replaceAll('\\"', '"');
};

const readScalarAssign = (scripts: string, name: string): string => {
  const match = new RegExp(
    `\\b${name}\\s*=\\s*(?:"(?<dq>[^"\\\\\\r\\n]*)"|'(?<sq>[^'\\\\\\r\\n]*)'|(?<bare>null|\\d+|true|false))`,
    "u"
  ).exec(scripts);
  return match?.groups?.dq ?? match?.groups?.sq ?? match?.groups?.bare ?? "";
};

const parseSubjectInfo = (
  scripts: string,
  fallbackId: string
): ReviewComposeSubjectInfo => {
  const block = readBalancedBlock(scripts, "_SUBJECT_INFO");
  if (block) {
    try {
      const parsed = JSON.parse(block) as Partial<{
        cover: string;
        id: string | number;
        is_released: boolean;
        subtype: string;
        summary: string;
        title: string;
        url: string;
      }>;
      return {
        cover: typeof parsed.cover === "string" ? parsed.cover : "",
        id: parsed.id ? String(parsed.id) : fallbackId,
        isReleased: parsed.is_released !== false,
        subtype: typeof parsed.subtype === "string" ? parsed.subtype : "",
        summary: typeof parsed.summary === "string" ? parsed.summary : "",
        title: typeof parsed.title === "string" ? parsed.title : "",
        url:
          typeof parsed.url === "string"
            ? parsed.url
            : `${MOVIE_ORIGIN}/subject/${fallbackId}/`,
      };
    } catch {
      // Fall through to field regex extraction.
    }
  }
  return {
    cover: readJsField(block, "cover"),
    id: readJsField(block, "id") || fallbackId,
    isReleased: !/"is_released"\s*:\s*false/u.test(block),
    subtype: readJsField(block, "subtype"),
    summary: readJsField(block, "summary"),
    title: readJsField(block, "title"),
    url: readJsField(block, "url") || `${MOVIE_ORIGIN}/subject/${fallbackId}/`,
  };
};

const parseUserInfo = (scripts: string): ReviewComposeUserInfo => {
  const block = readBalancedBlock(scripts, "_USER_INFO");
  return {
    avatar: readJsField(block, "avatar"),
    id: readJsField(block, "id"),
    name: readJsField(block, "name") || "我",
  };
};

const parseSiteCookie = (scripts: string): { name: string; value: string } => {
  const block = readBalancedBlock(scripts, "_POST_PARAMS");
  const cookieBlock = readBalancedBlock(block, "siteCookie") || block;
  return {
    name: readJsField(cookieBlock, "name"),
    value: readJsField(cookieBlock, "value"),
  };
};

const parseReviewComposeSession = (
  doc: Document,
  url: string
): ReviewComposeSession | null => {
  if (isLoginUrl(url)) {
    return null;
  }
  const form = doc.querySelector<HTMLFormElement>("form#review-editor-form");
  if (!form && hasLoginForm(doc, url)) {
    return null;
  }
  if (!form) {
    throw new Error("评论编辑页结构不符合预期");
  }

  const ck =
    form.querySelector<HTMLInputElement>('input[name="ck"]')?.value.trim() ??
    "";
  const subjectInput =
    form
      .querySelector<HTMLInputElement>('input[name="review[subject_id]"]')
      ?.value.trim() ?? "";
  if (!ck || !/^\d+$/u.test(subjectInput)) {
    throw new Error("评论表单缺少必要校验参数");
  }

  const scripts = [...doc.querySelectorAll("script:not([src])")]
    .map((script) => script.textContent)
    .join("\n");
  const siteCookie = parseSiteCookie(scripts);
  const reviewIdRaw = readScalarAssign(scripts, "_REVIEW_ID");
  const hasRatingField =
    form.querySelector('input[name="review[rating]"]') !== null;
  const parsedSubject = parseSubjectInfo(scripts, subjectInput);
  const subject: ReviewComposeSubjectInfo = {
    ...parsedSubject,
    isReleased: parsedSubject.isReleased && hasRatingField,
  };

  const captchaIdInput = form
    .querySelector('input[name="captcha-id"]')
    ?.getAttribute("value");
  const captchaImgSrc = form
    .querySelector("#captcha_image, img.captcha_image")
    ?.getAttribute("src");

  return {
    canDonate: readScalarAssign(scripts, "_CAN_DONATE") === "1",
    captchaId: captchaIdInput ?? "",
    captchaImage: captchaImgSrc ?? "",
    ck,
    needCaptcha: readScalarAssign(scripts, "_NEED_CAPTCHA") === "1",
    needSpoiler: readScalarAssign(scripts, "_NEED_SPOILER") !== "0",
    reviewId: reviewIdRaw && reviewIdRaw !== "null" ? reviewIdRaw : null,
    siteCookieName: siteCookie.name,
    siteCookieValue: siteCookie.value,
    spoilerLabel:
      readScalarAssign(scripts, "_SPOILER_LABEL") || "这篇评论可能有剧透",
    subject,
    user: parseUserInfo(scripts),
  };
};

const readReviewComposeSession = async (
  subjectId: string,
  signal: AbortSignal
): Promise<ReviewComposeSession | null> => {
  const url = `${MOVIE_ORIGIN}/subject/${subjectId}/new_review`;
  const response = await fetch(url, {
    credentials: "same-origin",
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
  });
  if (isLoginUrl(response.url)) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const html = await response.text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  return parseReviewComposeSession(doc, response.url || url);
};

type UploadImageResponse = {
  err?: string;
  photo?: {
    id?: string | number;
    thumb?: string;
    url?: string;
  };
  r?: number;
};

const uploadReviewImage = (
  session: ReviewComposeSession,
  file: File,
  signal: AbortSignal,
  onProgress: (percentage: number) => void
): Promise<{ photoId: string; src: string }> =>
  // oxlint-disable-next-line promise/avoid-new -- Bridge XHR upload progress events to Promise.
  new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException("图片上传已取消", "AbortError"));
      return;
    }

    const body = new FormData();
    body.set("ck", session.ck);
    body.set("review_id", session.reviewId ?? "");
    if (session.siteCookieName && session.siteCookieValue) {
      body.set(session.siteCookieName, session.siteCookieValue);
    }
    body.set("picfile", file);

    const xhr = new XMLHttpRequest();
    let settled = false;

    const cleanup = () => {
      settled = true;
      signal.removeEventListener("abort", onAbort);
    };

    const onAbort = () => {
      if (settled) {
        return;
      }
      cleanup();
      xhr.abort();
      reject(new DOMException("图片上传已取消", "AbortError"));
    };

    xhr.open("POST", UPLOAD_IMAGE_ENDPOINT);
    xhr.timeout = 90_000;
    xhr.upload.addEventListener("progress", (event) => {
      if (!settled && event.lengthComputable && event.total > 0) {
        const pct = Math.max(
          0,
          Math.min(100, Math.round((event.loaded / event.total) * 100))
        );
        onProgress(pct);
      }
    });
    xhr.addEventListener(
      "load",
      () => {
        if (settled) {
          return;
        }
        cleanup();
        if (xhr.status < 200 || xhr.status >= 300) {
          reject(new Error(`${xhr.status}: 图片上传请求失败`));
          return;
        }
        try {
          const parsed = JSON.parse(xhr.responseText) as UploadImageResponse;
          if (parsed.r) {
            reject(new Error(parsed.err || "图片上传失败"));
            return;
          }
          const { photo } = parsed;
          const src =
            photo?.url || photo?.thumb?.replace("small", "large") || "";
          if (!src) {
            reject(new Error("豆瓣未返回图片地址"));
            return;
          }
          onProgress(100);
          resolve({
            photoId: photo?.id ? String(photo.id) : "",
            src,
          });
        } catch {
          reject(new Error("无法解析图片上传响应"));
        }
      },
      { once: true }
    );
    const onError = () => {
      if (settled) {
        return;
      }
      cleanup();
      reject(new Error("图片上传网络异常"));
    };
    xhr.addEventListener("error", onError, { once: true });
    xhr.addEventListener("timeout", onError, { once: true });
    xhr.addEventListener("abort", onAbort, { once: true });
    signal.addEventListener("abort", onAbort, { once: true });

    try {
      xhr.send(body);
    } catch {
      onError();
    }
  });

const fetchReviewVideoInfo = async (
  ck: string,
  videoUrl: string,
  signal: AbortSignal,
  subjectId?: string
): Promise<VideoInfoResult> => {
  const refererUrl = subjectId
    ? `${MOVIE_ORIGIN}/subject/${subjectId}/new_review`
    : MOVIE_ORIGIN;
  const response = await gmPostResponse(
    VIDEO_INFO_ENDPOINT,
    new URLSearchParams({ ck, url: videoUrl }).toString(),
    refererUrl,
    undefined,
    { signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) }
  );
  const body = JSON.parse(response.responseText) as {
    cover?: string;
    error?: string;
    flash_html?: string;
    html5_video_url?: string;
    mp4_video_url?: string;
    poster_cover?: string;
    site_name_cn?: string;
    support_https?: boolean;
    title?: string;
    url?: string;
  };
  if (body.error) {
    throw new Error(body.error);
  }
  const supportHttps = Boolean(body.support_https);
  return {
    caption: body.title ?? "",
    cover: body.cover ?? "",
    flashHtml: supportHttps && body.flash_html ? body.flash_html : null,
    html5VideoUrl:
      supportHttps && body.html5_video_url ? body.html5_video_url : null,
    mp4VideoUrl: body.mp4_video_url ?? null,
    poster: body.poster_cover ?? "",
    siteNameCn: body.site_name_cn ?? "站外视频",
    supportHttps:
      supportHttps || Boolean(body.html5_video_url || body.mp4_video_url),
    title: body.title ?? videoUrl,
    url: body.url ?? videoUrl,
  };
};

const fetchSubjectSuggestions = async (
  query: string,
  type: string,
  signal: AbortSignal,
  subjectId?: string
): Promise<SubjectSuggestItem[]> => {
  const url = `${SUBJECT_SUGGEST_ENDPOINT}?${new URLSearchParams({
    q: query,
    type,
  }).toString()}`;
  const response = await gmGetResponse(
    url,
    subjectId
      ? `${MOVIE_ORIGIN}/subject/${subjectId}/new_review`
      : MOVIE_ORIGIN,
    { signal: AbortSignal.any([signal, AbortSignal.timeout(12_000)]) }
  );
  const body = JSON.parse(response.responseText) as {
    error?: string;
    items?: SubjectSuggestItem[];
    message?: string;
  };
  if (body.error || body.message) {
    throw new Error(body.error ?? body.message);
  }
  return Array.isArray(body.items) ? body.items : [];
};

const fetchReviewCaptcha = async (
  signal: AbortSignal,
  referer = MOVIE_ORIGIN
): Promise<{ token: string; url: string }> => {
  const response = await gmGetResponse(CAPTCHA_ENDPOINT, referer, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  });
  const body = JSON.parse(response.responseText) as {
    r?: number;
    token?: string;
    url?: string;
  };
  if (body.r || !body.token || !body.url) {
    throw new Error("验证码获取失败");
  }
  return { token: body.token, url: body.url };
};

type SubmitReviewResult =
  | { reviewId: string; status: "ok"; url: string }
  | {
      captchaId: string;
      captchaImage: string;
      message: string;
      status: "captcha";
    }
  | { message: string; status: "error" };

const buildReviewSubmitFormData = (
  session: ReviewComposeSession,
  doc: ReviewComposeDocument,
  captcha: { id: string; solution: string } | null
): FormData => {
  const body = new FormData();
  body.set("is_rich", "1");
  body.set("review[subject_id]", session.subject.id);
  body.set("review[title]", doc.title);
  body.set("review[introduction]", doc.showIntro ? doc.intro : "");
  body.set("review[text]", JSON.stringify(serializeToDraftRaw(doc)));
  body.set(
    "review[rating]",
    session.subject.isReleased && doc.rating > 0 ? String(doc.rating) : ""
  );
  body.set("review[spoiler]", doc.spoiler ? "on" : "");
  body.set("review[donate]", session.canDonate && doc.donate ? "on" : "");
  body.set("review[original]", doc.original ? "on" : "");
  body.set("review[explanation_types]", doc.aiGenerated ? "A" : "");
  body.set("ck", session.ck);
  if (captcha) {
    body.set("captcha-id", captcha.id);
    body.set("captcha-solution", captcha.solution);
  }
  return body;
};

const submitReview = async (
  session: ReviewComposeSession,
  doc: ReviewComposeDocument,
  captcha: { id: string; solution: string } | null,
  signal: AbortSignal
): Promise<SubmitReviewResult> => {
  const body = buildReviewSubmitFormData(session, doc, captcha);

  const endpoint = session.reviewId
    ? UPDATE_REVIEW_ENDPOINT.replace("{id}", session.reviewId)
    : CREATE_REVIEW_ENDPOINT;

  const response = await fetch(endpoint, {
    body,
    credentials: "same-origin",
    method: "POST",
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  });

  if (!response.ok) {
    return { message: `发表请求失败 (${response.status})`, status: "error" };
  }

  const result = (await response.json().catch(() => null)) as {
    captcha_id?: string;
    captcha_img?: string;
    errors?: Record<string, string>;
    url?: string;
  } | null;

  if (!result) {
    return { message: "豆瓣返回了无效的发表响应", status: "error" };
  }

  if (result.errors) {
    const entries = Object.entries(result.errors).filter(([, msg]) =>
      Boolean(msg)
    );
    if (result.errors.captcha || result.captcha_id) {
      return {
        captchaId: result.captcha_id ?? "",
        captchaImage: result.captcha_img ?? "",
        message: result.errors.captcha ?? "请输入安全验证码",
        status: "captcha",
      };
    }
    return {
      message: entries.map(([, msg]) => msg).join("; ") || "发表失败",
      status: "error",
    };
  }

  const url = result.url ?? "";
  const reviewId =
    url.match(/\/review\/(?<id>\d+)/u)?.groups?.id ?? `temp-${Date.now()}`;
  return { reviewId, status: "ok", url };
};

export {
  fetchReviewCaptcha,
  fetchReviewVideoInfo,
  fetchSubjectSuggestions,
  parseReviewComposeSession,
  readReviewComposeSession,
  submitReview,
  uploadReviewImage,
};
export type { SubmitReviewResult };
