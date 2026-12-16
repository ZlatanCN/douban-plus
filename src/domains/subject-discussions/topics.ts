import { safeText } from "@/shared/utils/dom";

import type { DiscussionListTopic } from "./domain";
import { linkUrl, readCount } from "./metadata";
import { FORUM_ORIGIN, GROUP_ORIGIN } from "./navigation";
import type { DiscussionSource } from "./navigation";

const topicId = (url: URL, source: DiscussionSource): string | undefined => {
  if (source.kind === "group" && url.origin === GROUP_ORIGIN) {
    const id = /^\/group\/topic\/(?<id>\d+)\/?$/u.exec(url.pathname)?.groups
      ?.id;
    return id && `group:${id}`;
  }
  if (source.kind === "forum" && url.origin === FORUM_ORIGIN) {
    const match =
      /^\/subject\/(?<subject>\d+)\/discussion\/(?<id>\d+)\/?$/u.exec(
        url.pathname
      )?.groups;
    if (match?.subject === source.id) {
      return `forum:${match.id}`;
    }
  }
  if (source.kind === "forum" && url.origin === GROUP_ORIGIN) {
    const id = /^\/topic\/(?<id>\d+)\/?$/u.exec(url.pathname)?.groups?.id;
    return id && `topic:${id}`;
  }
  return undefined;
};

const extractAuthor = (
  cell: HTMLTableCellElement | undefined,
  base: URL
): DiscussionListTopic["author"] => {
  const link = cell?.querySelector("a");
  const name = safeText(link ?? cell).replace(/^来自\s*/u, "");
  if (!name) {
    return undefined;
  }
  const url = linkUrl(link, base);
  const href =
    url?.origin === GROUP_ORIGIN && /^\/people\/[^/]+\/?$/u.test(url.pathname)
      ? url.href
      : undefined;
  return href ? { href, name } : { name };
};

const extractTopic = (
  row: HTMLTableRowElement,
  base: URL,
  source: DiscussionSource
): DiscussionListTopic | undefined => {
  const [titleCell, authorCell, replyCell, timeCell] = row.cells;
  if (!titleCell || row.classList.contains("th")) {
    return undefined;
  }
  const link = titleCell.querySelector("a[href]");
  const url = linkUrl(link, base);
  const visibleTitle = safeText(link);
  const rawTitle = link?.getAttribute("title")?.trim() || visibleTitle;
  const id = url && topicId(url, source);
  if (!url || !id || !rawTitle) {
    return undefined;
  }
  if (url.searchParams.has("_spm_id")) {
    url.searchParams.delete("_spm_id");
  }
  const episodePrefix = /^(?<episode>S\d+E\d+)\s*[|｜]\s*(?=\S)/iu;
  const episode = (
    episodePrefix.exec(rawTitle) ?? episodePrefix.exec(visibleTitle)
  )?.groups?.episode?.toUpperCase();
  const author = extractAuthor(authorCell, base);
  return {
    ...(author ? { author } : {}),
    elite: Boolean(titleCell.querySelector(".elite_topic_lable")),
    ...(episode ? { episode } : {}),
    event: Boolean(titleCell.querySelector(".event_topic_lable")),
    href: url.href,
    id,
    lastReplyTime: safeText(timeCell),
    pinned: Boolean(titleCell.querySelector('span[title="置顶"]')),
    replyCount: readCount(safeText(replyCell)) ?? 0,
    title: rawTitle.replace(episodePrefix, ""),
  };
};

export { extractTopic };
