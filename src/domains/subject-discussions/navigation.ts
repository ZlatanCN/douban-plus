type DiscussionSource = {
  kind: "group" | "forum";
  id: string;
  href: string;
};

type DiscussionView = "recent" | "hot" | "elite" | "time" | "vote";

const GROUP_ORIGIN = "https://www.douban.com";
const FORUM_ORIGIN = "https://movie.douban.com";

const classifyDiscussions = (href: string): DiscussionSource | undefined => {
  const url = URL.parse(href);
  if (!url || url.username || url.password) {
    return undefined;
  }
  if (url.origin === GROUP_ORIGIN) {
    const groupId = /^\/group\/(?<id>\d+)(?:\/discussion)?\/?$/u.exec(
      url.pathname
    )?.groups?.id;
    if (groupId) {
      return {
        href: `${GROUP_ORIGIN}/group/${groupId}/`,
        id: groupId,
        kind: "group",
      };
    }
  }
  if (url.origin === GROUP_ORIGIN || url.origin === FORUM_ORIGIN) {
    const forumId = /^\/subject\/(?<id>\d+)\/discussion\/?$/u.exec(url.pathname)
      ?.groups?.id;
    if (forumId) {
      return {
        href: `${FORUM_ORIGIN}/subject/${forumId}/discussion/`,
        id: forumId,
        kind: "forum",
      };
    }
  }
  return undefined;
};

const isNativeFilterId = (value: string): boolean => /^\d+$/u.test(value);

const readNumericParam = (url: URL, param: string): string | null => {
  const values = url.searchParams.getAll(param);
  const value = values[0] ?? "";
  return values.length > 1 || (value && !isNativeFilterId(value))
    ? null
    : value;
};

const discussionListHref = (
  source: DiscussionSource,
  view: DiscussionView,
  selection?: { tab: string; episode: string }
): string => {
  const params = new URLSearchParams();
  const { tab = "", episode = "" } = selection ?? {};
  if (source.kind === "forum") {
    params.set("sort_by", view === "vote" ? "vote" : "time");
    if (isNativeFilterId(episode)) {
      params.set("ep_num", episode);
    }
    return `${source.href}?${params}`;
  }
  if (isNativeFilterId(tab)) {
    params.set("tab", tab);
  }
  if (isNativeFilterId(episode)) {
    params.set("episode", episode);
  }
  if (params.size) {
    return `${source.href}?${params}`;
  }
  if (view === "hot" || view === "elite") {
    return `${source.href}?type=${view === "hot" ? "essence" : "elite"}`;
  }
  return source.href;
};

export {
  classifyDiscussions,
  discussionListHref,
  FORUM_ORIGIN,
  GROUP_ORIGIN,
  readNumericParam,
};
export type { DiscussionSource, DiscussionView };
