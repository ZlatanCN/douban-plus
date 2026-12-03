import { $$, safeText } from "@/shared/utils/dom";

import type {
  PeopleCommonSection,
  PeopleMediaCount,
  PeopleMediaForm,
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
  { defaultTitle: "电影", kind: "movie" },
  { defaultTitle: "读书", kind: "book" },
  { defaultTitle: "音乐", kind: "music" },
  { defaultTitle: "游戏", kind: "game" },
];

const parseTitleParts = (
  rawTitle: string
): { title: string; subtitle: string | null } => {
  const lines = rawTitle
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean);
  const title = lines[0] ?? "";
  const subtitle = lines.length > 1 ? lines.slice(1).join(" · ") : null;
  return { subtitle, title };
};

const parseMediaAnchor = (
  anchor: HTMLAnchorElement,
  kind: PeopleMediaKind | "common",
  baseHref: string
): PeopleMediaItem | null => {
  const href = toSafeHttpUrl(anchor.getAttribute("href"), baseHref);
  const img = anchor.querySelector("img");
  const rawTitle =
    anchor.getAttribute("title")?.trim() ||
    img?.getAttribute("alt")?.trim() ||
    safeText(anchor);
  const { subtitle, title } = parseTitleParts(rawTitle);
  if (!href || !title) {
    return null;
  }

  const cover = toSafeHttpUrl(img?.getAttribute("src"), baseHref);
  const isDefaultCover = isDoubanDefaultCover(cover);

  let mediaForm: PeopleMediaForm | null = null;
  if (kind === "movie") {
    mediaForm = detectMediaForm(title);
  } else if (kind === "common" && detectMediaForm(title) === "series") {
    mediaForm = "series";
  }

  return {
    cover,
    href,
    isDefaultCover,
    mediaForm,
    subtitle,
    title,
  };
};

const parseCommonItemsFromRoot = (
  root: ParentNode,
  baseHref: string
): PeopleMediaItem[] =>
  $$<HTMLAnchorElement>('a[href*="/subject/"]', root).flatMap((anchor) => {
    const parsed = parseMediaAnchor(anchor, "common", baseHref);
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
  $$<HTMLAnchorElement>(
    'a[href*="/subject/"], a[href*="/game/"]',
    container
  ).flatMap((anchor) => {
    const parsed = parseMediaAnchor(anchor, kind, baseHref);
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
      : substatusEl.parentElement?.querySelector("ul");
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
  const groups = $$(".substatus", sectionEl).flatMap((substatusEl) => {
    const group = extractSubstatusGroup(substatusEl, kind, counts, baseHref);
    return group ? [group] : [];
  });

  if (groups.length === 0) {
    const fallbackItems = extractListItems(sectionEl, kind, baseHref);
    if (fallbackItems.length > 0) {
      const [primaryCount] = counts;
      groups.push({
        count: primaryCount?.count ?? null,
        href: primaryCount?.href ?? null,
        items: fallbackItems,
        key: primaryCount?.key ?? "collect",
        label: primaryCount?.label ?? "全部",
      });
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
