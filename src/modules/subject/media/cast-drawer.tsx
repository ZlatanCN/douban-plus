import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";

import {
  chineseLabel,
  creditPresentation,
  fetchSubjectCredits,
  nameHierarchy,
} from "@/domains/subject-credits";
import type { SubjectCelebrityGroup } from "@/domains/subject-credits";
import {
  IconChevron,
  IconClose,
  IconSearch,
} from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

type CastDrawerProps = {
  href: string;
  onClose: () => void;
};

type CastData =
  | { status: "loading" | "error" }
  | { status: "ready"; groups: SubjectCelebrityGroup[] };

const quickFilters = ["导演", "演员", "编剧"];
const normalize = (value: string) =>
  value.normalize("NFKC").toLowerCase().trim();

const prepareGroup = ({ credits, title }: SubjectCelebrityGroup) => ({
  name: chineseLabel(title),
  title,
  credits: credits.map(({ avatar, credit, href, name }, index) => {
    const displayCredit = creditPresentation(credit);
    return {
      avatar,
      href,
      key: `${href ?? name}-${index}`,
      name: nameHierarchy(name),
      role: displayCredit?.role ?? { original: null, primary: "" },
      search: normalize(`${name} ${credit ?? ""} ${title}`),
    };
  }),
});

type CastRowCredit = ReturnType<typeof prepareGroup>["credits"][number];

const CastRow = ({ credit }: { credit: CastRowCredit }) => {
  const { avatar, href, name, role } = credit;
  const content = (
    <>
      <SafeImage
        alt=""
        className="atv-cast-drawer-avatar"
        fallback={
          <span aria-hidden="true" class="atv-cast-drawer-avatar">
            {[...name.primary][0]}
          </span>
        }
        src={avatar}
      />
      <span class="atv-cast-drawer-name">
        <strong>{name.primary}</strong>
        {name.original ? <small>{name.original}</small> : null}
      </span>
      <span class="atv-cast-drawer-role">
        {role.primary ? (
          <bdi class="atv-cast-drawer-role-primary">{role.primary}</bdi>
        ) : null}
        {role.original ? (
          <bdi class="atv-cast-drawer-role-original">{role.original}</bdi>
        ) : null}
      </span>
    </>
  );
  return href ? (
    <a
      class="atv-cast-drawer-row"
      href={href}
      rel="noopener noreferrer"
      target="_blank"
    >
      {content}
      <IconChevron class="atv-cast-drawer-row-arrow" />
    </a>
  ) : (
    <div class="atv-cast-drawer-row">{content}</div>
  );
};

const CastSkeleton = () => (
  <div aria-hidden="true">
    {[1, 4].map((count) => (
      <div class="atv-cast-drawer-group" key={count}>
        <div class="atv-cast-drawer-group-heading">
          <span class="atv-skeleton-block atv-cast-drawer-skeleton-heading" />
        </div>
        {Array.from({ length: count }, (_, index) => (
          <div class="atv-cast-drawer-row is-skeleton" key={index}>
            <span class="atv-cast-drawer-avatar atv-skeleton-block" />
            <span class="atv-cast-drawer-name">
              <span class="atv-skeleton-block atv-cast-drawer-skeleton-main" />
              <span class="atv-skeleton-block atv-cast-drawer-skeleton-secondary" />
            </span>
            <span class="atv-cast-drawer-role">
              <span class="atv-skeleton-block atv-cast-drawer-skeleton-main" />
              <span class="atv-skeleton-block atv-cast-drawer-skeleton-secondary" />
            </span>
          </div>
        ))}
      </div>
    ))}
  </div>
);

const CastDrawerContent = ({
  href,
  titleId,
}: {
  href: string;
  titleId: string;
}) => {
  const close = useModalClose();
  const [data, setData] = useState<CastData>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [department, setDepartment] = useState("");
  const searchRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLElement>(null);
  const searchId = useId();

  useEffect(() => {
    const request = new AbortController();
    const load = async () => {
      try {
        const groups = await fetchSubjectCredits(href, request.signal);
        if (!request.signal.aborted) {
          setData({ groups, status: "ready" });
        }
      } catch {
        if (!request.signal.aborted) {
          setData({ status: "error" });
        }
      }
    };
    void load();
    return () => request.abort();
  }, [attempt, href]);

  const groups = useMemo(
    () => (data.status === "ready" ? data.groups.map(prepareGroup) : []),
    [data]
  );
  const moreDepartments = [...new Set(groups.map(({ name }) => name))].filter(
    (name) => !quickFilters.includes(name)
  );
  const words = normalize(query).split(/\s+/u).filter(Boolean);
  const matches = groups
    .filter(({ name }) => !department || department === name)
    .map((group) => ({
      ...group,
      credits: words.length
        ? group.credits.filter(({ search }) =>
            words.every((word) => search.includes(word))
          )
        : group.credits,
    }))
    .filter(({ credits }) => credits.length > 0);
  const count = matches.reduce((sum, { credits }) => sum + credits.length, 0);
  const total = groups.reduce((sum, { credits }) => sum + credits.length, 0);
  const loading = data.status === "loading";
  const ready = data.status === "ready";
  const showResultCount = ready && words.length > 0;
  let status = loading ? "正在读取演职员名单" : "";
  if (ready) {
    status = `找到 ${count} 条演职员记录`;
  }

  const scrollToStart = () => scrollRef.current?.scrollTo({ top: 0 });
  const changeQuery = (value: string) => {
    setQuery(value);
    scrollToStart();
  };
  const changeDepartment = (value: string) => {
    setDepartment(value);
    scrollToStart();
  };
  const clearQuery = () => {
    changeQuery("");
    searchRef.current?.focus({ preventScroll: true });
  };
  const reset = () => {
    setDepartment("");
    clearQuery();
  };
  const retry = () => {
    scrollRef.current?.focus({ preventScroll: true });
    scrollToStart();
    setData({ status: "loading" });
    setAttempt((current) => current + 1);
  };

  return (
    <>
      <header class="atv-cast-drawer-header">
        <div class="atv-cast-drawer-context">
          <h2 class="atv-cast-drawer-title" id={titleId}>
            全部演职员
            {ready ? <span class="atv-cast-drawer-total">{total}</span> : null}
          </h2>
          <ModalCloseButton
            ariaLabel="关闭演职员抽屉"
            autoFocus
            className="atv-cast-drawer-close"
            onClick={close}
            size={18}
          />
        </div>
        <div class="atv-cast-drawer-search">
          <IconSearch />
          <label class="atv-sr-only" htmlFor={searchId}>
            搜索姓名或角色
          </label>
          <input
            autocomplete="off"
            disabled={!ready}
            id={searchId}
            onInput={(event) => changeQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && event.isComposing) {
                event.stopPropagation();
              }
            }}
            placeholder="搜索姓名或角色"
            ref={searchRef}
            spellcheck={false}
            type="search"
            value={query}
          />
          {ready && query ? (
            <button
              aria-label="清空搜索"
              class="atv-cast-drawer-clear"
              onClick={clearQuery}
              type="button"
            >
              <IconClose aria-hidden="true" size={19} />
            </button>
          ) : null}
        </div>
        <fieldset class="atv-cast-drawer-filters">
          <legend class="atv-sr-only">部门筛选</legend>
          <div class="atv-cast-drawer-quick-filters">
            {["", ...quickFilters].map((name) => (
              <button
                aria-pressed={department === name}
                class="atv-cast-drawer-filter"
                disabled={!ready}
                key={name}
                onClick={() => changeDepartment(name)}
                type="button"
              >
                {name || "全部"}
              </button>
            ))}
          </div>
          <div class="atv-cast-drawer-department">
            <select
              aria-label="选择其他部门"
              data-active={
                moreDepartments.includes(department) ? "" : undefined
              }
              disabled={!ready || !moreDepartments.length}
              onChange={(event) => changeDepartment(event.currentTarget.value)}
              value={moreDepartments.includes(department) ? department : ""}
            >
              <option value="">更多部门</option>
              {moreDepartments.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <IconChevron />
          </div>
        </fieldset>
      </header>
      <section
        aria-label="演职员名单"
        class="atv-cast-drawer-scroll"
        ref={scrollRef}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Keep the results scrollable with the keyboard even when rows have no links.
        tabIndex={0}
      >
        <output
          class={showResultCount ? "atv-cast-drawer-status" : "atv-sr-only"}
        >
          {status}
        </output>
        <div aria-busy={loading}>
          {loading ? <CastSkeleton /> : null}
          {data.status === "error" ? (
            <div class="atv-cast-drawer-empty">
              <strong role="alert">无法获取演职员名单</strong>
              <button onClick={retry} type="button">
                重试
              </button>
            </div>
          ) : null}
          {ready && count === 0 ? (
            <div class="atv-cast-drawer-empty">
              <strong>{total ? "没有匹配的演职员" : "暂无演职员信息"}</strong>
              {total ? (
                <>
                  <p>试试其他姓名、角色，或切换部门。</p>
                  <button onClick={reset} type="button">
                    清除筛选
                  </button>
                </>
              ) : null}
            </div>
          ) : null}
          {matches.map(({ name, title, credits }) => (
            <section class="atv-cast-drawer-group" key={title}>
              <header class="atv-cast-drawer-group-heading">
                <h3>{name}</h3>
                <span>{credits.length} 人</span>
              </header>
              {credits.map((credit) => (
                <CastRow credit={credit} key={credit.key} />
              ))}
            </section>
          ))}
        </div>
      </section>
    </>
  );
};

const CastDrawer = ({ href, onClose }: CastDrawerProps) => {
  const titleId = useId();
  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className="atv-modal-overlay atv-cast-drawer-overlay"
      id="atv-cast-drawer"
      onClose={onClose}
      surfaceClassName="atv-cast-drawer"
      surfaceMotion="drawer"
    >
      <CastDrawerContent href={href} key={href} titleId={titleId} />
    </ModalShell>
  );
};

export { CastDrawer };
