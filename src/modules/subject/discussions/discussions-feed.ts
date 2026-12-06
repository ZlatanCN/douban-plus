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

const useDiscussionsFeed = (href: string, authRevision: number) => {
  const list = usePagedFeed(href, 0, readDiscussionsFeed);
  const previous = useRef({ authRevision, href });
  const [refresh, setRefresh] = useState<{
    authRevision: number;
    href: string;
    posting: Posting;
  }>();
  const [lastPosting, setLastPosting] = useState<{
    authRevision: number;
    posting: Posting;
  }>();

  useEffect(() => {
    const changed =
      previous.current.href === href &&
      previous.current.authRevision !== authRevision;
    // eslint-disable-next-line react/immutability -- Track the last observed view and auth revision across effects.
    previous.current = { authRevision, href };
    if (!changed) {
      setRefresh(undefined);
      return;
    }

    // Refresh posting permissions without replaying pages or replacing the cursor.
    const controller = new AbortController();
    setRefresh({ authRevision, href, posting: {} });
    const refreshPosting = async () => {
      try {
        const page = await readPage(href, controller.signal);
        if (!controller.signal.aborted) {
          setRefresh({ authRevision, href, posting: postingFromPage(page) });
        }
      } catch {
        // The drawer can still link to the native posting entry.
      }
    };
    void refreshPosting();
    return () => controller.abort();
  }, [authRevision, href]);

  const currentPosting =
    refresh?.href === href && refresh.authRevision === authRevision
      ? refresh.posting
      : list.feed && postingFromPage(list.feed);
  const { postingStatus, startDiscussionHref } = currentPosting ?? {};
  useEffect(() => {
    if (postingStatus !== undefined || startDiscussionHref !== undefined) {
      setLastPosting({
        authRevision,
        posting: {
          ...(postingStatus === undefined ? {} : { postingStatus }),
          ...(startDiscussionHref === undefined ? {} : { startDiscussionHref }),
        },
      });
    }
  }, [authRevision, postingStatus, startDiscussionHref]);

  const posting =
    currentPosting ??
    (lastPosting?.authRevision === authRevision ? lastPosting.posting : {});
  return { ...list, posting };
};

export { useDiscussionsFeed };
