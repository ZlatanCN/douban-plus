import { $$, safeText } from "@/shared/utils/dom";

import type {
  PeopleCommonSection,
  PeopleMediaCount,
  PeopleMediaItem,
  PeopleMediaKind,
  PeopleMediaShelf,
  PeopleMediaStateGroup,
  PeopleMediaStateKey,
} from "../domain";
import {
  detectMediaForm,
  isDoubanDefaultCover,
  toSafeHttpUrl,
} from "../domain";

const MEDIA_SHELF_ORDER: readonly {
  kind: PeopleMediaKind;
  defaultTitle: string;
}[] = [
  { defaultTitle: "影视", kind: "movie" },
  { defaultTitle: "书籍", kind: "book" },
  { defaultTitle: "音乐", kind: "music" },
  { defaultTitle: "游戏", kind: "game" },
];

const isForeignMovieTitle = (name: string): boolean =>
  !/\s[/／]|[/／]\s/u.test(name) &&
  (/[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(name) ||
    (/\p{L}/u.test(name) && !/\p{Script=Han}/u.test(name)));

const parseTitleParts = (
  rawTitle: string,
  kind: PeopleMediaKind | null
): { title: string; subtitle: string | null } => {
  const lines = rawTitle
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean);
  const [title = "", ...secondaryLines] = lines;
  if (kind === "movie") {
    // The native tooltip can put a slash-separated alias list on this line.
    const [original] = secondaryLines;
    const subtitle =
      secondaryLines.length === 1 &&
      original &&
      original.toLowerCase() !== title.toLowerCase() &&
      isForeignMovieTitle(original)
        ? original
        : null;
    return { subtitle, title };
  }
  if (kind === "music" && lines.length === 1) {
    // Douban labels music covers as “artist - release”.
    const parts = title.match(/^(?<artist>.+?)\s+-\s+(?<release>.+)$/u)?.groups;
    if (parts?.artist && parts.release) {
      return { subtitle: parts.artist.trim(), title: parts.release };
    }
  }
  if (kind === "game" && lines.length === 1) {
    // Douban puts both names in one label, separated by a space.
    const parts = title.match(
      /^(?<localized>.*?\p{Script=Han}.*?)\s+(?<original>\d*(?!\p{Script=Han})\p{L}.*)$/u
    )?.groups;
    if (parts?.localized && parts.original) {
      return { subtitle: parts.original, title: parts.localized };
    }
  }
  const subtitle = lines.length > 1 ? lines.slice(1).join(" · ") : null;
  return { subtitle, title };
};

const getMediaKind = (href: string): PeopleMediaKind | null => {
  const { hostname, pathname } = new URL(href);
  if (/^\/game\/\d+\/?$/u.test(pathname)) {
    return hostname === "www.douban.com" || hostname === "douban.com"
      ? "game"
      : null;
  }
  if (/^\/subject\/\d+\/?$/u.test(pathname)) {
    switch (hostname) {
      case "movie.douban.com": {
        return "movie";
      }
      case "book.douban.com": {
        return "book";
      }
      case "music.douban.com": {
        return "music";
      }
      default: {
        return null;
      }
    }
  }
  return null;
};

const MEDIA_ITEM_LINKS = 'a[href*="/subject/"], a[href*="/game/"]';

const parseMediaAnchor = (
  anchor: HTMLAnchorElement,
  baseHref: string,
  shelfKind?: PeopleMediaKind
): PeopleMediaItem | null => {
  const href = toSafeHttpUrl(anchor.getAttribute("href"), baseHref);
  const img = anchor.querySelector("img");
  const rawTitle =
    anchor.getAttribute("title")?.trim() ||
    img?.getAttribute("alt")?.trim() ||
    safeText(anchor);
  if (!href) {
    return null;
  }
  const kind = shelfKind ?? getMediaKind(href);
  const { subtitle, title } = parseTitleParts(rawTitle, kind);
  if (!title) {
    return null;
  }

  const cover = toSafeHttpUrl(img?.getAttribute("src"), baseHref);

  return {
    cover,
    href,
    isDefaultCover: isDoubanDefaultCover(cover),
    kind,
    mediaForm: kind === "movie" ? detectMediaForm(title) : null,
    subtitle,
    title,
  };
};

const parseCommonItemsFromRoot = (
  root: ParentNode,
  baseHref: string
): PeopleMediaItem[] =>
  $$<HTMLAnchorElement>(MEDIA_ITEM_LINKS, root).flatMap((anchor) => {
    const parsed = parseMediaAnchor(anchor, baseHref);
    return parsed ? [parsed] : [];
  });

const parseCommonItemsHtml = (
  html: string,
  baseHref = "https://www.douban.com/"
): PeopleMediaItem[] => {
  if (!html.trim()) {
    return [];
  }
  const parsedDoc = new DOMParser().parseFromString(html, "text/html");
  return parseCommonItemsFromRoot(parsedDoc, baseHref);
};

const extractCommonSection = (
  doc: Document,
  fallbackUid = ""
): PeopleCommonSection | null => {
  const sectionEl = doc.querySelector("#common");
  if (!sectionEl) {
    return null;
  }

  const items = parseCommonItemsFromRoot(sectionEl, doc.baseURI);
  if (items.length === 0) {
    return null;
  }

  const commonContainer = sectionEl.querySelector('[id^="common_"]');
  const segments = (commonContainer?.getAttribute("id") ?? "").split("_");
  const uid = segments[1] || fallbackUid;
  const catId = segments[2] ?? "";

  const headingText = safeText(sectionEl.querySelector("h2"));
  const totalMatch = headingText.match(/\(\s*(?<count>\d+)\s*\)/u);
  const totalCount = totalMatch?.groups?.count
    ? Number(totalMatch.groups.count)
    : items.length;

  return { catId, items, totalCount, uid };
};

const classifyStateKey = (href: string, label: string): PeopleMediaStateKey => {
  if (/(?:status=|action=|\/)do\b/u.test(href) || label.startsWith("在")) {
    return "do";
  }
  if (/(?:status=|action=|\/)wish\b/u.test(href) || label.startsWith("想")) {
    return "wish";
  }
  if (/(?:status=|action=|\/)collect\b/u.test(href) || label.endsWith("过")) {
    return "collect";
  }
  return "other";
};

const extractShelfCounts = (
  sectionEl: Element,
  baseHref: string
): {
  counts: PeopleMediaCount[];
  doulistCount: number | null;
  doulistHref: string | null;
} => {
  const counts: PeopleMediaCount[] = [];
  let doulistCount: number | null = null;
  let doulistHref: string | null = null;

  for (const link of $$<HTMLAnchorElement>("h2 .pl a", sectionEl)) {
    const text = safeText(link);
    const numMatch = text.match(/(?<num>\d+)/u);
    if (!numMatch?.groups?.num) {
      continue;
    }
    const count = Number(numMatch.groups.num);
    if (!Number.isFinite(count)) {
      continue;
    }
    const href = toSafeHttpUrl(link.getAttribute("href"), baseHref);
    if (!href) {
      continue;
    }

    if (
      link.getAttribute("href")?.includes("subject_doulists") ||
      /[片书乐]单/u.test(text)
    ) {
      doulistCount = count;
      doulistHref = href;
      continue;
    }

    const label = text.replaceAll(/\d+|[部本张款个]/gu, "").trim() || text;
    counts.push({
      count,
      href,
      key: classifyStateKey(href, label),
      label,
    });
  }

  return { counts, doulistCount, doulistHref };
};

const extractListItems = (
  container: Element,
  kind: PeopleMediaKind,
  baseHref: string
): PeopleMediaItem[] =>
  $$<HTMLAnchorElement>(MEDIA_ITEM_LINKS, container).flatMap((anchor) => {
    const parsed = parseMediaAnchor(anchor, baseHref, kind);
    return parsed ? [parsed] : [];
  });

const extractSubstatusGroup = (
  substatusEl: Element,
  kind: PeopleMediaKind,
  counts: PeopleMediaCount[],
  baseHref: string
): PeopleMediaStateGroup | null => {
  const label = safeText(substatusEl);
  const listEl =
    substatusEl.nextElementSibling?.localName === "ul"
      ? substatusEl.nextElementSibling
      : null;
  if (!listEl) {
    return null;
  }

  const items = extractListItems(listEl, kind, baseHref);
  if (items.length === 0) {
    return null;
  }

  const matchedCount = counts.find((entry) => entry.label === label);
  return {
    count: matchedCount?.count ?? null,
    href: matchedCount?.href ?? null,
    items,
    key: matchedCount?.key ?? classifyStateKey("", label),
    label,
  };
};

const extractShelfStates = (
  sectionEl: Element,
  kind: PeopleMediaKind,
  counts: PeopleMediaCount[],
  baseHref: string
): PeopleMediaStateGroup[] => {
  const stateHeadings = $$(".substatus, .sub-title", sectionEl);
  const groups = stateHeadings.flatMap((substatusEl) => {
    const group = extractSubstatusGroup(substatusEl, kind, counts, baseHref);
    return group ? [group] : [];
  });

  const hasReadingOrPlayingStates = kind === "book" || kind === "game";
  if (groups.length === 0 && stateHeadings.length === 0) {
    const fallbackItems = extractListItems(sectionEl, kind, baseHref);
    if (fallbackItems.length > 0) {
      const primaryCount =
        hasReadingOrPlayingStates && counts.length > 1 ? undefined : counts[0];
      groups.push({
        count: primaryCount?.count ?? null,
        href: primaryCount?.href ?? null,
        items: fallbackItems,
        key: primaryCount?.key ?? "other",
        label: primaryCount?.label ?? "主页展示",
      });
    }
  }

  if (hasReadingOrPlayingStates && groups.length > 0) {
    for (const entry of counts) {
      if (entry.count > 0 && !groups.some(({ key }) => key === entry.key)) {
        groups.push({ ...entry, items: [] });
      }
    }
  }
  return groups;
};

const extractMediaShelves = (doc: Document): PeopleMediaShelf[] => {
  const shelves: PeopleMediaShelf[] = [];

  for (const { defaultTitle, kind } of MEDIA_SHELF_ORDER) {
    const sectionEl = doc.querySelector(`#${kind}`);
    if (!sectionEl) {
      continue;
    }

    const column = sectionEl.closest(".aside") ? "aside" : "article";
    const { counts, doulistCount, doulistHref } = extractShelfCounts(
      sectionEl,
      doc.baseURI
    );
    const states = extractShelfStates(sectionEl, kind, counts, doc.baseURI);
    const allItems = states.flatMap((group) => group.items);
    const hasCovers =
      column === "article" && allItems.some((item) => item.cover !== null);

    if (allItems.length === 0 && !counts.some((entry) => entry.count > 0)) {
      continue;
    }

    shelves.push({
      column,
      counts,
      doulistCount,
      doulistHref,
      hasCovers,
      kind,
      states,
      title: defaultTitle,
    });
  }

  return shelves;
};

export { extractCommonSection, extractMediaShelves, parseCommonItemsHtml };
