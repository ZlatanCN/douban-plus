import {
  hasDoubanLoginForm,
  isDoubanLoginUrl,
  isRecord,
  parseHtml,
  safeText,
} from "@/shared/utils/dom";
import { getCk } from "@/shared/utils/request";

type DoulistDraft = {
  title: string;
  about: string;
  tags: string[];
  private: boolean;
  cover: File | null;
};
class DoulistLoginError extends Error {
  constructor() {
    super("请登录豆瓣后重试");
    this.name = "DoulistLoginError";
  }
}
const page = "https://www.douban.com/doulist/new";
const failure = "无法确认创建结果，请先检查主页豆列";

// The native response contains only the destination. A detail read must never turn a successful POST into a retry.
const readDoulistTitle = async (id: string) => {
  const href = `https://www.douban.com/doulist/${id}/`;
  try {
    const response = await fetch(href, {
      credentials: "same-origin",
      redirect: "error",
      signal: AbortSignal.timeout(2500),
    });
    if (response.ok) {
      const doc = parseHtml(await response.text());
      return safeText(doc.querySelector("h1 span"));
    }
  } catch {
    return "";
  }
  return "";
};

const createDoulist = async (draft: DoulistDraft) => {
  const ck = getCk();
  if (!ck) {
    throw new DoulistLoginError();
  }
  const data = new FormData();
  const title = draft.title.trim();
  data.set("ck", ck);
  data.set("category", "");
  data.set("dl_title", title);
  data.set("dl_about", draft.about);
  for (const tag of draft.tags) {
    data.append("dl_tags", tag);
  }
  data.set("dl_private", String(draft.private));
  if (draft.cover) {
    data.set("dl_avatar", draft.cover);
  }
  data.set("dl_submit", "创建豆列");
  const response = await fetch(page, {
    method: "POST",
    body: data,
    credentials: "same-origin",
    signal: AbortSignal.timeout(30_000),
  });
  if (response.status === 401 || isDoubanLoginUrl(response.url)) {
    throw new DoulistLoginError();
  }
  const text = await response.text();
  if (text.trimStart().startsWith("<")) {
    if (hasDoubanLoginForm(parseHtml(text), page)) {
      throw new DoulistLoginError();
    }
    throw new Error(failure);
  }
  const result: unknown = JSON.parse(text);
  if (!isRecord(result)) {
    throw new Error(failure);
  }
  if (response.status !== 200 || result.r || typeof result.data !== "string") {
    throw new Error(
      typeof result.msg === "string" && result.msg ? result.msg : failure
    );
  }
  const url = new URL(result.data, page);
  const id = url.pathname.match(/^\/doulist\/(?<id>\d+)\/?$/u)?.groups?.id;
  if (url.origin !== new URL(page).origin || !id) {
    throw new Error(failure);
  }
  return { id, title };
};
export { createDoulist, DoulistLoginError, readDoulistTitle };
export type { DoulistDraft };
