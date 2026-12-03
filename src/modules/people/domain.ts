type PeoplePerspective = "self" | "stranger";

type PeopleBioPart =
  | { type: "text"; text: string }
  | { type: "link"; text: string; href: string };

type PeopleCreateEntry = {
  label: string;
  href: string;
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
  headline: string;
  targetTitle: string | null;
  targetHref: string | null;
  stars: number | null;
  quote: string;
  time: string;
  likes: number;
  liked: boolean;
  canDelete: boolean;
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
};

type PeopleBoardSection = {
  canPost: boolean;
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

export {
  detectMediaForm,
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
  PeopleStatusesSection,
};
