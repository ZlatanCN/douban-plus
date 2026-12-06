import type { ComponentChildren } from "preact";
import { useState } from "preact/hooks";

import { discussionListHref } from "@/domains/subject-discussions";
import type {
  DiscussionListTopic,
  DiscussionSource,
} from "@/domains/subject-discussions";
import { ModalSession } from "@/shared/components/modal/modal-session";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

import { useDrawerIntro } from "../navigation/use-drawer-intro";
import { DiscussionModal } from "./discussion-modal";
import { DiscussionsDrawer } from "./discussions-drawer";
import type { DiscussionsDrawerProps } from "./discussions-drawer";
import { useDiscussionsFeed } from "./discussions-feed";

type ForumFilter = "all" | "hot" | "unanswered";

type SubjectDiscussionsDrawerProps = {
  authRevision: number;
  doc: Document;
  intro: boolean;
  loggedIn: boolean;
  loginModal: ComponentChildren;
  onClose: () => void;
  onLoginRequired: (action: string) => void;
  source: DiscussionSource;
  startDiscussionHref?: string | undefined;
  total?: number | undefined;
};

const normalize = (value: string) => value.normalize("NFKC").toLowerCase();

const filterTopics = (
  topics: readonly DiscussionListTopic[],
  query: string,
  filter: ForumFilter
) => {
  const terms = normalize(query).trim().split(/\s+/u).filter(Boolean);
  return topics.filter((topic) => {
    const haystack = normalize(
      `${topic.episode ?? ""} ${topic.title} ${topic.author?.name ?? ""}`
    );
    return (
      (filter !== "hot" || topic.replyCount >= 50) &&
      (filter !== "unanswered" || topic.replyCount === 0) &&
      terms.every((term) => haystack.includes(term))
    );
  });
};

const discussionFeedDisplay = (
  introPending: boolean,
  feed: ReturnType<typeof useDiscussionsFeed>["feed"],
  phase: ReturnType<typeof useDiscussionsFeed>["phase"]
): Pick<DiscussionsDrawerProps, "status" | "tail"> => {
  let status: DiscussionsDrawerProps["status"] = phase;
  let tail: DiscussionsDrawerProps["tail"] = "done";
  if (feed) {
    status = "ready";
    if (feed.next) {
      tail = phase === "ready" ? "more" : phase;
    }
  }
  return { status: introPending ? "loading" : status, tail };
};

const useDiscussionTopic = ({
  doc,
  authRevision,
  loggedIn,
  onLoginRequired,
}: Pick<
  SubjectDiscussionsDrawerProps,
  "doc" | "authRevision" | "loggedIn" | "onLoginRequired"
>) => {
  const topic = useModalRequest<{
    topic: DiscussionListTopic;
    trigger: HTMLAnchorElement;
  }>();
  const closeTopic = () => {
    const trigger = topic.active?.value.trigger;
    topic.handleClose();
    doc.defaultView?.requestAnimationFrame(() =>
      trigger?.focus({ preventScroll: true })
    );
  };
  const activeTopic = topic.active?.value.topic;
  const topicModal =
    activeTopic && topic.active ? (
      <ModalSession request={topic.active}>
        <DiscussionModal
          authRevision={authRevision}
          key={activeTopic.id}
          loggedIn={loggedIn}
          onClose={closeTopic}
          onLoginRequired={onLoginRequired}
          topic={{
            href: activeTopic.href,
            title: activeTopic.title,
            replies: activeTopic.replyCount,
          }}
        />
      </ModalSession>
    ) : null;
  return {
    topicModal,
    onOpenTopic: (item: DiscussionListTopic, trigger: HTMLAnchorElement) =>
      topic.handleOpen({ topic: item, trigger }),
  };
};

const groupDrawerProps = (
  feed: ReturnType<typeof useDiscussionsFeed>["feed"],
  href: string,
  joinPrompt: boolean
) => {
  const needsJoin = feed?.postingStatus === "join";
  return {
    group: feed?.group,
    groupHref: href,
    joinHref: needsJoin ? href : undefined,
    notice: joinPrompt && needsJoin ? "加入小组后才能发言" : undefined,
  };
};

const SubjectDiscussionsDrawer = ({
  authRevision,
  doc,
  intro,
  loggedIn,
  loginModal,
  onClose,
  onLoginRequired,
  source,
  startDiscussionHref,
  total,
}: SubjectDiscussionsDrawerProps) => {
  const [view, setView] = useState<"recent" | "hot" | "elite">("recent");
  const [sort, setSort] = useState<"time" | "vote">("time");
  const [filter, setFilter] = useState<ForumFilter>("all");
  const [query, setQuery] = useState("");
  const [joinPrompt, setJoinPrompt] = useState(false);
  const introPending = useDrawerIntro(doc, intro);
  const { feed, more, phase, reload } = useDiscussionsFeed(
    discussionListHref(source, source.kind === "group" ? view : sort),
    authRevision
  );
  const needsJoin = feed?.postingStatus === "join";
  const needsLogin = !loggedIn || feed?.postingStatus === "login";
  const composeHref = feed?.startDiscussionHref ?? startDiscussionHref;
  const compose = () => {
    if (needsLogin) {
      onLoginRequired("发布讨论");
      return;
    }
    setJoinPrompt(true);
  };
  const { onOpenTopic, topicModal } = useDiscussionTopic({
    doc,
    authRevision,
    loggedIn,
    onLoginRequired,
  });
  const isGroup = source.kind === "group";
  const requiresComposeAction = needsJoin || needsLogin;
  const visibleTopics = filterTopics(
    feed?.topics ?? [],
    query,
    isGroup ? "all" : filter
  );
  const common = {
    ...discussionFeedDisplay(introPending, feed, phase),
    composeHref: requiresComposeAction ? undefined : composeHref,
    doc,
    onClose,
    onCompose: requiresComposeAction ? compose : undefined,
    onMore: more,
    onOpenTopic,
    onQueryChange: setQuery,
    onReset: () => {
      setQuery("");
      setFilter("all");
    },
    onRetry: feed ? more : reload,
    overlayContent: (
      <>
        {topicModal}
        {loginModal}
      </>
    ),
    query,
    showSkeleton: introPending || intro,
    sourceHref: source.href,
    surfaceInert: Boolean(topicModal || loginModal),
    topics: visibleTopics,
    total: feed?.total ?? total,
  };
  return isGroup ? (
    <DiscussionsDrawer
      {...common}
      {...groupDrawerProps(feed, source.href, joinPrompt)}
      mode="group"
      onViewChange={setView}
      view={view}
    />
  ) : (
    <DiscussionsDrawer
      {...common}
      filter={filter}
      mode="forum"
      onFilterChange={setFilter}
      onSortChange={setSort}
      participants={feed?.participantCount}
      sort={sort}
    />
  );
};

type DiscussionDrawerSessionProps = Omit<
  SubjectDiscussionsDrawerProps,
  "intro" | "onClose" | "source"
>;

const useDiscussionDrawerSession = () => {
  const drawer = useModalRequest<{
    source: DiscussionSource;
    trigger: HTMLAnchorElement;
  }>();
  const [opened, setOpened] = useState(false);
  const active = drawer.active?.value;
  const render = (props: DiscussionDrawerSessionProps) =>
    active ? (
      <SubjectDiscussionsDrawer
        {...props}
        intro={!opened}
        onClose={() => {
          setOpened(true);
          drawer.handleClose();
          props.doc.defaultView?.requestAnimationFrame(() =>
            active.trigger.focus({ preventScroll: true })
          );
        }}
        source={active.source}
      />
    ) : null;
  return { active, open: drawer.handleOpen, render };
};

export { useDiscussionDrawerSession };
