import { fetchDiscussionsPage } from "@/domains/subject-discussions";
import type { DiscussionsPage } from "@/domains/subject-discussions";
import { usePagedFeed } from "@/shared/runtime/paged-feed";

const readDiscussionsFeed = async (
  href: string,
  signal: AbortSignal,
  previous?: DiscussionsPage
): Promise<DiscussionsPage> => {
  const page = await fetchDiscussionsPage(
    href,
    AbortSignal.any([signal, AbortSignal.timeout(10_000)])
  );
  const topics = new Map(previous?.topics.map((topic) => [topic.id, topic]));
  for (const topic of page.topics) {
    if (!topics.has(topic.id)) {
      topics.set(topic.id, topic);
    }
  }
  return { ...previous, ...page, topics: [...topics.values()] };
};

const useDiscussionsFeed = (href: string, authRevision: number) =>
  usePagedFeed(href, authRevision, readDiscussionsFeed);

export { useDiscussionsFeed };
