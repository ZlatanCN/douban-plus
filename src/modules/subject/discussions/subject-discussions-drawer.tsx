import type { ComponentChildren, RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

import { discussionListHref } from "@/domains/subject-discussions";
import type {
  DiscussionListTopic,
  DiscussionSource,
  DiscussionsPage,
} from "@/domains/subject-discussions";
import { ModalSession } from "@/shared/components/modal/modal-session";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

import type { DiscussionData } from "../domain";
import { useDrawerIntro } from "../navigation/use-drawer-intro";
import { DiscussionModal } from "./discussion-modal";
import { DiscussionsDrawer } from "./discussions-drawer";
import type { DiscussionsDrawerProps } from "./discussions-drawer";
import { useDiscussionsFeed } from "./discussions-feed";
import {
  GroupActions,
  GroupMembershipPrompt,
} from "./group-membership-controls";
import { GroupRecommendation } from "./group-recommendation";
import { useGroupMembership } from "./use-group-membership";

type DiscussionHeader = {
  [
    Key in "group" | "groupFilters" | "participantCount" | "total"
  ]: DiscussionsPage[Key];
};

type SubjectDiscussionsDrawerProps = {
  authRevision: number;
  doc: Document;
  forumEpisodes?: DiscussionData["forumEpisodes"];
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
  query: string
) => {
  const terms = normalize(query).trim().split(/\s+/u).filter(Boolean);
  return topics.filter((topic) => {
    const haystack = normalize(
      `${topic.episode ?? ""} ${topic.title} ${topic.author?.name ?? ""}`
    );
    return terms.every((term) => haystack.includes(term));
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
  scrollRef,
}: Pick<
  SubjectDiscussionsDrawerProps,
  "doc" | "authRevision" | "loggedIn" | "onLoginRequired"
> & { scrollRef: RefObject<HTMLElement | null> }) => {
  const topic = useModalRequest<{
    topic: DiscussionListTopic;
    trigger: HTMLAnchorElement;
  }>();
  const closeTopic = () => {
    const opened = topic.active?.value;
    topic.handleClose();
    doc.defaultView?.requestAnimationFrame(() => {
      const scroll = scrollRef.current;
      if (!(opened && scroll?.isConnected)) {
        return;
      }
      const row = scroll.contains(opened.trigger)
        ? opened.trigger
        : [...scroll.querySelectorAll<HTMLElement>("[data-topic-id]")].find(
            (link) => link.dataset.topicId === opened.topic.id
          );
      row?.focus({ preventScroll: true });
      if (!row || doc.activeElement !== row) {
        scroll.focus({ preventScroll: true });
      }
    });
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

const useDrawerPostingActions = (
  {
    loggedIn,
    onLoginRequired,
    source,
    startDiscussionHref,
  }: Pick<
    SubjectDiscussionsDrawerProps,
    "loggedIn" | "onLoginRequired" | "source" | "startDiscussionHref"
  >,
  posting: ReturnType<typeof useDiscussionsFeed>["posting"],
  needsJoin: boolean
) => {
  const [joinPrompt, setJoinPrompt] = useState(false);
  if (!loggedIn) {
    const login = () => onLoginRequired("发布讨论");
    return {
      notice: "登录后即可发起讨论和回应",
      onCompose: login,
      onLogin: login,
    };
  }
  const fallback =
    source.kind === "group" ? `${source.href}new_topic` : startDiscussionHref;
  return {
    composeHref: needsJoin
      ? undefined
      : (posting.startDiscussionHref ?? fallback),
    notice: joinPrompt && needsJoin ? "加入小组后才能发言" : undefined,
    onCompose: needsJoin ? () => setJoinPrompt(true) : undefined,
  };
};

const useDiscussionHeader = (feed: DiscussionsPage | undefined) => {
  const [header, setHeader] = useState<DiscussionHeader>();
  useEffect(() => {
    if (feed) {
      setHeader((previous) => ({
        group: feed.group ?? previous?.group,
        groupFilters: previous?.groupFilters ?? feed.groupFilters,
        participantCount: feed.participantCount ?? previous?.participantCount,
        total: feed.total ?? previous?.total,
      }));
    }
  }, [feed]);
  return {
    group: feed?.group ?? header?.group,
    groupFilters: header?.groupFilters ?? feed?.groupFilters,
    participantCount: feed?.participantCount ?? header?.participantCount,
    total: feed?.total ?? header?.total,
  };
};

const SubjectDiscussionsDrawer = ({
  authRevision,
  doc,
  forumEpisodes,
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
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState({ tab: "", episode: "" });
  const scrollRef = useRef<HTMLElement>(null);
  const introPending = useDrawerIntro(doc, intro);
  const isGroup = source.kind === "group";
  const [membershipRevision, setMembershipRevision] = useState(0);
  const membership = useGroupMembership(
    isGroup ? source.id : undefined,
    loggedIn,
    authRevision,
    () => setMembershipRevision((current) => current + 1)
  );
  const { feed, more, phase, posting, reload } = useDiscussionsFeed(
    discussionListHref(source, isGroup ? view : sort, selection),
    authRevision + membershipRevision
  );
  const header = useDiscussionHeader(feed);
  const { group, groupFilters } = header;
  const joined =
    membership.state?.joined ?? posting.postingStatus === "allowed";
  const needsJoin =
    isGroup &&
    (membership.state
      ? !membership.state.joined
      : posting.postingStatus === "join");
  const postingActions = useDrawerPostingActions(
    { loggedIn, onLoginRequired, source, startDiscussionHref },
    posting,
    needsJoin
  );
  const { onOpenTopic, topicModal } = useDiscussionTopic({
    doc,
    authRevision,
    loggedIn,
    onLoginRequired,
    scrollRef,
  });
  const visibleTopics = filterTopics(feed?.topics ?? [], query);
  const common = {
    ...discussionFeedDisplay(introPending, feed, phase),
    ...postingActions,
    onClose,
    onMore: more,
    onOpenTopic,
    onQueryChange: setQuery,
    onReset: () => {
      setQuery("");
      setSelection({ tab: "", episode: "" });
    },
    onRetry: feed ? more : reload,
    overlayContent: (
      <>
        {topicModal}
        {loginModal}
      </>
    ),
    query,
    scrollRef,
    showSkeleton: introPending,
    sourceHref: source.href,
    surfaceInert: Boolean(topicModal || loginModal),
    topics: visibleTopics,
    total: header.total ?? total,
  };
  return isGroup ? (
    <DiscussionsDrawer
      {...common}
      episode={selection.episode}
      group={group}
      groupActions={
        <GroupActions
          joined={joined}
          loggedIn={loggedIn}
          membership={membership}
          onLoginRequired={onLoginRequired}
          recommendation={
            <GroupRecommendation
              groupHref={source.href}
              loggedIn={loggedIn}
              onLoginRequired={onLoginRequired}
              onRecommended={() => membership.report({ text: "已推荐小组" })}
            />
          }
          requiresJoin={needsJoin || !loggedIn}
        />
      }
      groupFeedback={membership.prompt ? undefined : membership.feedback}
      groupFilters={groupFilters}
      groupPrompt={<GroupMembershipPrompt membership={membership} />}
      groupHeaderPending={!group && phase === "loading" && !feed}
      groupHref={source.href}
      mode="group"
      onEpisodeChange={(episode) => {
        setView("recent");
        setSelection({ ...selection, episode });
      }}
      onTabChange={(tab) => {
        setView("recent");
        setSelection({ ...selection, tab });
      }}
      onViewChange={(nextView) => {
        setSelection({ tab: "", episode: "" });
        setView(nextView);
      }}
      tab={selection.tab}
      view={view}
    />
  ) : (
    <DiscussionsDrawer
      {...common}
      episode={selection.episode}
      episodes={forumEpisodes}
      mode="forum"
      onEpisodeChange={(episode) => setSelection({ tab: "", episode })}
      onSortChange={setSort}
      participants={header.participantCount}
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
