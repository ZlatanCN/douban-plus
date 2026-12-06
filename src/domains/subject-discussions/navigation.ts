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

const discussionListHref = (
  source: DiscussionSource,
  view: DiscussionView
): string => {
  if (source.kind === "forum") {
    return `${source.href}?sort_by=${view === "vote" ? "vote" : "time"}`;
  }
  if (view === "hot" || view === "elite") {
    return `${source.href}?type=${view === "hot" ? "essence" : "elite"}`;
  }
  return source.href;
};

export { classifyDiscussions, discussionListHref, FORUM_ORIGIN, GROUP_ORIGIN };
export type { DiscussionSource, DiscussionView };
