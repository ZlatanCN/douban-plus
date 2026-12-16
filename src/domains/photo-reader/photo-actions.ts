import type { PhotoFavoriteAction, PhotoRecommendationForm } from "./types";

class PhotoActionLoginRequiredError extends Error {
  constructor() {
    super("请先登录豆瓣，再进行图片互动");
    this.name = "PhotoActionLoginRequiredError";
  }
}

const ckFromDocument = (doc: Document): string =>
  doc.cookie.match(/(?:^|;\s*)ck=(?<ck>[^;]+)/u)?.groups?.ck || "";

const loginRequiredForResponse = (url: URL): boolean =>
  url.hostname === "accounts.douban.com" ||
  /\/passport\/login/u.test(url.pathname);

const responseMessage = (text: string): string => {
  try {
    const payload: unknown = JSON.parse(text);
    if (payload && typeof payload === "object" && "msg" in payload) {
      return typeof payload.msg === "string" ? payload.msg.trim() : "";
    }
  } catch {
    // Douban may answer form posts with HTML instead of JSON.
  }

  const responseDoc = new DOMParser().parseFromString(text, "text/html");
  return (
    [
      ...responseDoc.querySelectorAll(
        ".server-error, #add_comment .error, #content .error, .message"
      ),
    ]
      .map((element) => element.textContent?.replaceAll("\u00A0", " ").trim())
      .find(Boolean) || ""
  );
};

const responseUrlFor = (response: Response, fallbackHref: string): URL => {
  try {
    return new URL(response.url || fallbackHref);
  } catch {
    return new URL(fallbackHref);
  }
};

const ensureSuccessfulResponse = async (
  response: Response,
  fallbackHref: string,
  failureMessage: string
): Promise<string> => {
  const finalUrl = responseUrlFor(response, fallbackHref);
  if (loginRequiredForResponse(finalUrl)) {
    throw new PhotoActionLoginRequiredError();
  }

  const text = await response.text();
  const message = responseMessage(text);
  if (/登录|未登录/u.test(message)) {
    throw new PhotoActionLoginRequiredError();
  }
  if (!response.ok) {
    throw new Error(message || `${failureMessage}（HTTP ${response.status}）`);
  }

  try {
    const payload: unknown = JSON.parse(text);
    if (payload && typeof payload === "object" && "r" in payload) {
      if (payload.r === 0) {
        return text;
      }
      throw new Error(message || failureMessage);
    }
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === (message || failureMessage)
    ) {
      throw error;
    }
  }

  if (message) {
    throw new Error(message);
  }
  return text;
};

const togglePhotoFavorite = async (
  doc: Document,
  action: PhotoFavoriteAction,
  shouldLike: boolean
): Promise<void> => {
  const view = doc.defaultView;
  const ck = ckFromDocument(doc);
  if (!ck) {
    throw new PhotoActionLoginRequiredError();
  }
  if (!view) {
    throw new Error("无法访问豆瓣页面");
  }

  const body = new URLSearchParams(action.fields);
  body.set("ck", ck);
  body.set("q", "quiet");
  const response = await view.fetch("https://movie.douban.com/j/like", {
    body: body.toString(),
    credentials: "same-origin",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    method: shouldLike ? "POST" : "DELETE",
  });
  await ensureSuccessfulResponse(
    response,
    "https://movie.douban.com/j/like",
    shouldLike ? "喜欢这张图片失败" : "取消喜欢失败"
  );
};

const recommendPhoto = async (
  doc: Document,
  form: PhotoRecommendationForm,
  content: string,
  syncToBroadcast: boolean
): Promise<void> => {
  const view = doc.defaultView;
  const ck = ckFromDocument(doc) || form.ck;
  if (!ck) {
    throw new PhotoActionLoginRequiredError();
  }
  if (!view) {
    throw new Error("无法访问豆瓣页面");
  }

  const body = new URLSearchParams({
    ck,
    desc: form.description,
    redir: form.redir,
    "target-id": form.photoId,
    "target-type": form.targetType,
    title: form.title,
    text: content.slice(0, form.maxLength),
  });
  if (syncToBroadcast) {
    body.set("share-shuo", form.broadcastValue);
  }

  const response = await view.fetch(form.action, {
    body: body.toString(),
    credentials: "same-origin",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    method: "POST",
    referrer: form.pageHref,
  });
  await ensureSuccessfulResponse(response, form.action, "推荐图片失败");
};

export {
  ckFromDocument,
  PhotoActionLoginRequiredError,
  recommendPhoto,
  togglePhotoFavorite,
};
