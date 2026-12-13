import {
  hasDoubanLoginForm,
  isDoubanLoginUrl,
  isRecord,
  parseHtml,
  safeText,
} from "@/shared/utils/dom";
import { getCk } from "@/shared/utils/request";

import type { AlbumInput, AlbumSession, Choice } from "./types";

class AlbumLoginError extends Error {
  constructor() {
    super("请登录豆瓣后重试");
    this.name = "AlbumLoginError";
  }
}

type AlbumProtocol = {
  form: HTMLFormElement;
  photoTemplate: string;
  ck: string;
  uploadUrl: string;
  uploadToken: string;
  albumId: string | number | null;
  autosaveUrl: string;
};

const page = "https://www.douban.com/photos/album/upload";

const readResponse = async (response: Response) => {
  if (response.status === 401 || isDoubanLoginUrl(response.url)) {
    throw new AlbumLoginError();
  }
  const text = await response.text();
  if (!response.ok) {
    throw new Error("豆瓣请求失败");
  }
  return text;
};

const endpoint = (value: string) => {
  const url = new URL(value, page);
  if (!value || url.origin !== new URL(page).origin) {
    throw new Error("相册请求地址异常");
  }
  return url.href;
};

// Read literal assignments only. Never evaluate scripts from the upload page.
const setting = (script: string, name: string) => {
  const literal = script.match(
    new RegExp(
      `\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|(\\d+|null))(?=\\s*(?:[,;]|$)|[ \\t]*\\n)`,
      "u"
    )
  );
  const value = literal?.[1] ?? literal?.[2];
  if (value !== undefined) {
    return value.replaceAll("\\/", "/");
  }
  if (literal?.[3] === "null") {
    return null;
  }
  if (literal?.[3]) {
    return Number(literal[3]);
  }
  throw new Error("无法读取相册上传参数");
};

const requiredString = (script: string, name: string) => {
  const value = setting(script, name);
  if (typeof value !== "string" || !value) {
    throw new Error("无法读取相册上传参数");
  }
  return value;
};

const readAlbums = (doc: Document): Choice[] => {
  const albums = new Map<string, string>();
  const pages = [
    doc,
    ...[...doc.querySelectorAll(".cache-list")].map((node) =>
      parseHtml(node.innerHTML)
    ),
  ];
  for (const root of pages) {
    for (const input of root.querySelectorAll<HTMLInputElement>(
      'input[name="album"]:not(:disabled)'
    )) {
      const name = safeText(
        input.labels?.[0] ?? input.closest("label") ?? input.parentElement
      );
      if (input.value && name) {
        albums.set(input.value, name);
      }
    }
  }
  return Array.from(albums, ([id, name]) => ({ id, name }));
};

const readDeclaration = (doc: Document) =>
  [...doc.querySelectorAll(".copyright-statement p")]
    .map((paragraph) => {
      for (const br of paragraph.querySelectorAll("br")) {
        br.replaceWith("\n");
      }
      return safeText(paragraph).replaceAll(/\s*\n\s*/gu, "\n");
    })
    .join("\n");

const loadAlbumSession = async (signal: AbortSignal): Promise<AlbumSession> => {
  const response = await fetch(page, { signal, credentials: "same-origin" });
  const doc = parseHtml(await readResponse(response));
  if (hasDoubanLoginForm(doc, page)) {
    throw new AlbumLoginError();
  }
  const form = doc.querySelector<HTMLFormElement>("form#uploader-form");
  const photoTemplate = doc.querySelector("#pic-slot-edit")?.innerHTML;
  const ck =
    getCk() || form?.querySelector<HTMLInputElement>('input[name="ck"]')?.value;
  if (!form || !ck || !photoTemplate) {
    throw new Error("无法读取相册设置");
  }
  const script = [
    ...doc.querySelectorAll(
      'script:not([src]):is(:not([type]),[type=""],[type="module"],[type$="javascript" i])'
    ),
  ]
    .map(safeText)
    .join("\n");
  return {
    form,
    ck,
    photoTemplate,
    uploadUrl: endpoint(requiredString(script, "UPLOAD_URL")),
    uploadToken: requiredString(script, "UPLOAD_AUTH_TOKEN"),
    albumId: setting(script, "ALBUM_ID"),
    autosaveUrl: endpoint(requiredString(script, "AUTOSAVE_URL")),
    albums: readAlbums(doc),
    declaration: readDeclaration(doc),
  };
};

const checkResult = (text: string) => {
  if (text.trimStart().startsWith("<")) {
    const doc = parseHtml(text);
    if (hasDoubanLoginForm(doc, page)) {
      throw new AlbumLoginError();
    }
    const message = safeText(doc.querySelector("#uploader-form .error"));
    if (message) {
      throw new Error(message);
    }
    return;
  }
  let result: unknown;
  try {
    result = JSON.parse(text);
  } catch {
    return;
  }
  if (!isRecord(result)) {
    return;
  }
  if (result.r) {
    throw new Error(
      (typeof result.msg === "string" && result.msg) || "豆瓣请求失败"
    );
  }
  return result;
};

const isPhotoId = (id: unknown) =>
  (typeof id === "number" || typeof id === "string") &&
  /^[1-9]\d*$/u.test(String(id));

const uploadPhoto = async (
  session: AlbumSession,
  file: File,
  signal: AbortSignal,
  onProgress: (percent: number) => void
): Promise<string> => {
  signal.throwIfAborted();
  const data = new FormData();
  data.set("file", file);
  data.set("category", "photo");
  data.set("ck", session.ck);
  data.set("upload_auth_token", session.uploadToken);
  data.set("albumid", String(session.albumId));
  const xhr = new XMLHttpRequest();
  xhr.open("POST", session.uploadUrl);
  xhr.timeout = 90_000;
  xhr.upload.addEventListener("progress", (event) => {
    if (!signal.aborted && event.lengthComputable && event.total > 0) {
      onProgress(Math.min(95, Math.floor((event.loaded * 100) / event.total)));
    }
  });
  const abort = () => xhr.abort();
  signal.addEventListener("abort", abort, { once: true });
  try {
    // oxlint-disable-next-line promise/avoid-new -- XHR exposes progress and completion through events.
    await new Promise<void>((resolve, reject) => {
      xhr.addEventListener("abort", () =>
        reject(signal.reason ?? new DOMException("已取消上传", "AbortError"))
      );
      xhr.addEventListener("load", () => resolve());
      const fail = () => reject(new Error("照片上传失败"));
      xhr.addEventListener("error", fail);
      xhr.addEventListener("timeout", fail);
      xhr.send(data);
    });
  } finally {
    signal.removeEventListener("abort", abort);
  }
  signal.throwIfAborted();
  if (xhr.status === 401 || isDoubanLoginUrl(xhr.responseURL)) {
    throw new AlbumLoginError();
  }
  const photo = checkResult(xhr.responseText);
  if (xhr.status !== 200 || !photo || !isPhotoId(photo.id)) {
    throw new Error("豆瓣未确认照片上传成功");
  }
  onProgress(100);
  return String(photo.id);
};

const photoFields = (session: AlbumSession, id: string) => {
  if (!isPhotoId(id)) {
    throw new Error("照片编号无效");
  }
  return parseHtml(session.photoTemplate.replaceAll(/\$pid/giu, id));
};

const draftFields = (session: AlbumSession) => {
  const fields = new URLSearchParams({ ck: session.ck });
  if (session.albumId) {
    fields.set("albumid", String(session.albumId));
  }
  return fields;
};

const postDraft = async (url: string, body: URLSearchParams) => {
  const response = await fetch(url, {
    method: "POST",
    credentials: "same-origin",
    body,
  });
  const text = await readResponse(response);
  const result = checkResult(text);
  if (text.trim() && !result) {
    throw new Error("豆瓣未确认照片修改成功");
  }
};

const removePhoto = async (
  session: AlbumSession,
  id: string
): Promise<void> => {
  const url = photoFields(session, id).querySelector<HTMLElement>(
    ".lnk-uploader-delete"
  )?.dataset.deleteUrl;
  if (!url) {
    throw new Error("无法读取照片移除设置");
  }
  await postDraft(endpoint(url), draftFields(session));
  session.form
    .querySelector(`#photo-upload .pic-slot[data-pid="${id}"]`)
    ?.remove();
};

const serializeChannels = (form: HTMLFormElement, input: AlbumInput) => {
  const names = input.albumId
    ? []
    : input.channels.map((channel) => channel.name);
  if (
    names.length > 5 ||
    names.some(
      (name) => !name.trim() || name.length > 12 || name.includes(",")
    ) ||
    (names.length &&
      (!form.elements.namedItem("author_tags") ||
        !form.elements.namedItem("author_tags_clone")))
  ) {
    throw new Error("无法确认投递频道");
  }
  return names.join(",");
};

const formFields = (form: HTMLFormElement, input: AlbumInput) => {
  const channels = serializeChannels(form, input);
  const values = new Map([
    ["album_name", input.name],
    ["album_intro", input.intro],
    ["author_tags", channels],
    ["author_tags_clone", channels],
  ]);
  const flags = new Map([
    ["reply_limit", Boolean(input.replyLimit)],
    ["need_watermark", input.watermark],
    ["is_original", input.original],
  ]);
  for (const control of form.querySelectorAll<
    HTMLInputElement | HTMLTextAreaElement
  >("input,textarea")) {
    if (control.closest("#new_album")) {
      if (input.albumId) {
        control.remove();
        continue;
      }
      control.disabled = false;
    }
    const value = values.get(control.name);
    if (value !== undefined) {
      control.value = value;
    }
    if (control instanceof HTMLInputElement) {
      const flag = flags.get(control.name);
      if (flag !== undefined) {
        control.checked = flag;
      }
      if (control.name === "privacy" || control.name === "order") {
        control.checked = control.value === input[control.name];
      }
    }
  }
  const body =
    form.getAttribute("enctype")?.toLowerCase() === "multipart/form-data"
      ? new FormData()
      : new URLSearchParams();
  for (const [key, value] of new FormData(form)) {
    if (typeof value === "string") {
      body.append(key, value);
    }
  }
  if (input.albumId) {
    body.set("album", input.albumId);
  }
  if (
    !input.albumId &&
    (!input.privacy || body.get("privacy") !== input.privacy)
  ) {
    throw new Error("请重新确认浏览权限");
  }
  if (!input.albumId && input.order && body.get("order") !== input.order) {
    throw new Error("请重新确认显示顺序");
  }
  return body;
};

// The uploader autosaves named fields independently of the final form. Only
// controls inside the form participate in the browser's native submission.
const preparePhotos = (
  session: AlbumSession,
  form: HTMLFormElement,
  photos: AlbumInput["photos"]
) => {
  const panel = form.querySelector("#photo-upload");
  for (const slot of panel?.querySelectorAll<HTMLElement>(
    ".pic-slot[data-pid]"
  ) ?? []) {
    if (!photos.some((photo) => photo.id === slot.dataset.pid)) {
      throw new Error("相册中还有其他照片草稿，未提交本次修改");
    }
    slot.remove();
  }
  const draft = draftFields(session);
  if (
    !photos.length ||
    new Set(photos.map((photo) => photo.id)).size !== photos.length
  ) {
    throw new Error("请确认上传的照片");
  }
  for (const photo of photos) {
    const slot = photoFields(session, photo.id);
    const caption = slot.querySelector<HTMLTextAreaElement>("textarea");
    const tags = slot.querySelector<HTMLInputElement>(".field-photo-tags");
    if (!caption?.name || !tags?.name) {
      throw new Error("无法读取照片信息字段");
    }
    caption.value = photo.description;
    tags.value = photo.tags.join(",");
    draft.set(caption.name, caption.value);
    draft.set(tags.name, tags.value);
    panel?.append(
      ...slot.querySelectorAll("input[name],textarea[name],select[name]")
    );
  }
  return draft;
};

const saveAlbum = async (
  session: AlbumSession,
  input: AlbumInput
): Promise<{ url: string }> => {
  if (
    input.albumId &&
    !session.albums.some((album) => album.id === input.albumId)
  ) {
    throw new Error("请选择可用的相册");
  }
  if (!input.albumId && input.original && !session.declaration) {
    throw new Error("无法确认原创声明");
  }
  const form = session.form.cloneNode(true) as HTMLFormElement;
  for (const radio of form.querySelectorAll('input[name="album"]')) {
    radio.remove();
  }
  if (form.method.toLowerCase() !== "post") {
    throw new Error("无法读取相册保存设置");
  }
  const action = endpoint(form.getAttribute("action") || page);
  const draft = preparePhotos(session, form, input.photos);
  const body = formFields(form, input);
  await postDraft(session.autosaveUrl, draft);
  if (input.photos.length > 1) {
    const order = draftFields(session);
    order.set("order_info", input.photos.map((photo) => photo.id).join("|"));
    await postDraft(session.autosaveUrl, order);
  }
  const response = await fetch(action, {
    method: "POST",
    body,
    credentials: "same-origin",
  });
  const text = await readResponse(response);
  checkResult(text);
  if (
    !/^https:\/\/www\.douban\.com\/photos\/album\/\d+\/?(?:[?#].*)?$/u.test(
      response.url
    )
  ) {
    throw new Error("豆瓣未确认相册保存成功");
  }
  return { url: response.url };
};

const searchChannels = async (
  query: string,
  signal: AbortSignal
): Promise<Choice[]> => {
  const base = "https://m.douban.com/rexxar/api/v2/global_tag";
  const q = query.trim();
  const response = q
    ? await fetch(`${base}/search?${new URLSearchParams({ q, count: "40" })}`, {
        signal,
      })
    : await fetch(`${base}/parse`, {
        signal,
        method: "POST",
        body: new URLSearchParams({
          text: "",
          target_type: "photo_album",
          count: "40",
        }),
      });
  const data = checkResult(await readResponse(response));
  if (!Array.isArray(data?.tags)) {
    throw new TypeError("无法获取频道");
  }
  return data.tags.flatMap((tag: unknown) =>
    isRecord(tag) && typeof tag.name === "string" && tag.name
      ? [{ id: tag.name, name: tag.name }]
      : []
  );
};

export type { AlbumProtocol };
export {
  AlbumLoginError,
  loadAlbumSession,
  uploadPhoto,
  removePhoto,
  saveAlbum,
  searchChannels,
};
