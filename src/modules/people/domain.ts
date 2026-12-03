type PeoplePerspective = "self" | "stranger";

type PeopleBioPart =
  | { type: "text"; text: string }
  | { type: "link"; text: string; href: string };

type PeopleCreateEntry = {
  label: string;
  href: string;
};

type PeopleFollowGroup = {
  id: string;
  name: string;
  checked: boolean;
};

type PeopleIdentity = {
  perspective: PeoplePerspective;
  id: string;
  slug: string | null;
  name: string;
  avatar: string | null;
  signature: string | null;
  signatureEditAction: string | null;
  joinDate: string | null;
  location: string | null;
  locationHref: string | null;
  ipLocation: string | null;
  bioText: string;
  bioParagraphs: PeopleBioPart[][];
  bioEditAction: string | null;
  ck: string | null;
  isFollowing: boolean;
  isBlocked: boolean;
  followGroups: PeopleFollowGroup[];
  unbanHref: string | null;
  reportHref: string;
  followersCount: number | null;
  followersHref: string | null;
  followingCount: number | null;
  followingHref: string | null;
  doumailHref: string | null;
  settingsHref: string | null;
  createEntries: PeopleCreateEntry[];
};

type PeopleMediaKind = "movie" | "book" | "music" | "game";
type PeopleMediaForm = "movie" | "series";
type PeopleMediaStateKey = "do" | "wish" | "collect" | "other";

type PeopleMediaItem = {
  title: string;
  subtitle: string | null;
  href: string;
  cover: string | null;
  isDefaultCover: boolean;
  kind: PeopleMediaKind | null;
  mediaForm: PeopleMediaForm | null;
};

type PeopleMediaCount = {
  key: PeopleMediaStateKey;
  label: string;
  count: number;
  href: string;
};

type PeopleMediaStateGroup = {
  key: PeopleMediaStateKey;
  label: string;
  count: number | null;
  href: string | null;
  items: PeopleMediaItem[];
};

type PeopleMediaShelf = {
  kind: PeopleMediaKind;
  title: string;
  column: "article" | "aside";
  hasCovers: boolean;
  doulistCount: number | null;
  doulistHref: string | null;
  counts: PeopleMediaCount[];
  states: PeopleMediaStateGroup[];
};

type PeopleCommonSection = {
  uid: string;
  catId: string;
  totalCount: number;
  items: PeopleMediaItem[];
};

type PeopleDoulistItem = {
  id: string | null;
  title: string;
  href: string;
  count: number | null;
  countUnit: string | null;
  updatedAt: string | null;
  preview: string[];
};

type PeopleDoulistsSection = {
  createdCount: number | null;
  createdHref: string | null;
  followedCount: number | null;
  followedHref: string | null;
  createHref: string | null;
  items: PeopleDoulistItem[];
};

type PeopleReviewItem = {
  id: string;
  title: string;
  reviewUrl: string;
  subjectTitle: string;
  subjectHref: string | null;
  poster: string | null;
  isDefaultCover: boolean;
  stars: number | null;
  excerpt: string;
  replyCount: number | null;
};

type PeopleReviewsSection = {
  totalCount: number | null;
  allHref: string | null;
  items: PeopleReviewItem[];
};

type PeopleNoteItem = {
  id: string | null;
  title: string;
  href: string;
  date: string | null;
  excerpt: string;
  replyCount: number | null;
};

type PeopleNotesSection = {
  allHref: string | null;
  createHref: string | null;
  items: PeopleNoteItem[];
};

type PeopleStatusItem = {
  sid: string;
  href: string | null;
  actionPrefix: string;
  headline: string;
  targetTitle: string | null;
  targetHref: string | null;
  stars: number | null;
  quote: string;
  time: string;
  likes: number;
  liked: boolean;
  replyCount: number | null;
  canLike: boolean;
  canReshare: boolean;
  canDelete: boolean;
};

type PeopleStatusReplyItem = {
  id: string;
  author: string;
  authorHref: string | null;
  avatar: string | null;
  text: string;
  time: string;
};

type PeopleStatusesSection = {
  allHref: string | null;
  items: PeopleStatusItem[];
};

type PeopleBoardItem = {
  cid: string | null;
  author: string;
  authorHref: string | null;
  avatar: string | null;
  text: string;
  time: string;
  canDelete: boolean;
  deleteHref: string | null;
};

type PeopleBoardSection = {
  canPost: boolean;
  postAction: string | null;
  allHref: string | null;
  items: PeopleBoardItem[];
};

type PeopleFriendItem = {
  name: string;
  href: string;
  avatar: string | null;
};

type PeopleFriendsSection = {
  followingCount: number | null;
  followingHref: string | null;
  siteCount: number | null;
  siteHref: string | null;
  items: PeopleFriendItem[];
};

type PeopleArchiveKind =
  | "group"
  | "podcasts"
  | "apps"
  | "photo"
  | "event"
  | "minisite";

type PeopleArchiveEntry = {
  title: string;
  href: string | null;
  meta: string | null;
  img: string | null;
};

type PeopleArchiveGroup = {
  kind: PeopleArchiveKind;
  title: string;
  countText: string | null;
  allHref: string | null;
  items: PeopleArchiveEntry[];
};

type PeopleProfile = {
  identity: PeopleIdentity;
  common: PeopleCommonSection | null;
  shelves: PeopleMediaShelf[];
  doulists: PeopleDoulistsSection | null;
  reviews: PeopleReviewsSection | null;
  notes: PeopleNotesSection | null;
  statuses: PeopleStatusesSection | null;
  board: PeopleBoardSection | null;
  friends: PeopleFriendsSection | null;
  archives: PeopleArchiveGroup[];
};

const DEFAULT_COVER_PATTERN =
  /(?:movie|book|music|game)_default(?:_(?:large|medium|small))?\.(?:png|jpe?g|webp|gif)|\/user_(?:normal|large|small)\.(?:png|jpe?g|webp|gif)/iu;

const SERIES_TITLE_PATTERN =
  /第[一二三四五六七八九十百千0-9]+季|\bSeason\s*\d+|\bS\d{1,2}\b/iu;

const isDoubanDefaultCover = (url: string | null | undefined): boolean =>
  Boolean(url && DEFAULT_COVER_PATTERN.test(url));

const detectMediaForm = (title: string): PeopleMediaForm =>
  SERIES_TITLE_PATTERN.test(title) ? "series" : "movie";

const DEFAULT_DOUBAN_BASE = "https://www.douban.com/";

const isHttpUrl = (url: URL): boolean =>
  url.protocol === "https:" || url.protocol === "http:";

const resolveBaseHref = (baseHref?: string): string => {
  if (!baseHref) {
    return DEFAULT_DOUBAN_BASE;
  }
  try {
    const parsed = new URL(baseHref);
    return isHttpUrl(parsed) ? parsed.href : DEFAULT_DOUBAN_BASE;
  } catch {
    return DEFAULT_DOUBAN_BASE;
  }
};

const toSafeHttpUrl = (
  rawUrl: string | null | undefined,
  baseHref?: string
): string | null => {
  const trimmed = rawUrl?.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed, resolveBaseHref(baseHref));
    return isHttpUrl(parsed) ? parsed.href : null;
  } catch {
    return null;
  }
};

const unwrapDoubanLink2 = (
  rawHref: string,
  baseHref = DEFAULT_DOUBAN_BASE
): string | null => {
  const trimmed = rawHref.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed, resolveBaseHref(baseHref));
    if (!isHttpUrl(parsed)) {
      return null;
    }

    if (
      parsed.hostname === "www.douban.com" &&
      parsed.pathname.startsWith("/link2/")
    ) {
      const target = parsed.searchParams.get("url");
      if (!target) {
        return null;
      }
      const unwrapped = new URL(target);
      return isHttpUrl(unwrapped) ? unwrapped.href : null;
    }

    return parsed.href;
  } catch {
    return null;
  }
};

const BIO_URL_PATTERN = /https?:\/\/[A-Za-z0-9\-._~:/?#[\]@!$&'()*+,;=%]+/gu;
const TRAILING_URL_PUNCTUATION = /[.,!?;:'"]$/u;

const hasUnmatchedClosingParen = (value: string): boolean => {
  let depth = 0;
  for (const char of value) {
    if (char === "(") {
      depth += 1;
    } else if (char === ")") {
      depth -= 1;
    }
  }
  return depth < 0;
};

const trimTrailingUrlPunctuation = (rawUrl: string): string => {
  let url = rawUrl;
  while (url.length > 0) {
    if (TRAILING_URL_PUNCTUATION.test(url)) {
      url = url.slice(0, -1);
      continue;
    }
    if (url.endsWith(")") && hasUnmatchedClosingParen(url)) {
      url = url.slice(0, -1);
      continue;
    }
    break;
  }
  return url;
};

const buildBioLinesFromText = (text: string): PeopleBioPart[][] => {
  const result: PeopleBioPart[][] = [];
  for (const rawLine of text.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line) {
      continue;
    }
    const parts: PeopleBioPart[] = [];
    let cursor = 0;
    for (const match of line.matchAll(BIO_URL_PATTERN)) {
      const start = match.index;
      const [rawUrl] = match;
      const url = trimTrailingUrlPunctuation(rawUrl);
      const safeUrl = toSafeHttpUrl(url);
      if (!safeUrl) {
        continue;
      }
      if (start > cursor) {
        parts.push({ text: line.slice(cursor, start), type: "text" });
      }
      parts.push({ href: safeUrl, text: url, type: "link" });
      cursor = start + url.length;
    }
    if (cursor < line.length) {
      parts.push({ text: line.slice(cursor), type: "text" });
    }
    if (parts.length > 0) {
      result.push(parts);
    }
  }
  return result;
};

const buildPeopleProfileUrl = (
  identity: Pick<PeopleIdentity, "id" | "slug">
): string => {
  const pathKey = identity.slug ?? identity.id;
  return pathKey
    ? `https://www.douban.com/people/${encodeURIComponent(pathKey)}/`
    : "";
};

const extractSubjectIdFromHref = (href: string | null): string =>
  href?.match(/\/subject\/(?<id>\d+)/u)?.groups?.id ?? "";

export {
  buildBioLinesFromText,
  buildPeopleProfileUrl,
  detectMediaForm,
  extractSubjectIdFromHref,
  isDoubanDefaultCover,
  toSafeHttpUrl,
  unwrapDoubanLink2,
};
export type {
  PeopleArchiveEntry,
  PeopleArchiveGroup,
  PeopleArchiveKind,
  PeopleBioPart,
  PeopleBoardItem,
  PeopleBoardSection,
  PeopleCommonSection,
  PeopleCreateEntry,
  PeopleDoulistItem,
  PeopleDoulistsSection,
  PeopleFollowGroup,
  PeopleFriendItem,
  PeopleFriendsSection,
  PeopleIdentity,
  PeopleMediaCount,
  PeopleMediaForm,
  PeopleMediaItem,
  PeopleMediaKind,
  PeopleMediaShelf,
  PeopleMediaStateGroup,
  PeopleMediaStateKey,
  PeopleNoteItem,
  PeopleNotesSection,
  PeoplePerspective,
  PeopleProfile,
  PeopleReviewItem,
  PeopleReviewsSection,
  PeopleStatusItem,
  PeopleStatusReplyItem,
  PeopleStatusesSection,
};
