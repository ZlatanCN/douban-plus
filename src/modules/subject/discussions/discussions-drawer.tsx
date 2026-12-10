import { Fragment } from "preact";
import type { ComponentChildren, RefObject } from "preact";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "preact/hooks";

import type {
  DiscussionGroupFilters,
  DiscussionGroupInfo,
  DiscussionListTopic,
  DiscussionView,
} from "@/domains/subject-discussions";
import { DrawerSelect } from "@/shared/components/common/drawer-select";
import {
  IconChevron,
  IconClose,
  IconCommentBubble,
  IconPencil,
  IconSearch,
} from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";
import { isPlainPrimaryClick } from "@/shared/utils/click";

import {
  observeDrawerFade,
  observeDrawerPagination,
} from "../navigation/drawer-observers";
import { numberFormatter } from "../navigation/feedback-drawer-header";

type ForumSort = Extract<DiscussionView, "time" | "vote">;
type GroupView = Exclude<DiscussionView, ForumSort>;

type DiscussionsDrawerProps = {
  onClose: () => void;
  overlayContent?: ComponentChildren;
  surfaceInert?: boolean | undefined;
  query: string;
  scrollRef: RefObject<HTMLElement | null>;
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
  notice?: string | undefined;
  onCompose?: (() => void) | undefined;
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
      groupFilters?: DiscussionGroupFilters | undefined;
      groupHeaderPending?: boolean | undefined;
      groupActions: ComponentChildren;
      groupPrompt?: ComponentChildren;
      groupFeedback?: { text: string; error?: boolean } | undefined;
      tab: string;
      episode: string;
      onTabChange: (tab: string) => void;
      onEpisodeChange: (episode: string) => void;
    }
  | {
      mode: "forum";
      episode: string;
      episodes?: readonly { label: string; value: string }[] | undefined;
      onEpisodeChange: (episode: string) => void;
      sort: ForumSort;
      onSortChange: (sort: ForumSort) => void;
    }
);

const groupViews = [
  ["recent", "最近讨论"],
  ["hot", "最热讨论"],
  ["elite", "精华讨论"],
] as const;
const forumSorts = [
  ["vote", "最多回应"],
  ["time", "最新回应"],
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
    ? "atv-modal-icon-button atv-comments-drawer-write"
    : "atv-comments-drawer-retry atv-discussions-primary";
  const content = iconOnly ? <IconPencil /> : label;
  if (composeHref) {
    return (
      <a
        aria-label={label}
        class={className}
        href={composeHref}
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
  groupHeaderPending,
  groupActions,
  groupFeedback,
}: Pick<
  Extract<DiscussionsDrawerProps, { mode: "group" }>,
  | "group"
  | "groupHeaderPending"
  | "groupHref"
  | "groupActions"
  | "groupFeedback"
>) => {
  if (groupHeaderPending) {
    return (
      <div
        aria-hidden="true"
        class="atv-discussions-group atv-discussions-group-skeleton"
      >
        <div class="atv-discussions-group-identity">
          <span class="atv-discussions-group-icon atv-skeleton-block" />
          <div class="atv-discussions-group-meta">
            <span class="atv-skeleton-block" />
            <span class="atv-skeleton-block" />
          </div>
        </div>
      </div>
    );
  }
  const name = group?.name || "豆瓣小组";
  const [initial] = name;
  const memberLabel =
    group?.memberCount === undefined
      ? undefined
      : `${numberFormatter.format(group.memberCount)} 位成员`;
  const details = [memberLabel, group?.category].filter(Boolean).join(" · ");
  return (
    <div class="atv-discussions-group">
      <div class="atv-discussions-group-identity">
        <span aria-hidden="true" class="atv-discussions-group-icon">
          <SafeImage alt="" fallback={initial} src={group?.iconHref} />
        </span>
        <div class="atv-discussions-group-meta">
          <div class="atv-discussions-group-name">
            {groupHref ? <a href={groupHref}>{name}</a> : <span>{name}</span>}
            {group?.official ? (
              <span class="atv-discussions-official">官方</span>
            ) : null}
          </div>
          <small
            aria-live="polite"
            data-error={groupFeedback?.error ? "" : undefined}
          >
            {groupFeedback?.text ?? details}
          </small>
        </div>
      </div>
      {groupActions}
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

const GroupFilters = ({
  episode,
  groupFilters,
  groupHeaderPending,
  onEpisodeChange,
  onTabChange,
  tab,
}: Extract<DiscussionsDrawerProps, { mode: "group" }>) => {
  if (!groupFilters) {
    return groupHeaderPending ? (
      <div
        aria-hidden="true"
        class="atv-discussions-group-filters atv-discussions-filter-skeleton"
      >
        <span class="atv-skeleton-block" />
        <span class="atv-skeleton-block" />
      </div>
    ) : null;
  }
  const { categories, episodes } = groupFilters;
  return (
    <div class="atv-discussions-group-filters">
      {categories.length > 0 ? (
        <DrawerSelect
          active={Boolean(tab)}
          label="分类"
          onChange={onTabChange}
          value={tab}
        >
          {categories.map(({ label, value }) => (
            <option key={value} value={value}>
              {value ? label : "全部分类"}
            </option>
          ))}
        </DrawerSelect>
      ) : null}
      {episodes.length > 0 ? (
        <DrawerSelect
          active={Boolean(episode)}
          label="选集"
          onChange={onEpisodeChange}
          value={episode}
        >
          {episodes.map(({ label, options }) => {
            const entries = options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ));
            return label ? (
              <optgroup key={label} label={label}>
                {entries}
              </optgroup>
            ) : (
              entries
            );
          })}
        </DrawerSelect>
      ) : null}
    </div>
  );
};

const GroupToolbar = (
  props: Extract<DiscussionsDrawerProps, { mode: "group" }>
) => (
  <>
    {props.tab || props.episode ? null : (
      <DrawerOptions
        className="atv-comments-drawer-chips"
        label="小组讨论视图"
        onChange={props.onViewChange}
        options={groupViews}
        value={props.view}
      />
    )}
    {props.view === "recent" ? <GroupFilters {...props} /> : null}
  </>
);

const ForumToolbar = ({
  episode,
  episodes,
  onEpisodeChange,
  onSortChange,
  participants,
  sort,
}: Extract<DiscussionsDrawerProps, { mode: "forum" }>) => (
  <>
    <DrawerOptions
      className="atv-comments-drawer-chips"
      label="讨论排序"
      onChange={onSortChange}
      options={forumSorts}
      value={sort}
    />
    {episodes?.length || participants !== undefined ? (
      <div class="atv-discussions-forum-controls">
        {episodes?.length ? (
          <DrawerSelect
            active={Boolean(episode)}
            label="选集"
            onChange={onEpisodeChange}
            value={episode}
          >
            <option value="">全部集数</option>
            {episodes.map(({ label, value }) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </DrawerSelect>
        ) : null}
        {participants === undefined ? null : (
          <span class="atv-comments-drawer-total">
            {numberFormatter.format(participants)} 人参与
          </span>
        )}
      </div>
    ) : null}
  </>
);

const DrawerHeader = ({
  titleId,
  ...props
}: DiscussionsDrawerProps & { titleId: string }) => {
  const { group, mode, notice, onLogin, total } = props;
  const close = useModalClose();
  const [infoOpen, setInfoOpen] = useState(false);
  const infoId = useId();
  const infoLines = [...new Set([group?.intro, group?.rules].filter(Boolean))];
  const heading = mode === "group" ? "小组讨论" : "全部讨论";
  return (
    <header class="atv-comments-drawer-header">
      <div class="atv-comments-drawer-context">
        <h2 class="atv-comments-drawer-title" id={titleId}>
          {heading}
          {total === undefined ? null : (
            <span class="atv-comments-drawer-total">
              {numberFormatter.format(total)}
            </span>
          )}
        </h2>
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
      {mode === "group" ? props.groupPrompt : null}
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
      <div
        class="atv-comments-drawer-filters"
        data-group-recent={
          mode === "group" && props.view === "recent" ? "" : undefined
        }
      >
        {props.mode === "group" ? (
          <GroupToolbar {...props} />
        ) : (
          <ForumToolbar {...props} />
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
      data-topic-id={topic.id}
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

const discussionMonth = (
  topic: DiscussionListTopic | undefined,
  currentYear: number
) => {
  const date =
    /^(?:(?<year>\d{4})-)?(?<month>0[1-9]|1[0-2])-\d{2}(?:\s|$)/u.exec(
      topic?.lastReplyTime ?? ""
    )?.groups;
  return date
    ? `${date.year ?? currentYear}年${Number(date.month)}月`
    : undefined;
};

const DiscussionRows = ({ props }: { props: DiscussionsDrawerProps }) => {
  const { onOpenTopic, topics } = props;
  const query = props.query.trim();
  const pinned =
    props.mode === "group" && props.view === "recent" && !query
      ? topics.filter((topic) => topic.pinned)
      : [];
  const rows = pinned.length ? topics.filter((topic) => !topic.pinned) : topics;
  const terms = query
    .split(/\s+/u)
    .map((term) => term.replaceAll(regexSpecialChars, "\\$&"));
  const pattern = query ? new RegExp(`(${terms.join("|")})`, "iu") : undefined;
  const showMonths =
    props.mode === "group" ? props.view === "recent" : props.sort === "time";
  // oxlint-disable-next-line react/hook-use-state -- Native month/day labels use the year in which the drawer was opened.
  const [currentYear] = useState(() => new Date().getFullYear());
  return (
    <>
      {pinned.length > 0 ? (
        <PinnedRack onOpenTopic={onOpenTopic} topics={pinned} />
      ) : null}
      {rows.map((topic, index) => {
        const month = showMonths
          ? discussionMonth(topic, currentYear)
          : undefined;
        return (
          <Fragment key={topic.id}>
            {month &&
            month !== discussionMonth(rows[index - 1], currentYear) ? (
              <h3 class="atv-comments-drawer-month">{month}</h3>
            ) : null}
            <DiscussionRow
              onOpenTopic={onOpenTopic}
              pattern={pattern}
              topic={topic}
            />
          </Fragment>
        );
      })}
    </>
  );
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
  const { status, tail, topics } = props;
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
    Boolean(query) ||
    (props.mode === "group" && Boolean(props.tab || props.episode));
  const noResults = topics.length === 0;
  return (
    <>
      <DiscussionRows props={props} />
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
    onClose,
    onMore,
    onReset,
    onRetry,
    overlayContent,
    query,
    scrollRef,
    status,
    surfaceInert,
    tail,
    topics,
  } = props;
  const titleId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const fadeRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLSpanElement>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);
  const moreRef = useRef(onMore);
  const view = props.mode === "group" ? props.view : props.sort;
  const tab = props.mode === "group" ? props.tab : undefined;
  const episode = props.mode === "group" ? props.episode : undefined;
  const canAutoLoad =
    status === "ready" &&
    tail === "more" &&
    !surfaceInert &&
    (topics.length > 0 || !query.trim());

  useLayoutEffect(() => {
    moreRef.current = onMore;
  }, [onMore]);

  useLayoutEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
  }, [episode, query, scrollRef, tab, view]);

  useLayoutEffect(
    () =>
      observeDrawerFade(scrollRef.current, listRef.current, fadeRef.current),
    [scrollRef]
  );

  useEffect(() => {
    if (!canAutoLoad) {
      return;
    }
    return observeDrawerPagination(
      scrollRef.current,
      sentinelRef.current,
      () => moreRef.current(),
      moreButtonRef
    );
  }, [canAutoLoad, episode, query, scrollRef, tab, topics.length, view]);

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
