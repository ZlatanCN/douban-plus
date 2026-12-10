import { safeText } from "@/shared/utils/dom";

import type { DiscussionGroupInfo, DiscussionsPage } from "./domain";
import { GROUP_ORIGIN } from "./navigation";
import type { DiscussionSource } from "./navigation";

const readCount = (text: string): number | undefined => {
  const digits = text.match(/\d[\d,]*/u)?.[0];
  const count = Number(digits?.replaceAll(",", ""));
  return Number.isSafeInteger(count) ? count : undefined;
};

const linkUrl = (link: Element | null | undefined, base: URL): URL | null => {
  const href = link?.getAttribute("href")?.trim();
  const url = href ? URL.parse(href, base) : null;
  return url && !url.username && !url.password ? url : null;
};

const extractGroup = (
  doc: Document,
  url: URL,
  source: DiscussionSource
): DiscussionGroupInfo | undefined => {
  const header = doc.querySelector("#group-info");
  const name = safeText(header?.querySelector("h1"));
  if (!name) {
    return undefined;
  }
  const icon = header?.querySelector(".group-icon img.groupicon");
  const iconSrc = icon?.getAttribute("src");
  const iconUrl = iconSrc ? URL.parse(iconSrc, url) : null;
  const memberCount = readCount(
    safeText(doc.querySelector(`a[href*="/group/${source.id}/members"]`))
  );
  const categoryLabel = /^(?:小组类型|(?:小组)?分类)\s*[:：]\s*/u;
  const category = [...doc.querySelectorAll(".group-board .group-info-item")]
    .map(safeText)
    .find((text) => categoryLabel.test(text))
    ?.replace(categoryLabel, "");
  const intro = safeText(doc.querySelector(".group-intro"));
  const rules = safeText(doc.querySelector(".group-rules"));
  return {
    ...(category ? { category } : {}),
    ...(iconUrl?.protocol === "https:" &&
    iconUrl.hostname.endsWith(".doubanio.com")
      ? { iconHref: iconUrl.href }
      : {}),
    ...(intro ? { intro } : {}),
    ...(memberCount === undefined ? {} : { memberCount }),
    name,
    official: Boolean(header?.querySelector(".icon-official")),
    ...(rules ? { rules } : {}),
  };
};

const extractGroupPosting = (
  doc: Document,
  url: URL,
  source: DiscussionSource
): Pick<DiscussionsPage, "postingStatus" | "startDiscussionHref"> => {
  const bar = doc.querySelector("#group-new-topic-bar");
  const text = safeText(bar);
  if (/只有小组成员|请先加入小组/u.test(text)) {
    return { postingStatus: "join" };
  }
  if (/登录|登陆/u.test(text)) {
    return { postingStatus: "login" };
  }
  const compose = linkUrl(bar?.querySelector('a[href*="new_topic"]'), url);
  return compose?.origin === GROUP_ORIGIN &&
    compose.pathname.replace(/\/$/u, "") === `/group/${source.id}/new_topic`
    ? { postingStatus: "allowed", startDiscussionHref: compose.href }
    : {};
};

const extractForumInfo = (
  doc: Document,
  url: URL,
  source: DiscussionSource
): Pick<
  DiscussionsPage,
  "participantCount" | "startDiscussionHref" | "total"
> => {
  const summary =
    doc.querySelector<HTMLElement>(".lnk-douban-sharing")?.dataset.desc ?? "";
  const total = url.searchParams.get("ep_num")
    ? undefined
    : (readCount(safeText(doc.querySelector(".paginator .count"))) ??
      readCount(summary.match(/\d[\d,]*\s*个话题/u)?.[0] ?? ""));
  const participantCount = readCount(
    summary.match(/\d[\d,]*\s*人参与/u)?.[0] ?? ""
  );
  const compose = linkUrl(doc.querySelector(".bn-new-post"), url);
  const validCompose =
    compose?.origin === GROUP_ORIGIN &&
    compose.pathname.replace(/\/$/u, "") === "/topic/create" &&
    compose.searchParams.get("subject_id") === source.id;
  return {
    ...(participantCount === undefined ? {} : { participantCount }),
    ...(validCompose ? { startDiscussionHref: compose.href } : {}),
    ...(total === undefined ? {} : { total }),
  };
};

export {
  extractForumInfo,
  extractGroup,
  extractGroupPosting,
  linkUrl,
  readCount,
};
