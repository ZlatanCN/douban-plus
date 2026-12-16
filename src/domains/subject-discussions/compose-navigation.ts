import { FORUM_ORIGIN, GROUP_ORIGIN } from "./navigation";

const noteComposerUrl = `${GROUP_ORIGIN}/topic/create?subtype=note`;
const publishedNoteUrl = (href: string) => {
  const url = URL.parse(href, GROUP_ORIGIN);
  if (
    url?.origin === GROUP_ORIGIN &&
    !url.username &&
    !url.password &&
    /^\/note\/\d+\/?$/u.test(url.pathname)
  ) {
    return url.href;
  }
};
const discussionComposerUrl = (
  href: string,
  kind: "forum" | "group" | "note",
  id: string
): string | undefined => {
  if (kind === "note") {
    return href === noteComposerUrl ? href : undefined;
  }
  const url = URL.parse(href);
  if (
    url?.origin !== GROUP_ORIGIN ||
    url.username ||
    url.password ||
    !/^\d+$/u.test(id)
  ) {
    return;
  }
  const path = url.pathname.replace(/\/$/u, "");
  const params = url.searchParams;
  if (
    kind === "group"
      ? path === `/group/${id}/new_topic`
      : path === "/topic/create" &&
        params.getAll("subject_id").length === 1 &&
        params.get("subject_id") === id &&
        params.getAll("subtype").length === 1 &&
        params.get("subtype") === "subject_discussion"
  ) {
    url.hash = "";
    return url.href;
  }
};

const publishedDiscussionUrl = (
  href: string,
  subjectId?: string
): string | undefined => {
  const url = URL.parse(href, GROUP_ORIGIN);
  if (!url || url.username || url.password) {
    return;
  }
  if (
    url.origin === GROUP_ORIGIN &&
    /^\/(?:group\/)?topic\/\d+\/?$/u.test(url.pathname)
  ) {
    return url.href;
  }
  if (
    url.origin === FORUM_ORIGIN &&
    subjectId &&
    /^\/subject\/(?<subject>\d+)\/discussion\/\d+\/?$/u.exec(url.pathname)
      ?.groups?.subject === subjectId
  ) {
    return url.href;
  }
};

export {
  discussionComposerUrl,
  publishedDiscussionUrl,
  noteComposerUrl,
  publishedNoteUrl,
};
