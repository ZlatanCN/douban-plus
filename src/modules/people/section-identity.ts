import type { StickyNavigationSection } from "@/shared/hooks/use-sticky-navigation";

import type {
  PeopleArchiveGroup,
  PeopleBoardSection,
  PeopleCommonSection,
  PeopleDoulistsSection,
  PeopleFriendsSection,
  PeopleMediaKind,
  PeopleMediaShelf,
  PeopleNotesSection,
  PeopleProfile,
  PeopleReviewsSection,
  PeopleStatusesSection,
} from "./domain";

const SHELF_SECTION_IDS: Record<PeopleMediaKind, string> = {
  book: "atv-people-book",
  game: "atv-people-game",
  movie: "atv-people-movie",
  music: "atv-people-music",
};

const COLLECT_LABELS: Record<PeopleMediaKind, string> = {
  book: "读过",
  game: "玩过",
  movie: "看过",
  music: "听过",
};

type PeopleLedgerEntry = {
  key: string;
  label: string;
  count: number;
  formattedCount: string;
  targetSectionId: string | null;
  href: string | null;
};

type PeopleRenderSection = { id: string; title: string } & (
  | { kind: "common"; common: PeopleCommonSection }
  | { kind: "shelf"; shelf: PeopleMediaShelf }
  | { kind: "doulist"; doulists: PeopleDoulistsSection }
  | {
      kind: "writing";
      reviews: PeopleReviewsSection | null;
      notes: PeopleNotesSection | null;
    }
  | { kind: "statuses"; statuses: PeopleStatusesSection }
  | {
      kind: "appendix";
      board: PeopleBoardSection | null;
      friends: PeopleFriendsSection | null;
      archives: PeopleArchiveGroup[];
    }
);

const getVisibleCommon = (profile: PeopleProfile): PeopleCommonSection | null =>
  profile.identity.perspective !== "self" && profile.common?.items.length
    ? profile.common
    : null;

const selectAmbientCovers = (profile: PeopleProfile): string[] => {
  const seen = new Set<string>();
  const addCover = (url: string | null | undefined, isDefault: boolean) => {
    if (!url || isDefault || seen.has(url)) {
      return;
    }
    seen.add(url);
  };

  for (const item of getVisibleCommon(profile)?.items ?? []) {
    addCover(item.cover, item.isDefaultCover);
    if (seen.size >= 4) {
      return [...seen];
    }
  }

  for (const shelf of profile.shelves) {
    for (const state of shelf.states) {
      for (const item of state.items) {
        addCover(item.cover, item.isDefaultCover);
        if (seen.size >= 4) {
          return [...seen];
        }
      }
    }
  }

  for (const review of profile.reviews?.items ?? []) {
    addCover(review.poster, review.isDefaultCover);
    if (seen.size >= 4) {
      return [...seen];
    }
  }

  return [...seen];
};

const hasShelfItems = (shelf: PeopleMediaShelf): boolean =>
  shelf.states.some((state) => state.items.length > 0);

const hasVisibleDoulists = (profile: PeopleProfile): boolean =>
  Boolean(profile.doulists?.items.length);

const hasVisibleWriting = (profile: PeopleProfile): boolean =>
  Boolean(profile.reviews?.items.length || profile.notes?.items.length);

const hasAppendixContent = (profile: PeopleProfile): boolean =>
  Boolean(
    profile.board?.canPost ||
    profile.board?.items.length ||
    profile.friends?.items.length ||
    (profile.friends?.followingCount ?? 0) > 0 ||
    profile.archives.length > 0
  );

const getPeopleRenderSections = (
  profile: PeopleProfile
): PeopleRenderSection[] => {
  const sections: PeopleRenderSection[] = [];

  const visibleCommon = getVisibleCommon(profile);
  if (visibleCommon) {
    sections.push({
      common: visibleCommon,
      id: "atv-people-common",
      kind: "common",
      title: "共同的喜好",
    });
  }

  for (const shelf of profile.shelves) {
    if (hasShelfItems(shelf)) {
      sections.push({
        id: SHELF_SECTION_IDS[shelf.kind],
        kind: "shelf",
        shelf,
        title: shelf.title,
      });
    }
  }

  if (profile.doulists && hasVisibleDoulists(profile)) {
    sections.push({
      doulists: profile.doulists,
      id: "atv-people-doulist",
      kind: "doulist",
      title: "豆列",
    });
  }

  if (hasVisibleWriting(profile)) {
    sections.push({
      id: "atv-people-writing",
      kind: "writing",
      notes: profile.notes?.items.length ? profile.notes : null,
      reviews: profile.reviews?.items.length ? profile.reviews : null,
      title: "评论与日记",
    });
  }

  if (profile.statuses) {
    sections.push({
      id: "atv-people-statuses",
      kind: "statuses",
      statuses: profile.statuses,
      title: "广播",
    });
  }

  if (hasAppendixContent(profile)) {
    sections.push({
      archives: profile.archives,
      board: profile.board,
      friends: profile.friends,
      id: "atv-people-appendix",
      kind: "appendix",
      title: "社交与档案",
    });
  }

  return sections;
};

const getPeopleNavSections = (
  profile: PeopleProfile
): StickyNavigationSection[] => {
  const nav: StickyNavigationSection[] = [];

  if (getVisibleCommon(profile)) {
    nav.push({ id: "atv-people-common", label: "共同喜好" });
  }

  const firstShelf = profile.shelves.find(hasShelfItems);
  if (firstShelf) {
    nav.push({ id: SHELF_SECTION_IDS[firstShelf.kind], label: "书影音" });
  }

  if (hasVisibleDoulists(profile)) {
    nav.push({ id: "atv-people-doulist", label: "豆列" });
  }

  if (hasVisibleWriting(profile)) {
    nav.push({ id: "atv-people-writing", label: "评论与日记" });
  }

  if (profile.statuses) {
    nav.push({ id: "atv-people-statuses", label: "广播" });
  }

  if (hasAppendixContent(profile)) {
    nav.push({ id: "atv-people-appendix", label: "社交与档案" });
  }

  return nav;
};

const getPeopleLedgerEntries = (
  profile: PeopleProfile
): PeopleLedgerEntry[] => {
  const entries: PeopleLedgerEntry[] = [];
  const shelfKinds: PeopleMediaKind[] = ["movie", "book", "music", "game"];

  for (const kind of shelfKinds) {
    const shelf = profile.shelves.find((entry) => entry.kind === kind);
    const collectEntry = shelf?.counts.find((entry) => entry.key === "collect");
    if (shelf && collectEntry && collectEntry.count > 0) {
      entries.push({
        count: collectEntry.count,
        formattedCount: collectEntry.count.toLocaleString("en-US"),
        href: collectEntry.href,
        key: kind,
        label: COLLECT_LABELS[kind],
        targetSectionId: hasShelfItems(shelf) ? SHELF_SECTION_IDS[kind] : null,
      });
    }
  }

  const doulistCount = profile.doulists?.createdCount ?? null;
  if (doulistCount && doulistCount > 0) {
    entries.push({
      count: doulistCount,
      formattedCount: doulistCount.toLocaleString("en-US"),
      href: profile.doulists?.createdHref ?? null,
      key: "doulist",
      label: "豆列",
      targetSectionId: hasVisibleDoulists(profile)
        ? "atv-people-doulist"
        : null,
    });
  }

  const { followersCount } = profile.identity;
  if (followersCount && followersCount > 0) {
    entries.push({
      count: followersCount,
      formattedCount: followersCount.toLocaleString("en-US"),
      href: profile.identity.followersHref,
      key: "followers",
      label: "被关注",
      targetSectionId: hasAppendixContent(profile)
        ? "atv-people-appendix"
        : null,
    });
  }

  return entries;
};

export {
  getPeopleLedgerEntries,
  getPeopleNavSections,
  getPeopleRenderSections,
  selectAmbientCovers,
  SHELF_SECTION_IDS,
};
export type { PeopleLedgerEntry, PeopleRenderSection };
