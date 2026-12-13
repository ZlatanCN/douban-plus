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
import {
  buildPeopleProfileUrl,
  isDoubanDefaultCover,
  toSafeHttpUrl,
} from "../domain";
import { extractIdentity } from "./identity";
import { extractCommonSection, extractMediaShelves } from "./shelves";

const linkTitleOrText = (link: Element | null): string =>
  link?.getAttribute("title")?.trim() || safeText(link);

const extractReplyCount = (text: string): number | null => {
  const match = text.match(/\((?<n>\d+)回应\)/u);
  return match?.groups?.n ? Number(match.groups.n) : null;
};

const stripTrailingReplyCount = (text: string): string =>
  text.replace(/\s*\(\d+回应\)\s*$/u, "").trim();

const extractDoulistId = (href: string): string | null =>
  href.match(/\/doulist\/(?<id>\d+)/u)?.groups?.id ?? null;

const parseStarsFromElement = (root: Element): number | null => {
  const starEl = root.querySelector('[class*="allstar"]');
  const match = starEl?.className.match(/allstar(?<val>[1-5])0?\b/u);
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

const parseDoulistDesc = (cardEl: Element) => {
  const descEl = cardEl.querySelector(".desc");
  const countText = descEl?.firstChild?.textContent?.trim() ?? safeText(descEl);
  const countMatch = countText.match(
    /(?<count>\d+)\s*(?<unit>[部本张款个条项篇]?)/u
  );
  const preview = $$(".doulist-details p", cardEl).flatMap((lineEl) => {
    const line = safeText(lineEl);
    return !line || line === "..." || line === "…" ? [] : [line];
  });

  return {
    count: countMatch?.groups?.count ? Number(countMatch.groups.count) : null,
    countUnit: countMatch?.groups?.unit || null,
    preview,
    updatedAt: safeText(cardEl.querySelector(".update-time")) || null,
  };
};

const parseDoulistCardItem = (
  cardEl: Element,
  baseHref: string
): PeopleDoulistItem | null => {
  const link = cardEl.querySelector<HTMLAnchorElement>('a[href*="/doulist/"]');
  const href = toSafeHttpUrl(link?.getAttribute("href"), baseHref);
  if (!href || href.includes("/doulist/new")) {
    return null;
  }
  const title = linkTitleOrText(link);
  if (!title) {
    return null;
  }

  return {
    ...parseDoulistDesc(cardEl),
    href,
    id: extractDoulistId(href),
    title,
  };
};

const extractDoulistItems = (
  sectionEl: Element,
  baseHref: string
): PeopleDoulistItem[] => {
  const richCards = $$(".doulist-left-list-item", sectionEl);
  if (richCards.length > 0) {
    return richCards.flatMap((cardEl) => {
      const parsed = parseDoulistCardItem(cardEl, baseHref);
      return parsed ? [parsed] : [];
    });
  }

  return $$<HTMLAnchorElement>('li a[href*="/doulist/"]', sectionEl).flatMap(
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
          countUnit: null,
          href,
          id: extractDoulistId(href),
          preview: [],
          title,
          updatedAt: null,
        },
      ];
    }
  );
};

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
    '.nlst a[href*="/review/"], h3 a[href*="/review/"], li.pl2 a[href*="/review/"], a[href*="/review/"]'
  );
  const title = linkTitleOrText(titleLink);
  const reviewUrl = toSafeHttpUrl(titleLink?.getAttribute("href"), baseHref);
  const id = reviewUrl?.match(/\/review\/(?<id>\d+)/u)?.groups?.id ?? "";
  if (!(title && reviewUrl && id)) {
    return null;
  }

  return {
    ...extractReviewSubject(itemEl, baseHref),
    excerpt: stripTrailingReplyCount(
      safeText(itemEl.querySelector(".review-short"))
    ),
    id,
    replyCount: extractReplyCount(safeText(itemEl)),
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
  const title = linkTitleOrText(titleLink);
  if (!(title && href)) {
    return null;
  }

  const itemText = safeText(itemEl);
  const dateMatch = itemText.match(
    /(?<date>\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2}:\d{2})?)/u
  );
  const excerpt = stripTrailingReplyCount(
    safeText(
      itemEl.querySelector(".note-abstract") ??
        itemEl.querySelector(".note, .content")
    )
  );

  return {
    date: dateMatch?.groups?.date ?? null,
    excerpt,
    href,
    id: href.match(/\/note\/(?<id>\d+)/u)?.groups?.id ?? null,
    replyCount: extractReplyCount(itemText),
    title,
  };
};

const extractNotes = (doc: Document): PeopleNotesSection | null => {
  const sectionEl = doc.querySelector("#note");
  if (!sectionEl) {
    return null;
  }

  const items = $$(
    ".note-item, ul.tlst, ul.mbt > li.mbtr2, li.mbtr2",
    sectionEl
  ).flatMap((itemEl) => {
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

const extractStatusQuote = (statusEl: Element): string => {
  const blockquoteText = safeText(
    statusEl.querySelector("blockquote p, blockquote")
  );
  const statusContentText = safeText(
    statusEl.querySelector(".status-content .status-text")
  );
  if (
    blockquoteText &&
    statusContentText &&
    blockquoteText !== statusContentText
  ) {
    return blockquoteText.includes(statusContentText)
      ? blockquoteText
      : `${blockquoteText}\n${statusContentText}`;
  }
  return blockquoteText || statusContentText;
};

const extractStatusActionPrefix = (
  headline: string,
  textEl: Element | null,
  targetTitle: string | null
): string => {
  const authorLink = textEl?.querySelector<HTMLAnchorElement>(
    'a[href*="/people/"]'
  );
  const author = safeText(authorLink);
  let prefix = headline.trim();
  if (author && prefix.startsWith(author)) {
    prefix = prefix.slice(author.length).trim();
  }
  if (targetTitle && prefix.endsWith(targetTitle)) {
    prefix = prefix.slice(0, prefix.length - targetTitle.length).trim();
  }
  return prefix.replace(/[：:]\s*$/u, "").trim();
};

const extractStatusLikeInfo = (
  statusEl: Element
): { canLike: boolean; liked: boolean; likes: number } => {
  const likeEl = statusEl.querySelector<HTMLElement>(
    '.btn-like, .btn-unlike, [data-action-type="like"], [data-action-type="unlike"]'
  );
  const likeCountEl = statusEl.querySelector<HTMLElement>(".like-count");
  const likesText =
    likeCountEl?.dataset.count ||
    safeText(likeCountEl) ||
    likeEl?.dataset.count ||
    safeText(likeEl);
  const likeMatch = likesText.match(/(?<n>\d+)/u);
  const liked = Boolean(
    likeEl &&
    (likeEl.classList.contains("liked") ||
      likeEl.classList.contains("btn-unlike") ||
      likeEl.dataset.actionType === "unlike")
  );
  return {
    canLike: Boolean(likeEl),
    liked,
    likes: likeMatch?.groups?.n ? Number(likeMatch.groups.n) : 0,
  };
};

const extractStatusReplyCount = (statusEl: Element): number | null => {
  const replyEl = statusEl.querySelector<HTMLElement>(
    '.btn-action-reply, .btn-reply, [data-action-type="reply"]'
  );
  const replyText =
    replyEl?.dataset.count ||
    safeText(replyEl) ||
    safeText(statusEl.querySelector('.actions a[href*="#comments"]'));
  const replyMatch = replyText.match(/(?<n>\d+)/u);
  return replyMatch?.groups?.n ? Number(replyMatch.groups.n) : null;
};

const extractSingleStatus = (
  statusEl: HTMLElement,
  baseHref: string
): PeopleStatusItem | null => {
  const createdLink =
    statusEl.querySelector<HTMLAnchorElement>(".created_at a");
  const canonicalStatusLink = statusEl.querySelector<HTMLAnchorElement>(
    '.created_at a[href*="/status/"], .actions a[href*="/status/"], a[href*="/status/"]'
  );
  const href =
    toSafeHttpUrl(canonicalStatusLink?.getAttribute("href"), baseHref) ??
    toSafeHttpUrl(createdLink?.getAttribute("href"), baseHref);
  const sid =
    statusEl.dataset.sid ??
    href?.match(/\/status\/(?<sid>\d+)/u)?.groups?.sid ??
    "";
  if (!sid) {
    return null;
  }

  const textEl = statusEl.querySelector(".text, .status-saying");
  const headline = safeText(textEl).replaceAll(/\s+/gu, " ").trim();
  const targetLink = textEl?.querySelector<HTMLAnchorElement>(
    'a[href*="/subject/"], a[href*="/doulist/"], a[href*="/group/"], a[href*="/game/"]'
  );
  const targetTitle = targetLink ? safeText(targetLink) : null;
  const { canLike, liked, likes } = extractStatusLikeInfo(statusEl);

  return {
    actionPrefix: extractStatusActionPrefix(headline, textEl, targetTitle),
    canDelete:
      Boolean(
        statusEl.querySelector(
          '.btn-del, .btn-action-reply-delete, [data-action-type="delete"], [data-action-type="deleteStatus"]'
        )
      ) || $$("a", statusEl).some((link) => safeText(link) === "删除"),
    canLike,
    canReshare: Boolean(
      statusEl.querySelector('.btn-reshare, [data-action-type="reshare"]')
    ),
    headline,
    href,
    liked,
    likes,
    quote: extractStatusQuote(statusEl),
    replyCount: extractStatusReplyCount(statusEl),
    sid,
    stars: parseStarsFromElement(statusEl),
    targetHref: toSafeHttpUrl(targetLink?.getAttribute("href"), baseHref),
    targetTitle,
    time:
      safeText(createdLink) || safeText(statusEl.querySelector(".created_at")),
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

const extractBoardAvatar = (
  itemEl: HTMLElement,
  baseHref: string
): string | null => {
  const innerImg = itemEl.querySelector<HTMLImageElement>(
    ".pic img, .mbtl img, img"
  );
  const prevImg = itemEl.previousElementSibling?.classList.contains("mbtl")
    ? itemEl.previousElementSibling.querySelector<HTMLImageElement>("img")
    : null;
  const avatar = toSafeHttpUrl(
    innerImg?.getAttribute("src") ?? prevImg?.getAttribute("src"),
    baseHref
  );
  return isDoubanDefaultCover(avatar) ? null : avatar;
};

const extractBoardItem = (
  itemEl: HTMLElement,
  baseHref: string
): PeopleBoardItem | null => {
  const authorLink =
    itemEl.querySelector<HTMLAnchorElement>(".author a") ??
    $$<HTMLAnchorElement>('a[href*="/people/"]', itemEl).find(
      (anchor) => !anchor.closest(".post-action, .comment-report, .delete")
    ) ??
    itemEl.querySelector<HTMLAnchorElement>(".content:not(.post-action) a");
  const author = safeText(authorLink);
  if (!author) {
    return null;
  }

  const clone = itemEl.cloneNode(true) as HTMLElement;
  for (const el of $$(
    '.post-action, .comment-report, .gact, .delete, .mbtl, .pic, .pl, .time, time, [data-action-type="delete"], a[href*="del_comment"]',
    clone
  )) {
    el.remove();
  }
  for (const link of $$("a", clone)) {
    if (safeText(link) === "删除") {
      link.remove();
    }
  }

  const rawContent = safeText(
    clone.querySelector(".author") ?? clone.querySelector(".content") ?? clone
  );
  let text = rawContent;
  if (text.startsWith(author)) {
    text = text
      .slice(author.length)
      .replace(/^[：:]\s*/u, "")
      .trim();
  }

  const deleteAnchor =
    itemEl.querySelector<HTMLAnchorElement>(
      '.delete a, a[href*="del_comment"], [data-action-type="delete"]'
    ) ?? $$<HTMLAnchorElement>("a", itemEl).find((a) => safeText(a) === "删除");

  return {
    author,
    authorHref: toSafeHttpUrl(authorLink?.getAttribute("href"), baseHref),
    avatar: extractBoardAvatar(itemEl, baseHref),
    canDelete:
      Boolean(deleteAnchor) ||
      Boolean(itemEl.querySelector('.delete, [data-action-type="delete"]')),
    cid:
      itemEl.dataset.cid ??
      itemEl.id.match(/c-(?<cid>\d+)/u)?.groups?.cid ??
      null,
    deleteHref: toSafeHttpUrl(deleteAnchor?.getAttribute("href"), baseHref),
    text,
    time: safeText(itemEl.querySelector(".pl, .time, time")),
  };
};

const extractBoard = (
  doc: Document,
  profileHref?: string | null
): PeopleBoardSection | null => {
  const sectionEl = doc.querySelector("#board");
  if (!sectionEl) {
    return null;
  }

  const boardForm = sectionEl.querySelector<HTMLFormElement>(
    'form[name="bpform"], form'
  );
  const canPost = Boolean(
    sectionEl.querySelector(
      'form[name="bpform"], form textarea[name="bp_text"]'
    )
  );
  const rawAction = boardForm?.getAttribute("action")?.trim();
  const isDoubanHost = doc.location?.hostname.endsWith(".douban.com") ?? false;
  const fallbackAction = isDoubanHost
    ? doc.location?.href
    : profileHref || doc.baseURI;
  const postAction = canPost
    ? toSafeHttpUrl(rawAction || fallbackAction, doc.baseURI)
    : null;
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
    postAction,
  };
};

const extractVerifyAvatarUrl = (
  dl: Element,
  baseHref: string
): string | null => {
  const style = dl.querySelector(".verify-avatar")?.getAttribute("style") ?? "";
  const urls = Array.from(style.matchAll(/url\((?<raw>[^)]+)\)/gu), (match) =>
    toSafeHttpUrl(
      match.groups?.raw?.trim().replaceAll(/^['"]|['"]$/gu, ""),
      baseHref
    )
  ).filter((url): url is string => Boolean(url));
  return urls.find((url) => !/verify/iu.test(url)) ?? urls[0] ?? null;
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
  const avatar =
    toSafeHttpUrl(
      dl.querySelector<HTMLImageElement>("dt img")?.getAttribute("src"),
      baseHref
    ) ?? extractVerifyAvatarUrl(dl, baseHref);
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
    if (
      !href ||
      /\/photos\/album\/(?:upload|add)\b/u.test(href) ||
      seenHrefs.has(href)
    ) {
      continue;
    }

    const title =
      anchor.getAttribute("title")?.trim() ||
      safeText(anchor) ||
      safeText(anchor.closest("dl")?.querySelector("dd a"));
    if (!title) {
      continue;
    }

    const dl = anchor.closest("dl");
    const meta = safeText(dl?.querySelector("dd span")) || null;
    seenHrefs.add(href);
    items.push({
      href,
      img: toSafeHttpUrl(
        anchor.querySelector<HTMLImageElement>("img")?.getAttribute("src"),
        baseHref
      ),
      meta,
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

  const fallbackUrl = buildPeopleProfileUrl(identity);

  return {
    archives: extractArchives(doc),
    board: extractBoard(doc, fallbackUrl),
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

export { extractArchives, extractBoard, extractPeopleProfile };
