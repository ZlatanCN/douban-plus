import type { ComponentChildren, RefObject } from "preact";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "preact/hooks";

import type {
  DiscussionGroupInfo,
  DiscussionListTopic,
  DiscussionView,
} from "@/domains/subject-discussions";
import {
  IconChevron,
  IconClose,
  IconCommentBubble,
  IconPencil,
  IconSearch,
} from "@/shared/components/common/icons";
import {
  BusyButtonContent,
  LoadingSpinner,
} from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";
import { isPlainPrimaryClick } from "@/shared/utils/click";

import { numberFormatter } from "../navigation/feedback-drawer-header";

type ForumSort = Extract<DiscussionView, "time" | "vote">;
type GroupView = Exclude<DiscussionView, ForumSort>;
type ForumFilter = "all" | "hot" | "unanswered";

type DiscussionsDrawerProps = {
  doc: Document;
  onClose: () => void;
  overlayContent?: ComponentChildren;
  surfaceInert?: boolean | undefined;
  query: string;
  onQueryChange: (query: string) => void;
  topics: readonly DiscussionListTopic[];
  status: "loading" | "error" | "ready";
  tail: "loading" | "error" | "more" | "done";
  showSkeleton?: boolean | undefined;
  total?: number | undefined;
  participants?: number | undefined;
  group?: DiscussionGroupInfo | undefined;
  groupHref?: string | undefined;
  sourceHref?: string | undefined;
  composeHref?: string | undefined;
  joinHref?: string | undefined;
  joined?: boolean | undefined;
  joinPending?: boolean | undefined;
  notice?: string | undefined;
  onCompose?: (() => void) | undefined;
  onJoin?: (() => void) | undefined;
  onLogin?: (() => void) | undefined;
  onRetry: () => void;
  onMore: () => void;
  onReset: () => void;
  onOpenTopic: (topic: DiscussionListTopic, trigger: HTMLAnchorElement) => void;
} & (
  | {
      mode: "group";
      view: GroupView;
      onViewChange: (view: GroupView) => void;
    }
  | {
      mode: "forum";
      filter: ForumFilter;
      onFilterChange: (filter: ForumFilter) => void;
      sort: ForumSort;
      onSortChange: (sort: ForumSort) => void;
    }
);

const groupViews = [
  ["recent", "最近讨论"],
  ["hot", "最热讨论"],
  ["elite", "精华讨论"],
] as const;
const groupDividers = {
  elite: "精华归档",
  hot: "热议排行",
  recent: "近期活跃",
};
const forumDividers = { time: "最新回应", vote: "高回应热帖" };
const forumFilters = [
  ["all", "全部"],
  ["hot", "热议"],
  ["unanswered", "待回应"],
] as const;
const forumSorts = [
  ["time", "最新回应"],
  ["vote", "最多回应"],
] as const;
const composeLabels = { forum: "发起讨论", group: "小组发言" };

const InfoIcon = () => (
  <svg aria-hidden="true" fill="none" viewBox="0 0 20 20">
    <circle cx="10" cy="10" r="7.5" stroke="currentColor" stroke-width="1.6" />
    <path
      d="M10 9.2v4.3"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-width="1.6"
    />
    <circle cx="10" cy="6.6" r=".75" fill="currentColor" />
  </svg>
);

const DrawerCompose = ({
  composeHref,
  mode,
  onCompose,
  iconOnly = false,
}: Pick<DiscussionsDrawerProps, "composeHref" | "mode" | "onCompose"> & {
  iconOnly?: boolean;
}) => {
  const label = composeLabels[mode];
  const className = iconOnly
    ? "atv-modal-icon-button atv-comments-drawer-write atv-discussions-header-action"
    : "atv-comments-drawer-retry atv-discussions-primary";
  const content = iconOnly ? <IconPencil /> : label;
  if (composeHref) {
    return (
      <a
        aria-label={label}
        class={className}
        href={composeHref}
        onClick={(event) => {
          if (
            onCompose &&
            isPlainPrimaryClick(event) &&
            !event.defaultPrevented
          ) {
            event.preventDefault();
            onCompose();
          }
        }}
        title={iconOnly ? label : undefined}
      >
        {content}
      </a>
    );
  }
  return onCompose ? (
    <button
      aria-label={label}
      class={className}
      onClick={onCompose}
      title={iconOnly ? label : undefined}
      type="button"
    >
      {content}
    </button>
  ) : null;
};

const GroupIdentity = ({
  group,
  groupHref,
  joinHref,
  joined,
  joinPending,
  onJoin,
}: Pick<
  DiscussionsDrawerProps,
  "group" | "groupHref" | "joinHref" | "joined" | "joinPending" | "onJoin"
>) => {
  if (!group) {
    return null;
  }
  const [initial] = group.name;
  const memberLabel =
    group.memberCount === undefined
      ? undefined
      : `${numberFormatter.format(group.memberCount)} 位成员`;
  const details = [memberLabel, group.category].filter(Boolean).join(" · ");
  return (
    <div class="atv-discussions-group">
      <div class="atv-discussions-group-identity">
        <span aria-hidden="true" class="atv-discussions-group-icon">
          <SafeImage alt="" fallback={initial} src={group.iconHref} />
        </span>
        <div class="atv-discussions-group-meta">
          <div class="atv-discussions-group-name">
            {groupHref ? (
              <a href={groupHref}>{group.name}</a>
            ) : (
              <span>{group.name}</span>
            )}
            {group.official ? (
              <span class="atv-discussions-official">官方</span>
            ) : null}
          </div>
          {details ? <small>{details}</small> : null}
        </div>
      </div>
      {joined ? <span class="atv-discussions-joined">已加入</span> : null}
      {!joined && onJoin ? (
        <button
          class="atv-comments-drawer-retry atv-discussions-primary"
          disabled={joinPending}
          onClick={onJoin}
          type="button"
        >
          <BusyButtonContent
            busy={Boolean(joinPending)}
            busyLabel="正在加入小组"
          >
            加入小组
          </BusyButtonContent>
        </button>
      ) : null}
      {!joined && !onJoin && joinHref ? (
        <a
          class="atv-comments-drawer-retry atv-discussions-primary"
          href={joinHref}
        >
          加入小组
        </a>
      ) : null}
    </div>
  );
};

const DrawerSearch = ({
  mode,
  query,
  onQueryChange,
}: Pick<DiscussionsDrawerProps, "mode" | "query" | "onQueryChange">) => {
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const label =
    mode === "group" ? "搜索标题、剧集（如 S3E9）或作者" : "搜索讨论标题或作者";
  return (
    <div class="atv-comments-drawer-search">
      <IconSearch />
      <label class="atv-sr-only" htmlFor={searchId}>
        {label}
      </label>
      <input
        autoComplete="off"
        id={searchId}
        name="discussions-search"
        onInput={(event) => onQueryChange(event.currentTarget.value)}
        placeholder={label}
        ref={searchRef}
        spellcheck={false}
        type="search"
        value={query}
      />
      {query ? (
        <button
          aria-label="清空搜索"
          class="atv-comments-drawer-clear"
          onClick={() => {
            onQueryChange("");
            searchRef.current?.focus({ preventScroll: true });
          }}
          type="button"
        >
          <IconClose size={17} />
        </button>
      ) : null}
    </div>
  );
};

const DrawerOptions = <Value extends string>({
  className,
  label,
  onChange,
  options,
  value,
}: {
  className: "atv-comments-drawer-chips" | "atv-comments-drawer-sort";
  label: string;
  onChange: (value: Value) => void;
  options: readonly (readonly [Value, string])[];
  value: Value;
}) => (
  <fieldset aria-label={label} class={className}>
    {options.map(([key, title]) => (
      <button
        aria-pressed={value === key}
        class={
          className === "atv-comments-drawer-chips"
            ? "atv-comments-drawer-chip"
            : undefined
        }
        key={key}
        onClick={() => onChange(key)}
        type="button"
      >
        {title}
      </button>
    ))}
  </fieldset>
);

const DrawerHeader = ({
  titleId,
  ...props
}: DiscussionsDrawerProps & { titleId: string }) => {
  const { group, mode, notice, onLogin, participants, total } = props;
  const close = useModalClose();
  const [infoOpen, setInfoOpen] = useState(false);
  const infoId = useId();
  const infoLines = [...new Set([group?.intro, group?.rules].filter(Boolean))];
  const heading = mode === "group" ? "小组讨论" : "全部讨论";
  return (
    <header class="atv-comments-drawer-header">
      <div class="atv-comments-drawer-context">
        <div class="atv-discussions-heading">
          <h2 class="atv-comments-drawer-title" id={titleId}>
            {heading}
            {total === undefined ? null : (
              <span class="atv-comments-drawer-total">
                {numberFormatter.format(total)} 条
              </span>
            )}
          </h2>
          {mode === "forum" && participants !== undefined ? (
            <span class="atv-comments-drawer-total">
              {numberFormatter.format(participants)} 人参与
            </span>
          ) : null}
        </div>
        <div class="atv-comments-drawer-actions">
          {mode === "group" && infoLines.length > 0 ? (
            <button
              aria-controls={infoId}
              aria-expanded={infoOpen}
              aria-label="小组简介与发言规则"
              class="atv-modal-icon-button atv-comments-drawer-write"
              onClick={() => setInfoOpen(!infoOpen)}
              title="小组简介与发言规则"
              type="button"
            >
              <InfoIcon />
            </button>
          ) : null}
          <DrawerCompose {...props} iconOnly />
          <ModalCloseButton
            ariaLabel="关闭讨论抽屉"
            className="atv-comments-drawer-close"
            onClick={close}
            size={18}
          />
        </div>
      </div>
      {mode === "group" ? <GroupIdentity {...props} /> : null}
      {mode === "group" && infoLines.length > 0 ? (
        <div class="atv-discussions-info" hidden={!infoOpen} id={infoId}>
          {infoLines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      ) : null}
      {notice ? (
        <div class="atv-discussions-notice">
          <output>{notice}</output>
          {onLogin ? (
            <button onClick={onLogin} type="button">
              登录豆瓣
            </button>
          ) : null}
        </div>
      ) : null}
      <DrawerSearch {...props} />
      <div class="atv-comments-drawer-filters">
        {props.mode === "group" ? (
          <DrawerOptions
            className="atv-comments-drawer-chips"
            label="小组讨论视图"
            onChange={props.onViewChange}
            options={groupViews}
            value={props.view}
          />
        ) : (
          <>
            <DrawerOptions
              className="atv-comments-drawer-chips"
              label="讨论筛选"
              onChange={props.onFilterChange}
              options={forumFilters}
              value={props.filter}
            />
            <DrawerOptions
              className="atv-comments-drawer-sort"
              label="讨论排序"
              onChange={props.onSortChange}
              options={forumSorts}
              value={props.sort}
            />
          </>
        )}
      </div>
    </header>
  );
};

const regexSpecialChars = /[.*+?^${}()|[\]\\]/gu;
const highlight = (value: string, pattern: RegExp | undefined) => {
  if (!pattern) {
    return value;
  }
  const parts = value.split(pattern);
  if (parts.length === 1) {
    return value;
  }
  return parts.map((part, index) =>
    index % 2 === 0 ? part : <mark key={index}>{part}</mark>
  );
};

const DiscussionRow = ({
  compact,
  onOpenTopic,
  pattern,
  topic,
}: Pick<DiscussionsDrawerProps, "onOpenTopic"> & {
  compact?: boolean;
  pattern: RegExp | undefined;
  topic: DiscussionListTopic;
}) => {
  const {
    author,
    elite,
    episode,
    event,
    href,
    lastReplyTime,
    replyCount,
    title,
  } = topic;
  return (
    <a
      aria-haspopup="dialog"
      class={
        compact
          ? "atv-discussions-row atv-discussions-row-compact"
          : "atv-comments-drawer-row atv-discussions-row"
      }
      href={href}
      onClick={(click) => {
        if (isPlainPrimaryClick(click) && !click.defaultPrevented) {
          click.preventDefault();
          onOpenTopic(topic, click.currentTarget);
        }
      }}
    >
      <span class="atv-discussions-row-copy">
        <span class="atv-discussions-row-title">
          {elite ? (
            <span class="atv-discussions-badge" data-tone="elite">
              精华
            </span>
          ) : null}
          {event ? (
            <span class="atv-discussions-badge" data-tone="event">
              快闪楼
            </span>
          ) : null}
          {episode ? (
            <span class="atv-discussions-badge" data-tone="episode">
              {highlight(episode, pattern)}
            </span>
          ) : null}
          {highlight(title, pattern)}
        </span>
        {!compact && (author || lastReplyTime) ? (
          <span class="atv-discussions-row-meta">
            {author ? <span>{highlight(author.name, pattern)}</span> : null}
            {author && lastReplyTime ? <span aria-hidden="true">·</span> : null}
            {lastReplyTime ? <span>{lastReplyTime}</span> : null}
          </span>
        ) : null}
      </span>
      <span
        class="atv-discussions-reply"
        data-tone={replyCount >= 100 ? "hot" : undefined}
        data-zero={replyCount === 0 ? "" : undefined}
      >
        <IconCommentBubble width={13} />
        {numberFormatter.format(replyCount)}
        <span class="atv-sr-only"> 条回应</span>
      </span>
    </a>
  );
};

const PinnedRack = ({
  onOpenTopic,
  topics,
}: Pick<DiscussionsDrawerProps, "onOpenTopic" | "topics">) => {
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <section aria-label="置顶讨论" class="atv-discussions-pinned">
      <button
        aria-controls={listId}
        aria-expanded={open}
        class="atv-discussions-pinned-toggle"
        onClick={() => setOpen(!open)}
        type="button"
      >
        <span class="atv-discussions-badge" data-tone="elite">
          <svg
            aria-hidden="true"
            fill="none"
            height="11"
            viewBox="0 0 16 16"
            width="11"
          >
            <path
              d="m9.8 2.4 3.8 3.8-2.2 2.2.4 2.4-1.4 1.4-2.8-2.8-3.2 3.2-.8-.8 3.2-3.2L4 5.8l1.4-1.4 2.4.4 2-2Z"
              stroke="currentColor"
              stroke-linejoin="round"
              stroke-width="1.4"
            />
          </svg>
          置顶
        </span>
        <span class="atv-discussions-pinned-preview">{topics[0]?.title}</span>
        <span>{numberFormatter.format(topics.length)}</span>
        <IconChevron />
      </button>
      <div hidden={!open} id={listId}>
        {topics.map((topic) => (
          <DiscussionRow
            compact
            key={topic.id}
            onOpenTopic={onOpenTopic}
            pattern={undefined}
            topic={topic}
          />
        ))}
      </div>
    </section>
  );
};

const DrawerSkeleton = () => (
  <div aria-hidden="true">
    {[0, 1, 2, 3, 4, 5].map((row) => (
      <div class="atv-discussions-skeleton-row" key={row}>
        <div>
          <span class="atv-skeleton-block" />
          <span class="atv-skeleton-block" />
        </div>
        <span class="atv-skeleton-block" />
      </div>
    ))}
  </div>
);

const DrawerEmpty = ({
  kind,
  onAction,
  props,
}: {
  kind: "error" | "search" | "empty";
  onAction: () => void;
  props: DiscussionsDrawerProps;
}) => {
  if (kind === "error") {
    const sourceHref = props.sourceHref ?? props.groupHref;
    return (
      <div class="atv-comments-drawer-empty">
        <InfoIcon />
        <strong>讨论列表没有加载出来</strong>
        <p>豆瓣暂时没有响应，请稍后重试。</p>
        <div class="atv-discussions-empty-actions">
          <button
            class="atv-discussions-primary"
            onClick={onAction}
            type="button"
          >
            重新加载
          </button>
          {sourceHref ? (
            <a
              class="atv-comments-drawer-retry"
              href={sourceHref}
              rel="noreferrer"
              target="_blank"
            >
              打开原页
            </a>
          ) : null}
        </div>
      </div>
    );
  }
  return (
    <div class="atv-comments-drawer-empty">
      {kind === "search" ? <IconSearch /> : <IconCommentBubble />}
      <strong>{kind === "search" ? "没有匹配的讨论" : "还没有讨论"}</strong>
      {kind === "search" ? (
        <>
          <p>试试更换关键词，或清除当前筛选条件。</p>
          <button onClick={onAction} type="button">
            清除筛选
          </button>
        </>
      ) : (
        <DrawerCompose {...props} />
      )}
    </div>
  );
};

const DrawerTail = ({
  count,
  state,
  onAction,
  moreRef,
}: {
  count: number;
  state: DiscussionsDrawerProps["tail"];
  onAction: () => void;
  moreRef: RefObject<HTMLButtonElement | null>;
}) => {
  if (state === "done") {
    return count > 0 ? (
      <div class="atv-comments-drawer-tail">
        <span class="atv-comments-drawer-end">
          已显示 {numberFormatter.format(count)} 条讨论
        </span>
      </div>
    ) : null;
  }
  return (
    <div class="atv-comments-drawer-tail">
      {state === "loading" ? (
        <LoadingSpinner size="inline" />
      ) : (
        <button
          class="atv-comments-drawer-retry"
          onClick={onAction}
          ref={moreRef}
          type="button"
        >
          {state === "error" ? "重新加载" : "加载更多"}
        </button>
      )}
    </div>
  );
};

const drawerAnnouncement = (
  status: DiscussionsDrawerProps["status"],
  tail: DiscussionsDrawerProps["tail"],
  count: number
) => {
  if (status === "loading") {
    return "正在读取讨论";
  }
  if (status === "error") {
    return "讨论列表加载失败";
  }
  if (tail === "loading") {
    return "正在加载更多讨论";
  }
  if (tail === "error") {
    return "更多讨论加载失败";
  }
  return `已显示 ${numberFormatter.format(count)} 条讨论`;
};

const DrawerList = ({
  props,
  onReset,
  onRetry,
  sentinelRef,
}: {
  props: DiscussionsDrawerProps;
  onReset: () => void;
  onRetry: () => void;
  sentinelRef: RefObject<HTMLSpanElement | null>;
}) => {
  const { onOpenTopic, status, tail, topics } = props;
  if (status === "loading") {
    return props.showSkeleton === false ? (
      <div class="atv-comments-drawer-tail">
        <LoadingSpinner size="inline" />
      </div>
    ) : (
      <DrawerSkeleton />
    );
  }
  if (status === "error") {
    return <DrawerEmpty kind="error" onAction={onRetry} props={props} />;
  }
  const query = props.query.trim();
  const filtered =
    Boolean(query) || (props.mode === "forum" && props.filter !== "all");
  const pinned =
    props.mode === "group" && props.view === "recent" && !query
      ? topics.filter((topic) => topic.pinned)
      : [];
  const rows = pinned.length ? topics.filter((topic) => !topic.pinned) : topics;
  const terms = query
    .split(/\s+/u)
    .map((term) => term.replaceAll(regexSpecialChars, "\\$&"));
  const pattern = query ? new RegExp(`(${terms.join("|")})`, "iu") : undefined;
  const divider =
    props.mode === "group"
      ? groupDividers[props.view]
      : forumDividers[props.sort];
  const noResults = topics.length === 0;
  return (
    <>
      {pinned.length > 0 ? (
        <PinnedRack onOpenTopic={onOpenTopic} topics={pinned} />
      ) : null}
      {rows.length > 0 ? (
        <h3 class="atv-comments-drawer-month">{divider}</h3>
      ) : null}
      {rows.map((topic) => (
        <DiscussionRow
          key={topic.id}
          onOpenTopic={onOpenTopic}
          pattern={pattern}
          topic={topic}
        />
      ))}
      {noResults && tail === "done" ? (
        <DrawerEmpty
          kind={filtered ? "search" : "empty"}
          onAction={onReset}
          props={props}
        />
      ) : null}
      {noResults && tail === "more" && filtered ? (
        <p class="atv-discussions-no-matches">已加载的讨论中没有匹配结果</p>
      ) : null}
      <span
        aria-hidden="true"
        class="atv-comments-drawer-sentinel"
        ref={sentinelRef}
      />
    </>
  );
};

const DiscussionsDrawer = (props: DiscussionsDrawerProps) => {
  const {
    doc,
    onClose,
    onMore,
    onReset,
    onRetry,
    overlayContent,
    query,
    status,
    surfaceInert,
    tail,
    topics,
  } = props;
  const titleId = useId();
  const scrollRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLSpanElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const moreRef = useRef(onMore);
  const view = props.mode === "group" ? props.view : props.sort;
  const filter = props.mode === "forum" ? props.filter : undefined;
  const canAutoLoad =
    status === "ready" &&
    tail === "more" &&
    !surfaceInert &&
    (topics.length > 0 || (!query.trim() && (filter ?? "all") === "all"));

  useLayoutEffect(() => {
    moreRef.current = onMore;
  }, [onMore]);

  useLayoutEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [view, filter, query]);

  useLayoutEffect(() => {
    const scroll = scrollRef.current;
    const list = listRef.current;
    const fade = fadeRef.current;
    if (!(scroll && list && fade)) {
      return;
    }
    const update = () =>
      fade.toggleAttribute(
        "data-hidden",
        scroll.scrollTop + scroll.clientHeight >= scroll.scrollHeight - 12
      );
    const Observer = doc.defaultView?.ResizeObserver;
    const observer = Observer && new Observer(update);
    observer?.observe(scroll);
    observer?.observe(list);
    scroll.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer?.disconnect();
      scroll.removeEventListener("scroll", update);
    };
  }, [doc]);

  useEffect(() => {
    const root = scrollRef.current;
    const sentinel = sentinelRef.current;
    const Observer = doc.defaultView?.IntersectionObserver;
    if (!(canAutoLoad && root && sentinel && Observer)) {
      return;
    }
    let watching = true;
    const observer = new Observer(
      (entries) => {
        if (
          !watching ||
          doc.activeElement === moreButtonRef.current ||
          root.closest('[data-phase="closing"]') ||
          !entries.some(({ isIntersecting }) => isIntersecting)
        ) {
          return;
        }
        watching = false;
        observer.disconnect();
        moreRef.current();
      },
      { root, rootMargin: "0px 0px 280px" }
    );
    observer.observe(sentinel);
    return () => {
      watching = false;
      observer.disconnect();
    };
  }, [canAutoLoad, doc, filter, query, topics.length, view]);

  const actInList = (action: () => void) => {
    scrollRef.current?.focus({ preventScroll: true });
    action();
  };
  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className="atv-modal-overlay atv-comments-drawer-overlay"
      focusSurface
      id="atv-discussions-drawer"
      onClose={onClose}
      overlayContent={overlayContent}
      surfaceClassName="atv-comments-drawer atv-discussions-drawer"
      surfaceInert={Boolean(surfaceInert)}
      surfaceMotion="drawer"
    >
      <DrawerHeader {...props} titleId={titleId} />
      <div class="atv-comments-drawer-body">
        <section
          aria-label="讨论列表"
          class="atv-comments-drawer-scroll"
          ref={scrollRef}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keyboard users need to focus the scrolling region.
          tabIndex={0}
        >
          <output class="atv-sr-only">
            {drawerAnnouncement(status, tail, topics.length)}
          </output>
          <div class="atv-comments-drawer-list" ref={listRef}>
            <DrawerList
              onReset={() => actInList(onReset)}
              onRetry={() => actInList(onRetry)}
              props={props}
              sentinelRef={sentinelRef}
            />
            {status === "ready" ? (
              <DrawerTail
                count={topics.length}
                moreRef={moreButtonRef}
                onAction={() => actInList(tail === "error" ? onRetry : onMore)}
                state={tail}
              />
            ) : null}
          </div>
        </section>
        <div
          aria-hidden="true"
          class="atv-comments-drawer-fade"
          data-hidden=""
          ref={fadeRef}
        />
      </div>
    </ModalShell>
  );
};

export { DiscussionsDrawer };
export type { DiscussionsDrawerProps };
