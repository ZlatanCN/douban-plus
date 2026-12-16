import { gmGetResponse, gmPostResponse } from "@/shared/utils/request";

import { accountOrigin } from "./native";

const appsUrl = "https://www.douban.com/accounts/apptokens";
const deletionUrl = `${accountOrigin}/suicide/1`;
const deletionPath = /^\/(?:accounts\/)?suicide\/\d+\/?$/u;
const appPath = /^\/accounts\/apptokens(?:\/[\w-]+)*\/?$/u;
const revokeText = /取消授权|撤销授权|解除授权|^取消$|^撤销$/u;

const within = (value: string, base: string, path: RegExp) => {
  try {
    const url = new URL(value, base);
    return url.origin === new URL(base).origin &&
      !url.username &&
      !url.password &&
      path.test(url.pathname)
      ? url
      : null;
  } catch {
    return null;
  }
};

const postForm = (url: string, fields: URLSearchParams, referer: string) =>
  gmPostResponse(url, fields.toString(), referer);

type AppGrant = {
  id: string;
  name: string;
  url: string;
  fields: URLSearchParams | null;
};

type AppControl = HTMLAnchorElement | HTMLButtonElement | HTMLInputElement;

const appRequest = (control: AppControl) => {
  if (control instanceof HTMLAnchorElement) {
    const url = within(control.getAttribute("href") ?? "", appsUrl, appPath);
    if (
      !url ||
      (!url.search && /^\/accounts\/apptokens\/?$/u.test(url.pathname))
    ) {
      return null;
    }
    return { fields: null, url: url.href };
  }
  const { form } = control;
  const url = within(form?.getAttribute("action") ?? appsUrl, appsUrl, appPath);
  if (!form || !url || control.hasAttribute("formaction") || control.disabled) {
    return null;
  }
  const fields = new URLSearchParams();
  for (const field of form.querySelectorAll<HTMLInputElement>(
    "input[type=hidden][name]:not([disabled])"
  )) {
    fields.append(field.name, field.value);
  }
  if (control.name) {
    fields.append(control.name, control.value);
  }
  if (form.method === "post") {
    return { fields, url: url.href };
  }
  for (const [key, value] of fields) {
    url.searchParams.append(key, value);
  }
  return url.search ? { fields: null, url: url.href } : null;
};

const parseAppGrants = (html: string): AppGrant[] => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const content = doc.querySelector("#content .content");
  if (!content) {
    throw new Error("无法读取第三方应用授权。");
  }
  if (content.textContent.includes("你还没有授权任何第三方应用")) {
    return [];
  }
  const grants = [
    ...content.querySelectorAll<AppControl>(
      "a[href], button[type=submit], button:not([type]), input[type=submit]"
    ),
  ].flatMap((control) => {
    const label =
      control instanceof HTMLInputElement
        ? control.value
        : control.textContent.trim();
    if (!revokeText.test(label)) {
      return [];
    }
    const request = appRequest(control);
    const row = control.closest("tr, li, dl, .item, .app");
    const name = (
      row?.querySelector("th, dt, .title, .name")?.textContent ??
      row?.textContent
    )
      ?.replace(label, "")
      .trim();
    if (!request || !name) {
      return [];
    }
    return [{ ...request, id: `${request.url}|${request.fields ?? ""}`, name }];
  });
  if (!grants.length) {
    throw new Error("豆瓣返回的授权列表无法解析。");
  }
  return grants;
};

const loadAppGrants = async (signal?: AbortSignal) => {
  const response = await gmGetResponse(
    appsUrl,
    appsUrl,
    signal ? { signal } : undefined
  );
  if (!within(response.finalUrl, appsUrl, appPath)) {
    throw new Error("请登录豆瓣后查看应用授权。");
  }
  return parseAppGrants(response.responseText);
};

const revokeAppGrant = async (grant: AppGrant) => {
  await (grant.fields
    ? postForm(grant.url, grant.fields, appsUrl)
    : gmGetResponse(grant.url, appsUrl));
  const grants = await loadAppGrants();
  if (
    grants.some(
      (item) =>
        item.id === grant.id ||
        (item.url === grant.url && item.name === grant.name)
    )
  ) {
    throw new Error("豆瓣未确认取消授权。");
  }
  return grants;
};

const inputTypes = ["text", "password", "tel", "email", "checkbox"] as const;
type InputType = (typeof inputTypes)[number];
const isInputType = (value: string): value is InputType =>
  inputTypes.some((type) => type === value);
type NativeField = {
  label: string;
  name: string;
  required: boolean;
  type: InputType | "radio" | "select-one" | "textarea";
  value: string;
  options?: { label: string; value: string }[];
};

type DeletionStep = {
  action: string;
  fields: NativeField[];
  hidden: URLSearchParams;
  referer: string;
  submit: string;
  text: string[];
  wait: number;
};

type NativeInput = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
const fieldLabel = (field: NativeInput) =>
  field.labels?.[0]?.textContent?.split("»")[0]?.trim() ||
  field.getAttribute("aria-label") ||
  field.getAttribute("placeholder") ||
  field.name;

const readDeletionFields = (form: HTMLFormElement) => {
  const hidden = new URLSearchParams();
  const fields: NativeField[] = [];
  for (const field of form.querySelectorAll<NativeInput>(
    "input[name]:not([disabled]), select[name]:not([disabled]), textarea[name]:not([disabled])"
  )) {
    const { name, type, value, required } = field;
    const label = name === "other_reason" ? "其他原因" : fieldLabel(field);
    if (type === "hidden") {
      hidden.append(name, value);
    } else if (type === "radio") {
      let group = fields.find((item) => item.name === name);
      if (!group) {
        group = {
          label: name === "reason" ? "离开原因" : name,
          name,
          options: [],
          required: true,
          type,
          value: "",
        };
        fields.push(group);
      }
      group.options?.push({
        label: name === "reason" && value === "0" ? "其他原因" : label,
        value,
      });
    } else if (field instanceof HTMLSelectElement && type === "select-one") {
      fields.push({
        label,
        name,
        options: [...field.options].map((item) => ({
          label: item.text,
          value: item.value,
        })),
        required,
        type,
        value,
      });
    } else if (isInputType(type) || type === "textarea") {
      fields.push({ label, name, required, type, value });
    } else if (type !== "submit") {
      throw new Error("此注销步骤需要豆瓣页面提供的验证组件。");
    }
  }
  return { fields, hidden };
};

const parseDeletionStep = (html: string, referer: string): DeletionStep => {
  const current = within(referer, deletionUrl, deletionPath);
  if (!current) {
    throw new Error("豆瓣已跳出注销流程。请核对账号状态。");
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  const matches = [...doc.forms].flatMap((form) => {
    const raw = form.getAttribute("action");
    const action = raw && within(raw, current.href, deletionPath);
    return action && form.method === "post" ? [{ action, form }] : [];
  });
  const [match] = matches;
  if (matches.length !== 1 || !match) {
    throw new Error("豆瓣未返回可识别的注销步骤。请核对账号状态。");
  }
  const { action, form } = match;
  const submitters = form.querySelectorAll<
    HTMLButtonElement | HTMLInputElement
  >("button[type=submit], button:not([type]), input[type=submit]");
  const [submitter] = submitters;
  if (
    !submitter ||
    submitters.length !== 1 ||
    submitter.hasAttribute("formaction")
  ) {
    throw new Error("无法识别豆瓣注销表单的提交操作。");
  }
  const { fields, hidden } = readDeletionFields(form);
  if (submitter.name) {
    hidden.append(submitter.name, submitter.value);
  }
  const text = [
    ...doc.querySelectorAll("#content h2, #content h3, #content p, form p"),
  ].flatMap((element) => {
    const value = element.textContent.trim();
    return value && !element.querySelector("input, select, textarea, button")
      ? [value]
      : [];
  });
  const notice = current.pathname === "/suicide/1";
  return {
    action: action.href,
    fields,
    hidden,
    referer,
    submit: notice
      ? "继续注销"
      : submitter.textContent.trim() || submitter.value || "继续",
    text,
    wait: notice ? 8 : 0,
  };
};

const startDeletion = async () => {
  const response = await gmGetResponse(deletionUrl, deletionUrl);
  return parseDeletionStep(response.responseText, response.finalUrl);
};

const advanceDeletion = async (step: DeletionStep, fields: URLSearchParams) => {
  const response = await postForm(step.action, fields, step.referer).catch(
    () => null
  );
  if (!response) {
    return "unconfirmed";
  }
  try {
    return parseDeletionStep(response.responseText, response.finalUrl);
  } catch {
    const current = within(response.finalUrl, deletionUrl, deletionPath);
    const doc = new DOMParser().parseFromString(
      response.responseText,
      "text/html"
    );
    const confirmed =
      current &&
      [...doc.querySelectorAll("h1, h2, [role=status]")].some((heading) =>
        /^(?:豆瓣)?账号(?:已成功注销|已注销|注销成功)[。！]?$/u.test(
          heading.textContent.trim()
        )
      );
    return confirmed ? "completed" : "unconfirmed";
  }
};

export {
  advanceDeletion,
  isInputType,
  loadAppGrants,
  parseAppGrants,
  parseDeletionStep,
  revokeAppGrant,
  startDeletion,
};
export type { AppGrant, DeletionStep };
