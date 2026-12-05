const movieOrigin = "https://movie.douban.com";
const uploadPath = /^\/subject\/(?<subjectId>\d+)\/mupload\/?$/u;
const uploadEndpoint = `${movieOrigin}/j/addphoto`;
const deleteEndpoint = `${movieOrigin}/j/deletephoto`;
const editEndpoint = `${movieOrigin}/photos/edit_upload`;
const finishEndpoint = `${movieOrigin}/photos/finish_upload`;

type UploadOption = { value: string; label: string };
type UploadTypeGroup = { label: string; options: UploadOption[] };

type UploadEntry = {
  id: string;
  src: string;
  name: string;
  type: string;
  country: string;
  customCountry: string;
  description: string;
  typeGroups: UploadTypeGroup[];
  countries: UploadOption[];
};

type UploadMetadata = {
  ck: string;
  photoIds: string;
  subjectId: string;
  personageId: string;
  entries: UploadEntry[];
};

type UploadSession = {
  ck: string;
  subjectId: string;
  uploadAuthToken: string;
  uid: string;
};

const movieUrl = (value: string, base: string): URL | null => {
  if (!value.trim()) {
    return null;
  }
  try {
    const url = new URL(value, base);
    return url.origin === movieOrigin && !url.username && !url.password
      ? url
      : null;
  } catch {
    return null;
  }
};

const safePhotoUploadHref = (value: string, baseHref: string): string => {
  const url = movieUrl(value, baseHref);
  return url && uploadPath.test(url.pathname) && !url.search && !url.hash
    ? url.href
    : "";
};

const parseHtml = (html: string): Document =>
  new DOMParser().parseFromString(html, "text/html");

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

const hiddenValue = (form: HTMLFormElement, name: string): string | undefined =>
  form.querySelector<HTMLInputElement>(`input[type="hidden"][name="${name}"]`)
    ?.value;

const matchesEndpoint = (
  value: string | null,
  base: string,
  endpoint: string
): boolean => movieUrl(value ?? "", base)?.href === endpoint;

const readSessionParams = (doc: Document): Map<string, string> => {
  const scripts = Array.from(
    doc.querySelectorAll("script:not([src])"),
    (script) => script.textContent
  ).join("\n");
  const params = scripts.match(
    /\bwindow\.request_params\s*=\s*\{(?<fields>[^{}]*)\}/u
  )?.groups?.fields;
  if (
    !params ||
    !matchesEndpoint(
      scripts.match(
        /\bwindow\.upload_url\s*=\s*(?<quote>['"])(?<path>[^'"\r\n]*)\k<quote>/u
      )?.groups?.path ?? null,
      movieOrigin,
      uploadEndpoint
    ) ||
    !matchesEndpoint(
      scripts.match(
        /\bwindow\.delete_url\s*=\s*(?<quote>['"])(?<path>[^'"\r\n]*)\k<quote>/u
      )?.groups?.path ?? null,
      movieOrigin,
      deleteEndpoint
    )
  ) {
    throw new Error("图片上传接口不符合预期");
  }

  const fields = new Map<string, string>();
  for (const match of params.matchAll(
    /(?:^|,)\s*(?<key>\w+)\s*:\s*(?:(?<quote>['"])(?<text>[^'"\\\r\n]*)\k<quote>|(?<number>\d+))\s*(?=,|$)/gu
  )) {
    const key = match.groups?.key;
    const value = match.groups?.text ?? match.groups?.number;
    if (key && value !== undefined) {
      fields.set(key, value);
    }
  }
  return fields;
};

const parseUploadSession = (
  doc: Document,
  url: string,
  subjectId: string
): UploadSession | null => {
  const form = doc.querySelector<HTMLFormElement>("form#upload");
  if (!form && hasLoginForm(doc, url)) {
    return null;
  }
  if (
    !form ||
    form.method !== "post" ||
    form.enctype !== "multipart/form-data" ||
    !matchesEndpoint(form.getAttribute("action"), url, editEndpoint)
  ) {
    throw new Error("图片上传表单不符合预期");
  }

  const ck = hiddenValue(form, "ck");
  const params = readSessionParams(doc);
  const uid = params.get("uid");
  const uploadAuthToken = params.get("upload_auth_token");
  if (
    !ck ||
    !uid ||
    !uploadAuthToken ||
    hiddenValue(form, "photo_ids") === undefined ||
    hiddenValue(form, "subject_id") !== subjectId ||
    params.get("subject_id") !== subjectId ||
    params.get("category") !== "photo"
  ) {
    throw new Error("图片上传表单缺少会话信息");
  }
  return { ck, subjectId, uid, uploadAuthToken };
};

const readUploadSession = async (
  href: string,
  signal: AbortSignal
): Promise<UploadSession | null> => {
  const url = safePhotoUploadHref(href, movieOrigin);
  const subjectId =
    url && uploadPath.exec(new URL(url).pathname)?.groups?.subjectId;
  if (!subjectId) {
    throw new Error("图片上传地址不符合预期");
  }

  const response = await fetch(url, {
    credentials: "same-origin",
    referrerPolicy: "same-origin",
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
  });
  if (response.status === 401 || isLoginUrl(response.url)) {
    return null;
  }
  const normalizedUrl = response.url.endsWith("/")
    ? response.url.slice(0, -1)
    : response.url;
  if (
    !response.ok ||
    normalizedUrl !== `${movieOrigin}/subject/${subjectId}/mupload`
  ) {
    throw new Error("无法载入图片上传表单");
  }
  return parseUploadSession(parseHtml(await response.text()), url, subjectId);
};

const isPhotoId = (id: string): boolean => /^\d+$/u.test(id);

const parseUploadResult = (xhr: XMLHttpRequest): string => {
  if (
    xhr.status < 200 ||
    xhr.status >= 300 ||
    xhr.responseURL !== uploadEndpoint
  ) {
    throw new Error("图片上传失败");
  }
  const result: unknown = JSON.parse(xhr.responseText);
  if (
    !result ||
    typeof result !== "object" ||
    !("id" in result) ||
    ("error" in result && result.error)
  ) {
    throw new Error("豆瓣未确认图片上传成功");
  }
  const { id } = result;
  const photoId =
    typeof id === "string" || Number.isSafeInteger(id) ? String(id) : "";
  if (!isPhotoId(photoId)) {
    throw new Error("豆瓣返回了无效的图片编号");
  }
  return photoId;
};

const uploadPhoto = (
  session: UploadSession,
  file: File,
  signal: AbortSignal,
  onProgress: (percentage: number) => void
): Promise<string> =>
  // eslint-disable-next-line promise/avoid-new -- Bridge XHR event callbacks to the upload promise.
  new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const body = new FormData();
    body.set("subject_id", session.subjectId);
    body.set("upload_auth_token", session.uploadAuthToken);
    body.set("uid", session.uid);
    body.set("category", "photo");
    body.set("ck", session.ck);
    body.set("file", file);

    const xhr = new XMLHttpRequest();
    let settled = false;
    const onAbort = (): void => {
      settled = true;
      reject(signal.reason ?? new DOMException("图片上传已取消", "AbortError"));
      xhr.abort();
    };
    const cleanup = (): void => {
      settled = true;
      signal.removeEventListener("abort", onAbort);
    };
    const onFailure = (): void => {
      cleanup();
      reject(new Error("图片上传请求失败"));
    };

    xhr.open("POST", uploadEndpoint);
    xhr.timeout = 90_000;
    xhr.upload.addEventListener("progress", (event) => {
      if (!settled && event.lengthComputable && event.total > 0) {
        const percentage = (event.loaded / event.total) * 100;
        if (Number.isFinite(percentage)) {
          onProgress(Math.max(0, Math.min(100, Math.round(percentage))));
        }
      }
    });
    xhr.addEventListener(
      "load",
      () => {
        cleanup();
        try {
          resolve(parseUploadResult(xhr));
        } catch {
          reject(new Error("豆瓣未确认图片上传成功"));
        }
      },
      { once: true }
    );
    xhr.addEventListener("abort", onFailure, { once: true });
    xhr.addEventListener("error", onFailure, { once: true });
    xhr.addEventListener("timeout", onFailure, { once: true });
    signal.addEventListener("abort", onAbort, { once: true });
    try {
      xhr.send(body);
    } catch {
      onFailure();
    }
  });

const deletePhoto = async (
  session: UploadSession,
  id: string,
  signal: AbortSignal
): Promise<void> => {
  if (!isPhotoId(id)) {
    throw new Error("无效的图片编号");
  }
  const body = new URLSearchParams({
    // Native FilePond sends the uninterpolated template token.
    page_id: `\${subject.id}`,
    photo_id: id,
    ck: session.ck,
  });
  const response = await fetch(deleteEndpoint, {
    method: "POST",
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    credentials: "same-origin",
    mode: "same-origin",
    redirect: "error",
  });
  if (!response.ok || response.url !== deleteEndpoint) {
    throw new Error("无法删除图片草稿");
  }
  const result: unknown = await response.json().catch(() => null);
  if (
    !result ||
    typeof result !== "object" ||
    !("r" in result) ||
    result.r !== 0
  ) {
    throw new Error("豆瓣未确认图片草稿已删除");
  }
};

const toOption = (option: HTMLOptionElement): UploadOption => ({
  value: option.value,
  label: (option.getAttribute("label") ?? option.textContent).trim(),
});

const readOptions = (root: Element): UploadOption[] =>
  [...root.querySelectorAll("option")]
    .filter(
      (option) => !option.disabled && !option.closest("optgroup[disabled]")
    )
    .map(toOption);

const readTypeGroups = (select: HTMLSelectElement): UploadTypeGroup[] => {
  const groups: UploadTypeGroup[] = [];
  for (const child of select.children) {
    if (child instanceof HTMLOptGroupElement) {
      groups.push({
        label: child.getAttribute("label") ?? "",
        options: readOptions(child),
      });
    } else if (child instanceof HTMLOptionElement && !child.disabled) {
      const option = toOption(child);
      const group = groups.at(-1);
      if (group?.label === "") {
        group.options.push(option);
      } else {
        groups.push({ label: "", options: [option] });
      }
    }
  }
  return groups.filter((group) => group.options.length > 0);
};

const readImageSrc = (value: string | null | undefined): string => {
  if (!value) {
    return "";
  }
  try {
    const url = new URL(value, editEndpoint);
    const doubanImage =
      url.protocol === "https:" &&
      !url.port &&
      /^img\d+\.doubanio\.com$/u.test(url.hostname);
    return (url.origin === movieOrigin || doubanImage) &&
      !url.username &&
      !url.password
      ? url.href
      : "";
  } catch {
    return "";
  }
};

const readEntry = (form: HTMLFormElement, id: string): UploadEntry => {
  const type = form.querySelector<HTMLSelectElement>(
    `select[name="type-${id}"]`
  );
  const item = type?.closest(".item");
  const description = item?.querySelector<HTMLTextAreaElement>(
    `textarea[name="desc-${id}"]`
  );
  if (!type || !item || !description) {
    throw new Error("图片信息表单缺少字段");
  }
  const typeGroups = readTypeGroups(type);
  if (!typeGroups.length) {
    throw new Error("图片信息表单缺少类型选项");
  }
  const country = item.querySelector<HTMLSelectElement>(
    `select[name="country-${id}"]`
  );
  const image = item.querySelector<HTMLImageElement>(".info-pic img");
  return {
    id,
    src: readImageSrc(image?.getAttribute("src")),
    name: image?.alt.trim() || image?.title.trim() || "",
    type: type.value,
    country: country?.value ?? "",
    customCountry: "",
    description: description.value,
    typeGroups,
    countries: country ? readOptions(country) : [],
  };
};

const readUploadMetadata = async (
  session: UploadSession,
  ids: string[],
  signal: AbortSignal
): Promise<UploadMetadata> => {
  const expectedIds = new Set(ids);
  if (
    !ids.length ||
    ids.some((id) => !isPhotoId(id)) ||
    expectedIds.size !== ids.length
  ) {
    throw new Error("无效的图片编号");
  }
  const body = new FormData();
  body.set("ck", session.ck);
  body.set("photo_ids", `|${ids.join("|")}`);
  body.set("subject_id", session.subjectId);
  const response = await fetch(editEndpoint, {
    method: "POST",
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    credentials: "same-origin",
    mode: "same-origin",
    redirect: "error",
  });
  if (!response.ok || response.url !== editEndpoint) {
    throw new Error("无法载入图片信息表单");
  }

  const doc = parseHtml(await response.text());
  const form = doc.querySelector<HTMLFormElement>("form#info-setting");
  if (
    !form ||
    form.method !== "post" ||
    (
      form.getAttribute("enctype") ?? "application/x-www-form-urlencoded"
    ).toLowerCase() !== "application/x-www-form-urlencoded" ||
    !matchesEndpoint(form.getAttribute("action"), editEndpoint, finishEndpoint)
  ) {
    throw new Error("图片信息表单不符合预期");
  }
  const ck = hiddenValue(form, "ck");
  const subjectId = hiddenValue(form, "subject_id");
  const photoIds = hiddenValue(form, "photo_ids");
  const personageId = hiddenValue(form, "personage_id");
  if (
    !ck ||
    subjectId !== session.subjectId ||
    !photoIds ||
    personageId === undefined
  ) {
    throw new Error("图片信息表单缺少会话信息");
  }
  const returnedIds = photoIds.split("|");
  if (
    returnedIds.length !== expectedIds.size ||
    returnedIds.some((id) => !expectedIds.delete(id))
  ) {
    throw new Error("图片信息与上传的草稿不匹配");
  }
  return {
    ck,
    subjectId,
    photoIds,
    personageId,
    entries: ids.map((id) => readEntry(form, id)),
  };
};

const showsUploadCountry = (type: string): boolean =>
  Boolean(type) && !type.startsWith("S-");

const setEntryFields = (
  body: URLSearchParams,
  entry: UploadEntry,
  original: UploadEntry
): void => {
  const { id, type, customCountry, description } = entry;
  const country = showsUploadCountry(type) ? entry.country : "";
  if (
    !type ||
    !original.typeGroups.some((group) =>
      group.options.some((option) => option.value === type)
    )
  ) {
    throw new Error("请选择有效的图片类型");
  }
  body.set(`type-${id}`, type);
  if (original.countries.length || country) {
    if (
      country &&
      !original.countries.some((option) => option.value === country)
    ) {
      throw new Error("请选择有效的国家或地区");
    }
    // The form exposes the add sentinel, but read-only evidence cannot confirm its
    // serialization. Assume the replacement text uses the existing country field.
    const countryValue = country === "add" ? customCountry.trim() : country;
    if (country === "add" && !countryValue) {
      throw new Error("请填写国家或地区");
    }
    body.set(`country-${id}`, countryValue);
  }
  body.set(`desc-${id}`, description);
};

const submitUploadMetadata = async (
  metadata: UploadMetadata,
  entries: UploadEntry[],
  signal: AbortSignal
): Promise<void> => {
  const originals = new Map(metadata.entries.map((entry) => [entry.id, entry]));
  if (!entries.length || entries.length !== originals.size) {
    throw new Error("图片信息与上传的草稿不匹配");
  }
  const body = new URLSearchParams({
    ck: metadata.ck,
    photo_ids: metadata.photoIds,
    subject_id: metadata.subjectId,
    personage_id: metadata.personageId,
  });
  for (const entry of entries) {
    const original = originals.get(entry.id);
    if (!original) {
      throw new Error("图片信息与上传的草稿不匹配");
    }
    originals.delete(entry.id);
    setEntryFields(body, entry, original);
  }

  const response = await fetch(finishEndpoint, {
    method: "POST",
    body,
    signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
    credentials: "same-origin",
    mode: "same-origin",
  });
  // Require the subject's gallery, which can be checked read-only. The POST
  // redirect itself cannot be observed without submitting real photos.
  const gallery = `${movieOrigin}/subject/${metadata.subjectId}/all_photos`;
  const resultUrl = new URL(response.url || finishEndpoint);
  if (
    !response.ok ||
    resultUrl.origin !== movieOrigin ||
    resultUrl.pathname.replace(/\/$/u, "") !== new URL(gallery).pathname
  ) {
    throw new Error("豆瓣未确认图片信息提交成功");
  }
  const doc = parseHtml(await response.text());
  if (
    doc.querySelector("form#info-setting, form#upload") ||
    hasLoginForm(doc, gallery)
  ) {
    throw new Error("豆瓣未确认图片信息提交成功");
  }
};

export {
  deletePhoto,
  readUploadMetadata,
  readUploadSession,
  safePhotoUploadHref,
  showsUploadCountry,
  submitUploadMetadata,
  uploadPhoto,
};
export type { UploadEntry, UploadMetadata, UploadSession };
