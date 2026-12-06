import { $$ } from "@/shared/utils/dom";
import { gmGetResponse } from "@/shared/utils/request";

import type { DiscussionsPage } from "./domain";
import {
  extractForumInfo,
  extractGroup,
  extractGroupPosting,
  linkUrl,
} from "./metadata";
import { classifyDiscussions } from "./navigation";
import type { DiscussionSource } from "./navigation";
import { extractTopic } from "./topics";

const pageStart = (url: URL): number =>
  Number(url.searchParams.get("start") ?? 0);

const listView = (url: URL, source: DiscussionSource): string | null => {
  const param = source.kind === "group" ? "type" : "sort_by";
  const values = url.searchParams.getAll(param);
  return values.length > 1
    ? null
    : values[0] || (source.kind === "forum" ? "time" : "");
};

const extractNext = (
  doc: Document,
  url: URL,
  source: DiscussionSource
): string | null => {
  const current = pageStart(url);
  const view = listView(url, source);
  let next: URL | undefined;
  for (const link of doc.querySelectorAll(
    ".paginator a[href], .group-topics-more a[href]"
  )) {
    const target = linkUrl(link, url);
    if (
      !target ||
      classifyDiscussions(target.href)?.href !== source.href ||
      listView(target, source) !== view
    ) {
      continue;
    }
    const start = pageStart(target);
    if (!Number.isSafeInteger(start) || start <= current) {
      continue;
    }
    if (link.matches('.next a, [rel~="next"]')) {
      return target.href;
    }
    if (!next || start < pageStart(next)) {
      next = target;
    }
  }
  return next?.href ?? null;
};

const fetchDiscussionsPage = async (
  href: string,
  signal: AbortSignal
): Promise<DiscussionsPage> => {
  const source = classifyDiscussions(href);
  if (!source) {
    throw new Error("讨论列表导航目标无效");
  }
  const requested = new URL(href);
  requested.hash = "";
  const view = listView(requested, source);
  if (view === null) {
    throw new Error("讨论列表导航目标无效");
  }
  const response = await gmGetResponse(requested.href, location.href, {
    signal,
  });
  const url = new URL(response.finalUrl);
  if (
    classifyDiscussions(url.href)?.href !== source.href ||
    pageStart(url) !== pageStart(requested) ||
    listView(url, source) !== view
  ) {
    throw new Error("豆瓣将讨论列表转到了其他页面");
  }
  const doc = new DOMParser().parseFromString(
    response.responseText,
    "text/html"
  );
  const tables = $$("table.olt", doc);
  if (tables.length === 0) {
    throw new Error("无法读取讨论列表");
  }
  const topics = $$<HTMLTableRowElement>("table.olt tr", doc).flatMap((row) => {
    const topic = extractTopic(row, url, source);
    return topic ? [topic] : [];
  });
  const group =
    source.kind === "group" ? extractGroup(doc, url, source) : undefined;
  return {
    ...(group ? { group } : {}),
    ...(source.kind === "group"
      ? extractGroupPosting(doc, url, source)
      : extractForumInfo(doc, url, source)),
    next: extractNext(doc, url, source),
    source,
    topics,
  };
};

export { fetchDiscussionsPage };
