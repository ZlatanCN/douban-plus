import { $$ } from "@/shared/utils/dom";
import { gmGetResponse } from "@/shared/utils/request";

import type { DiscussionsPage } from "./domain";
import { extractGroupFilters } from "./filters";
import {
  extractForumInfo,
  extractGroup,
  extractGroupPosting,
  linkUrl,
} from "./metadata";
import { classifyDiscussions, readNumericParam } from "./navigation";
import type { DiscussionSource } from "./navigation";
import { extractTopic } from "./topics";

type ListPosition = {
  episode: string;
  start: number;
  tab: string;
  view: string;
};

const listPosition = (
  url: URL,
  source: DiscussionSource
): ListPosition | null => {
  const offset = readNumericParam(url, "start");
  const start = Number(offset);
  if (offset === null || !Number.isSafeInteger(start)) {
    return null;
  }
  if (source.kind === "forum") {
    const values = url.searchParams.getAll("sort_by");
    const view = values[0] || "time";
    const episode = readNumericParam(url, "ep_num");
    return values.length <= 1 &&
      (view === "time" || view === "vote") &&
      episode !== null
      ? { episode, start, tab: "", view }
      : null;
  }
  const values = url.searchParams.getAll("type");
  const view = values[0] || "new";
  const tab = readNumericParam(url, "tab");
  const episode = readNumericParam(url, "episode");
  return values.length <= 1 &&
    (view === "new" || view === "essence" || view === "elite") &&
    tab !== null &&
    episode !== null
    ? { episode, start, tab, view }
    : null;
};

const sameFilters = (left: ListPosition, right: ListPosition): boolean =>
  left.view === right.view &&
  left.tab === right.tab &&
  left.episode === right.episode;

const extractNext = (
  doc: Document,
  url: URL,
  source: DiscussionSource,
  current: ListPosition
): string | null => {
  let next: { href: string; start: number } | undefined;
  for (const link of doc.querySelectorAll(
    ".paginator a[href], .group-topics-more a[href]"
  )) {
    const target = linkUrl(link, url);
    if (!target || classifyDiscussions(target.href)?.href !== source.href) {
      continue;
    }
    const position = listPosition(target, source);
    if (
      !position ||
      position.start <= current.start ||
      !sameFilters(position, current)
    ) {
      continue;
    }
    if (link.matches('.next a, [rel~="next"]')) {
      return target.href;
    }
    if (!next || position.start < next.start) {
      next = { href: target.href, start: position.start };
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
  const current = listPosition(requested, source);
  if (!current) {
    throw new Error("讨论列表导航目标无效");
  }
  const response = await gmGetResponse(requested.href, location.href, {
    signal,
  });
  const url = URL.parse(response.finalUrl);
  const result = url && listPosition(url, source);
  if (
    !url ||
    classifyDiscussions(url.href)?.href !== source.href ||
    !result ||
    result.start !== current.start ||
    !sameFilters(result, current)
  ) {
    throw new Error("豆瓣将讨论列表转到了其他页面");
  }
  const doc = new DOMParser().parseFromString(
    response.responseText,
    "text/html"
  );
  const emptyGroupList =
    source.kind === "group" &&
    /\/discussion\/?$/u.test(url.pathname) &&
    doc.querySelector(".article #group-new-topic-bar.discussion");
  if (!doc.querySelector("table.olt") && !emptyGroupList) {
    throw new Error("无法读取讨论列表");
  }
  const topics = $$<HTMLTableRowElement>("table.olt tr", doc).flatMap((row) => {
    const topic = extractTopic(row, url, source);
    return topic ? [topic] : [];
  });
  const group =
    source.kind === "group" ? extractGroup(doc, url, source) : undefined;
  const groupFilters =
    source.kind === "group" ? extractGroupFilters(doc, url, source) : undefined;
  return {
    ...(group ? { group } : {}),
    ...(groupFilters ? { groupFilters } : {}),
    ...(source.kind === "group"
      ? extractGroupPosting(doc, url, source)
      : extractForumInfo(doc, url, source)),
    next: extractNext(doc, url, source, result),
    source,
    topics,
  };
};

export { fetchDiscussionsPage };
