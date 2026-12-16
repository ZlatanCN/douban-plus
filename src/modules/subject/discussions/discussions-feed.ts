import { useEffect, useRef, useState } from "preact/hooks";

import { fetchDiscussionsPage } from "@/domains/subject-discussions";
import type { DiscussionsPage } from "@/domains/subject-discussions";
import { usePagedFeed } from "@/shared/runtime/paged-feed";

const readPage = (href: string, signal: AbortSignal) =>
  fetchDiscussionsPage(
    href,
    AbortSignal.any([signal, AbortSignal.timeout(10_000)])
  );

type Posting = Pick<DiscussionsPage, "postingStatus" | "startDiscussionHref">;

const postingFromPage = (page?: DiscussionsPage): Posting => {
  const { postingStatus, startDiscussionHref } = page ?? {};
  return {
    ...(postingStatus === undefined ? {} : { postingStatus }),
    ...(startDiscussionHref === undefined ? {} : { startDiscussionHref }),
  };
};

const readDiscussionsFeed = async (
  href: string,
  signal: AbortSignal,
  previous?: DiscussionsPage
): Promise<DiscussionsPage> => {
  const page = await readPage(href, signal);
  if (!previous) {
    return page;
  }
  const topics = new Map(previous.topics.map((topic) => [topic.id, topic]));
  for (const topic of page.topics) {
    if (!topics.has(topic.id)) {
      topics.set(topic.id, topic);
    }
  }
  return { ...previous, next: page.next, topics: [...topics.values()] };
};

const useDiscussionsFeed = (href: string, permissionsRevision: number) => {
  const list = usePagedFeed(href, 0, readDiscussionsFeed);
  const previous = useRef({ permissionsRevision, href });
  const [permissions, setPermissions] = useState<{
    permissionsRevision: number;
    href: string;
    posting?: Posting;
    failed?: boolean;
  }>({ permissionsRevision, href });

  useEffect(() => {
    const changed =
      previous.current.href === href &&
      previous.current.permissionsRevision !== permissionsRevision;
    // eslint-disable-next-line react/immutability -- Track the last observed view and permissions revision across effects.
    previous.current = { permissionsRevision, href };
    if (!changed) {
      setPermissions({ permissionsRevision, href });
      return;
    }

    // Refresh posting permissions without replaying pages or replacing the cursor.
    const controller = new AbortController();
    const refreshPosting = async () => {
      try {
        const page = await readPage(href, controller.signal);
        if (!controller.signal.aborted) {
          setPermissions({
            permissionsRevision,
            href,
            posting: postingFromPage(page),
          });
        }
      } catch {
        if (!controller.signal.aborted) {
          setPermissions({
            permissionsRevision,
            href,
            posting: {},
            failed: true,
          });
        }
      }
    };
    void refreshPosting();
    return () => controller.abort();
  }, [permissionsRevision, href]);

  const current =
    permissions.href === href &&
    permissions.permissionsRevision === permissionsRevision;
  const posting = current
    ? (permissions.posting ?? postingFromPage(list.feed))
    : {};
  const postingPending =
    !current ||
    (!permissions.posting && !list.feed && list.status === "loading");
  return {
    ...list,
    posting: {
      ...posting,
      pending: postingPending,
      failed: current && Boolean(permissions.failed),
    },
  };
};

export { useDiscussionsFeed };
