import { $$, safeText } from "@/shared/utils/dom";

import type {
  PeopleArchiveEntry,
  PeopleArchiveGroup,
  PeopleArchiveKind,
  PeopleBoardItem,
  PeopleBoardSection,
  PeopleDoulistItem,
  PeopleDoulistsSection,
  PeopleFriendItem,
  PeopleFriendsSection,
  PeopleNoteItem,
  PeopleNotesSection,
  PeopleProfile,
  PeopleReviewItem,
  PeopleReviewsSection,
  PeopleStatusItem,
  PeopleStatusesSection,
} from "../domain";
import { isDoubanDefaultCover, toSafeHttpUrl } from "../domain";
import { extractIdentity } from "./identity";
import { extractCommonSection, extractMediaShelves } from "./shelves";

const parseStarsFromElement = (root: Element): number | null => {
  const starEl = root.querySelector('[class*="allstar"]');
  const match = starEl?.className.match(/allstar(?<val>[1-5])0\b/u);
  return match?.groups?.val ? Number(match.groups.val) : null;
};

const extractDoulistCounts = (sectionEl: Element, baseHref: string) => {
  let createdCount: number | null = null;
  let createdHref: string | null = null;
  let followedCount: number | null = null;
  let followedHref: string | null = null;

  for (const link of $$<HTMLAnchorElement>("h2 .pl a", sectionEl)) {
    const text = safeText(link);
    const num = Number(text.match(/(?<n>\d+)/u)?.groups?.n ?? Number.NaN);
    if (!Number.isFinite(num)) {
      continue;
    }
    const href = toSafeHttpUrl(link.getAttribute("href"), baseHref);
    if (!href) {
      continue;
    }
    if (href.includes("/collect") || text.includes("关注")) {
      followedCount = num;
      followedHref = href;
    } else {
      createdCount = num;
      createdHref = href;
    }
  }

  return { createdCount, createdHref, followedCount, followedHref };
};

const extractDoulistItems = (
  sectionEl: Element,
  baseHref: string
): PeopleDoulistItem[] =>
  $$<HTMLAnchorElement>('li a[href*="/doulist/"]', sectionEl).flatMap(
    (link) => {
      const href = toSafeHttpUrl(link.getAttribute("href"), baseHref);
      if (!href || href.includes("/doulist/new")) {
        return [];
      }
      const rawTitle = safeText(link);
      const parentText = safeText(link.closest("li"));
      const countMatch =
        rawTitle.match(/\(\s*(?<count>\d+)\s*\)\s*$/u) ??
        parentText.match(/\(\s*(?<count>\d+)\s*\)\s*$/u);
      const title = rawTitle.replace(/\s*\(\s*\d+\s*\)\s*$/u, "").trim();
      if (!title) {
        return [];
      }
      return [
        {
          count: countMatch?.groups?.count
            ? Number(countMatch.groups.count)
            : null,
          href,
          id: href.match(/\/doulist\/(?<id>\d+)/u)?.groups?.id ?? null,
          title,
        },
      ];
    }
  );

const extractDoulists = (doc: Document): PeopleDoulistsSection | null => {
  const sectionEl = doc.querySelector("#doulist");
  if (!sectionEl) {
    return null;
  }

  const counts = extractDoulistCounts(sectionEl, doc.baseURI);
  const items = extractDoulistItems(sectionEl, doc.baseURI);

  if (
    items.length === 0 &&
    (counts.createdCount ?? 0) === 0 &&
    (counts.followedCount ?? 0) === 0
  ) {
    return null;
  }

  return {
    ...counts,
    createHref: toSafeHttpUrl(
      sectionEl
        .querySelector<HTMLAnchorElement>('a[href*="/doulist/new"]')
        ?.getAttribute("href"),
      doc.baseURI
    ),
    items,
  };
};

const extractReviewSubject = (itemEl: Element, baseHref: string) => {
  const posterLink = itemEl.querySelector<HTMLAnchorElement>(
    '.ilst a[href*="/subject/"]'
  );
  const subjectLink =
    posterLink ??
    itemEl.querySelector<HTMLAnchorElement>('a[href*="/subject/"]');
  const posterImg = itemEl.querySelector<HTMLImageElement>(".ilst img, img");
  const poster = toSafeHttpUrl(posterImg?.getAttribute("src"), baseHref);

  return {
    isDefaultCover: isDoubanDefaultCover(poster),
    poster,
    subjectHref: toSafeHttpUrl(subjectLink?.getAttribute("href"), baseHref),
    subjectTitle:
      posterLink?.getAttribute("title")?.trim() ||
      posterImg?.getAttribute("alt")?.trim() ||
      safeText(subjectLink) ||
      "",
  };
};

const extractSingleReview = (
  itemEl: Element,
  baseHref: string
): PeopleReviewItem | null => {
  const titleLink = itemEl.querySelector<HTMLAnchorElement>(
    '.nlst a[href*="/review/"], h3 a[href*="/review/"], a[href*="/review/"]'
  );
  const title = safeText(titleLink);
  const reviewUrl = toSafeHttpUrl(titleLink?.getAttribute("href"), baseHref);
  const id = reviewUrl?.match(/\/review\/(?<id>\d+)/u)?.groups?.id ?? "";
  if (!(title && reviewUrl && id)) {
    return null;
  }

  const fullText = safeText(itemEl.querySelector(".review-short"));
  const replyMatch = safeText(itemEl).match(/\((?<n>\d+)回应\)/u);

  return {
    ...extractReviewSubject(itemEl, baseHref),
    excerpt: fullText.replace(/\s*\(\d+回应\)\s*$/u, "").trim(),
    id,
    replyCount: replyMatch?.groups?.n ? Number(replyMatch.groups.n) : null,
    reviewUrl,
    stars: parseStarsFromElement(itemEl),
    title,
  };
};

const extractReviews = (doc: Document): PeopleReviewsSection | null => {
  const sectionEl = doc.querySelector("#review");
  if (!sectionEl) {
    return null;
  }

  const allLink = sectionEl.querySelector<HTMLAnchorElement>(
    'h2 .pl a[href*="/reviews"]'
  );
  const totalCountMatch = safeText(allLink).match(/(?<n>\d+)/u);
  const items = $$("ul.tlst, .review-item", sectionEl).flatMap((itemEl) => {
    const parsed = extractSingleReview(itemEl, doc.baseURI);
    return parsed ? [parsed] : [];
  });

  if (items.length === 0) {
    return null;
  }

  return {
    allHref: toSafeHttpUrl(allLink?.getAttribute("href"), doc.baseURI),
    items,
    totalCount: totalCountMatch?.groups?.n
      ? Number(totalCountMatch.groups.n)
      : null,
  };
};

const extractSingleNote = (
  itemEl: Element,
  baseHref: string
): PeopleNoteItem | null => {
  let titleLink: HTMLAnchorElement | null = null;
  let href: string | null = null;
  for (const link of $$<HTMLAnchorElement>('a[href*="/note/"]', itemEl)) {
    const resolved = toSafeHttpUrl(link.getAttribute("href"), baseHref);
    if (
      resolved &&
      !resolved.includes("/note/create") &&
      !new URL(resolved).hash
    ) {
      titleLink = link;
      href = resolved;
      break;
    }
  }
  const title = safeText(titleLink);
  if (!(title && href)) {
    return null;
  }

  const itemText = safeText(itemEl);
  const dateMatch = itemText.match(
    /(?<date>\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2}:\d{2})?)/u
  );
  const replyMatch = itemText.match(/\((?<n>\d+)回应\)/u);
  const excerpt = safeText(itemEl.querySelector(".note, .content"))
    .replace(/\s*\(\d+回应\)\s*$/u, "")
    .trim();

  return {
    date: dateMatch?.groups?.date ?? null,
    excerpt,
    href,
    id: href.match(/\/note\/(?<id>\d+)/u)?.groups?.id ?? null,
    replyCount: replyMatch?.groups?.n ? Number(replyMatch.groups.n) : null,
    title,
  };
};

const extractNotes = (doc: Document): PeopleNotesSection | null => {
  const sectionEl = doc.querySelector("#note");
  if (!sectionEl) {
    return null;
  }

  const items = $$(".note-item, ul.tlst", sectionEl).flatMap((itemEl) => {
    const parsed = extractSingleNote(itemEl, doc.baseURI);
    return parsed ? [parsed] : [];
  });

  if (items.length === 0) {
    return null;
  }

  return {
    allHref: toSafeHttpUrl(
      sectionEl
        .querySelector<HTMLAnchorElement>('h2 .pl a[href*="notes"]')
        ?.getAttribute("href"),
      doc.baseURI
    ),
    createHref: toSafeHttpUrl(
      sectionEl
        .querySelector<HTMLAnchorElement>('a[href*="/note/create"]')
        ?.getAttribute("href"),
      doc.baseURI
    ),
    items,
  };
};

const extractSingleStatus = (
  statusEl: HTMLElement,
  baseHref: string
): PeopleStatusItem | null => {
  const statusLink = statusEl.querySelector<HTMLAnchorElement>(
    '.created_at a[href*="/status/"], a[href*="/status/"]'
  );
  const href = toSafeHttpUrl(statusLink?.getAttribute("href"), baseHref);
  const sid =
    statusEl.dataset.sid ??
    href?.match(/\/status\/(?<sid>\d+)/u)?.groups?.sid ??
    "";
  if (!sid) {
    return null;
  }

  const textEl = statusEl.querySelector(".text, .status-saying");
  const targetLink = textEl?.querySelector<HTMLAnchorElement>(
    'a[href*="/subject/"], a[href*="/doulist/"], a[href*="/group/"], a[href*="/game/"]'
  );
  const likeEl = statusEl.querySelector(".btn-like");
  const likeMatch = safeText(likeEl).match(/(?<n>\d+)/u);

  return {
    canDelete:
      Boolean(statusEl.querySelector(".btn-del")) ||
      $$("a", statusEl).some((link) => safeText(link) === "删除"),
    headline: safeText(textEl),
    href,
    liked: Boolean(likeEl?.classList.contains("liked")),
    likes: likeMatch?.groups?.n ? Number(likeMatch.groups.n) : 0,
    quote: safeText(statusEl.querySelector("blockquote")),
    sid,
    stars: parseStarsFromElement(statusEl),
    targetHref: toSafeHttpUrl(targetLink?.getAttribute("href"), baseHref),
    targetTitle: targetLink ? safeText(targetLink) : null,
    time:
      safeText(statusLink) || safeText(statusEl.querySelector(".created_at")),
  };
};

const extractStatuses = (doc: Document): PeopleStatusesSection | null => {
  const sectionEl = doc.querySelector("#statuses");
  if (!sectionEl) {
    return null;
  }

  const items = $$<HTMLElement>(".status-item", sectionEl).flatMap(
    (statusEl) => {
      const parsed = extractSingleStatus(statusEl, doc.baseURI);
      return parsed ? [parsed] : [];
    }
  );

  if (items.length === 0) {
    return null;
  }

  return {
    allHref: toSafeHttpUrl(
      sectionEl
        .querySelector<HTMLAnchorElement>('h2 .pl a[href*="statuses"]')
        ?.getAttribute("href"),
      doc.baseURI
    ),
    items,
  };
};

const extractBoardItem = (
  itemEl: HTMLElement,
  baseHref: string
): PeopleBoardItem | null => {
  const authorLink = itemEl.querySelector<HTMLAnchorElement>(
    ".author a, .content a"
  );
  const author = safeText(authorLink);
  if (!author) {
    return null;
  }

  const rawContent = safeText(
    itemEl.querySelector(".author") ?? itemEl.querySelector(".content")
  );
  let text = rawContent;
  if (text.startsWith(author)) {
    text = text
      .slice(author.length)
      .replace(/^[：:]\s*/u, "")
      .trim();
  }

  return {
    author,
    authorHref: toSafeHttpUrl(authorLink?.getAttribute("href"), baseHref),
    avatar: toSafeHttpUrl(
      itemEl.querySelector<HTMLImageElement>(".pic img")?.getAttribute("src"),
      baseHref
    ),
    canDelete: $$("a", itemEl).some((link) => safeText(link) === "删除"),
    cid:
      itemEl.dataset.cid ??
      itemEl.id.match(/c-(?<cid>\d+)/u)?.groups?.cid ??
      null,
    text,
    time: safeText(itemEl.querySelector(".pl")),
  };
};

const extractBoard = (doc: Document): PeopleBoardSection | null => {
  const sectionEl = doc.querySelector("#board");
  if (!sectionEl) {
    return null;
  }

  const canPost = Boolean(
    sectionEl.querySelector(
      'form[name="bpform"], form textarea[name="bp_text"]'
    )
  );
  const items = $$<HTMLElement>(
    "#comments .comment-item, ul li.comment-item",
    sectionEl
  ).flatMap((itemEl) => {
    const parsed = extractBoardItem(itemEl, doc.baseURI);
    return parsed ? [parsed] : [];
  });

  if (!canPost && items.length === 0) {
    return null;
  }

  return {
    allHref: toSafeHttpUrl(
      sectionEl
        .querySelector<HTMLAnchorElement>("h2 .pl a")
        ?.getAttribute("href"),
      doc.baseURI
    ),
    canPost,
    items,
  };
};

const extractFriendItem = (
  dl: Element,
  baseHref: string
): PeopleFriendItem | null => {
  const nameLink = dl.querySelector<HTMLAnchorElement>("dd a");
  const name = safeText(nameLink);
  const href = toSafeHttpUrl(nameLink?.getAttribute("href"), baseHref);
  if (!(name && href)) {
    return null;
  }
  const avatar = toSafeHttpUrl(
    dl.querySelector<HTMLImageElement>("dt img")?.getAttribute("src"),
    baseHref
  );
  return {
    avatar: isDoubanDefaultCover(avatar) ? null : avatar,
    href,
    name,
  };
};

const extractFriends = (doc: Document): PeopleFriendsSection | null => {
  const sectionEl = doc.querySelector("#friend");
  if (!sectionEl) {
    return null;
  }

  const followingLink = sectionEl.querySelector<HTMLAnchorElement>(
    'h2 .pl a[href*="contacts"]'
  );
  const followingMatch = safeText(followingLink).match(/(?<n>\d+)/u);
  const followingCount = followingMatch?.groups?.n
    ? Number(followingMatch.groups.n)
    : null;

  const siteLink = sectionEl.querySelector<HTMLAnchorElement>(
    'h2 .pl a[href*="contact_site"]'
  );
  const siteMatch = safeText(siteLink).match(/(?<n>\d+)/u);
  const items = $$("dl.obu", sectionEl).flatMap((dl) => {
    const parsed = extractFriendItem(dl, doc.baseURI);
    return parsed ? [parsed] : [];
  });

  if (items.length === 0 && (followingCount ?? 0) === 0) {
    return null;
  }

  return {
    followingCount,
    followingHref: toSafeHttpUrl(
      followingLink?.getAttribute("href"),
      doc.baseURI
    ),
    items,
    siteCount: siteMatch?.groups?.n ? Number(siteMatch.groups.n) : null,
    siteHref: toSafeHttpUrl(siteLink?.getAttribute("href"), doc.baseURI),
  };
};

const ARCHIVE_SPECS: readonly {
  kind: PeopleArchiveKind;
  title: string;
  itemSelector: string;
}[] = [
  { itemSelector: 'a[href*="/group/"]', kind: "group", title: "小组" },
  { itemSelector: 'a[href*="/podcast/"]', kind: "podcasts", title: "播客" },
  { itemSelector: 'a[href*="/app/"]', kind: "apps", title: "移动应用" },
  {
    itemSelector: 'a[href*="/photos/album/"]',
    kind: "photo",
    title: "相册",
  },
  { itemSelector: 'a[href*="/event/"]', kind: "event", title: "同城活动" },
  {
    itemSelector: 'a[href*="site.douban.com/"]',
    kind: "minisite",
    title: "小站",
  },
];

const extractArchiveEntries = (
  sectionEl: Element,
  itemSelector: string,
  baseHref: string
): PeopleArchiveEntry[] => {
  const seenHrefs = new Set<string>();
  const items: PeopleArchiveEntry[] = [];

  for (const anchor of $$<HTMLAnchorElement>(itemSelector, sectionEl)) {
    const href = toSafeHttpUrl(anchor.getAttribute("href"), baseHref);
    if (!href || href.includes("/photos/album/upload") || seenHrefs.has(href)) {
      continue;
    }

    const title =
      anchor.getAttribute("title")?.trim() ||
      safeText(anchor) ||
      safeText(anchor.closest("dl")?.querySelector("dd a"));
    if (!title) {
      continue;
    }

    seenHrefs.add(href);
    items.push({
      href,
      img: toSafeHttpUrl(
        anchor.querySelector<HTMLImageElement>("img")?.getAttribute("src"),
        baseHref
      ),
      meta: null,
      title,
    });
  }

  return items;
};

const extractArchives = (doc: Document): PeopleArchiveGroup[] =>
  ARCHIVE_SPECS.flatMap((spec) => {
    const sectionEl = doc.querySelector(`#${spec.kind}`);
    if (!sectionEl) {
      return [];
    }
    const items = extractArchiveEntries(
      sectionEl,
      spec.itemSelector,
      doc.baseURI
    );
    if (items.length === 0) {
      return [];
    }
    const allLink = sectionEl.querySelector<HTMLAnchorElement>("h2 .pl a");
    return [
      {
        allHref: toSafeHttpUrl(allLink?.getAttribute("href"), doc.baseURI),
        countText: allLink ? safeText(allLink) : null,
        items,
        kind: spec.kind,
        title: spec.title,
      },
    ];
  });

const extractPeopleProfile = (doc: Document): PeopleProfile | null => {
  const headerEl = doc.querySelector("#db-usr-profile");
  const profileEl = doc.querySelector("#profile");
  if (!headerEl || !profileEl) {
    return null;
  }

  const identity = extractIdentity(doc, headerEl, profileEl);
  if (!identity) {
    return null;
  }

  return {
    archives: extractArchives(doc),
    board: extractBoard(doc),
    common: extractCommonSection(doc, identity.id),
    doulists: extractDoulists(doc),
    friends: extractFriends(doc),
    identity,
    notes: extractNotes(doc),
    reviews: extractReviews(doc),
    shelves: extractMediaShelves(doc),
    statuses: extractStatuses(doc),
  };
};

export { extractPeopleProfile };
