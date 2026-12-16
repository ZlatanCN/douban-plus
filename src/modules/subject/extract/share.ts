import { displayTitle } from "@/modules/subject/display-title";
import type { DoubanData } from "@/modules/subject/domain";
import { $, parseHtml } from "@/shared/utils/dom";

type SubjectShareForm = {
  action: string;
  ck: string;
  desc: string;
  redir: string;
  targetId: string;
  targetType: string;
  title: string;
};

type SubjectShareTarget = {
  desc: string;
  pic: string;
  title: string;
  url: string;
};

type SubjectShareData = {
  form: SubjectShareForm;
  target: SubjectShareTarget;
};

type ExtractShareFallback = {
  fallbackDesc: string;
  fallbackPic: string;
  fallbackTitle: string;
  subjectId: string;
};

const readSnippetForm = (doc: Document): HTMLFormElement | null => {
  const snippet = $<HTMLScriptElement>("#movie-share", doc);
  const rawHtml = snippet?.innerHTML || snippet?.textContent || "";
  if (!rawHtml.trim()) {
    return null;
  }
  return parseHtml(rawHtml).querySelector<HTMLFormElement>("form.movie-share");
};

const inputValue = (form: HTMLFormElement | null, name: string): string =>
  form
    ?.querySelector<HTMLInputElement>(`input[name="${name}"]`)
    ?.value.trim() ?? "";

const defaultSubjectUrl = (doc: Document, subjectId: string): string => {
  const href = doc.defaultView?.location.href;
  if (href && href.includes(`/subject/${subjectId}`)) {
    try {
      const url = new URL(href);
      url.search = "";
      url.hash = "";
      return url.toString();
    } catch {
      return href.split(/[?#]/u)[0] ?? href;
    }
  }
  return `https://movie.douban.com/subject/${subjectId}/`;
};

const safeActionPath = (action: string | null): string => {
  if (!action) {
    return "/j/share";
  }
  if (action.startsWith("/")) {
    return action;
  }
  try {
    const url = new URL(action, "https://movie.douban.com");
    if (url.origin === "https://movie.douban.com") {
      return `${url.pathname}${url.search}`;
    }
  } catch {
    // Fall back to Douban's standard subject share endpoint.
  }
  return "/j/share";
};

const extractShareForm = (
  doc: Document,
  fallback: ExtractShareFallback,
  fallbackUrl: string
): SubjectShareForm => {
  const snippetForm = readSnippetForm(doc);
  return {
    action: safeActionPath(snippetForm?.getAttribute("action") ?? null),
    ck: inputValue(snippetForm, "ck"),
    desc: inputValue(snippetForm, "desc") || fallback.fallbackDesc,
    redir: inputValue(snippetForm, "redir") || fallbackUrl,
    targetId: inputValue(snippetForm, "target-id") || fallback.subjectId,
    targetType: inputValue(snippetForm, "target-type") || "0",
    title: inputValue(snippetForm, "title") || fallback.fallbackTitle,
  };
};

const extractShareTarget = (
  doc: Document,
  fallback: ExtractShareFallback,
  fallbackUrl: string
): SubjectShareTarget => {
  const bnShare =
    $<HTMLElement>(".bn-sharing", doc) ?? $<HTMLElement>(".lnk-sharing", doc);
  return {
    desc:
      bnShare?.dataset.desc?.trim() ||
      `《${fallback.fallbackTitle}》 (来自豆瓣)`,
    pic: bnShare?.dataset.pic?.trim() || fallback.fallbackPic,
    title:
      bnShare?.dataset.title?.trim() || `${fallback.fallbackTitle} (来自豆瓣)`,
    url: bnShare?.dataset.url?.trim() || fallbackUrl,
  };
};

/** Extract native `#movie-share` recommendation payload and `.bn-sharing` metadata. */
const extractSubjectShare = (
  doc: Document,
  fallback: ExtractShareFallback
): SubjectShareData => {
  const fallbackUrl = defaultSubjectUrl(doc, fallback.subjectId);
  return {
    form: extractShareForm(doc, fallback, fallbackUrl),
    target: extractShareTarget(doc, fallback, fallbackUrl),
  };
};

const extractSubjectShareForData = (
  doc: Document,
  data: Pick<
    DoubanData,
    "info" | "poster" | "rating" | "subjectId" | "title" | "year"
  >
): SubjectShareData => {
  const title = displayTitle(data.title);
  return extractSubjectShare(doc, {
    fallbackDesc: [
      data.info.country,
      data.rating ? `${data.rating.score}分(${data.rating.count}评价)` : "",
    ]
      .filter(Boolean)
      .join(" / "),
    fallbackPic: data.poster ?? "",
    fallbackTitle: `${title}${data.year ? ` (${data.year})` : ""}`,
    subjectId: data.subjectId,
  });
};

export { extractSubjectShare, extractSubjectShareForData };
export type { SubjectShareData, SubjectShareForm, SubjectShareTarget };
