import { useEffect, useId, useMemo, useState } from "preact/hooks";

import type { NativeDoulistItem } from "@/domains/doulist";
import {
  createNativeDoulist,
  NativeDoulistLoginRequiredError,
  setNativeDoulistCollection,
  useNativeDoulists,
} from "@/domains/doulist";
import {
  IconAlertCircle,
  IconCheck,
  IconLock,
  IconPlus,
  IconSearch,
} from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import { IconDoulistAction } from "@/shared/components/common/social-icons";
import { ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

import { SUBJECT_DOULIST_KIND } from "./subject-share-api";
import { SubjectSocialHeader } from "./subject-social-header";

type DoulistSavedSummary = {
  collected: boolean;
  count: number;
};

type SubjectDoulistModalProps = {
  meta: string;
  onClose: () => void;
  onLoadedSummary?: (summary: DoulistSavedSummary) => void;
  onLoginRequired: (action: string) => void;
  onNotify: (message: string, isError?: boolean) => void;
  onSaved: (summary: DoulistSavedSummary) => void;
  poster: string | null;
  subjectId: string;
  title: string;
};

const DoulistLoadingSkeleton = () => (
  <>
    <div aria-hidden="true" class="atv-subject-doulist-toolbar">
      <span class="atv-skeleton-block atv-subject-doulist-skel-search" />
      <span class="atv-skeleton-block atv-subject-doulist-skel-add" />
    </div>
    <div aria-busy="true" class="atv-subject-doulist-skeleton">
      <output class="atv-sr-only">正在加载片单列表</output>
      <span class="atv-skeleton-block atv-subject-doulist-skel-row" />
      <span class="atv-skeleton-block atv-subject-doulist-skel-row" />
      <span class="atv-skeleton-block atv-subject-doulist-skel-row" />
    </div>
  </>
);

const DoulistRowBadge = ({
  checked,
  readOnly,
}: {
  checked: boolean;
  readOnly: boolean;
}) => {
  if (readOnly) {
    return <span class="atv-doulist-badge">只读</span>;
  }
  if (checked) {
    return <span class="atv-doulist-badge is-collected">已收录</span>;
  }
  return null;
};

const DoulistRowButton = ({
  checked,
  disabled,
  onToggle,
  row,
}: {
  checked: boolean;
  disabled: boolean;
  onToggle: () => void;
  row: NativeDoulistItem;
}) => (
  <li>
    <button
      aria-pressed={checked}
      class={`atv-doulist-row${checked ? " is-selected" : ""}`}
      disabled={disabled || row.readOnly}
      onClick={onToggle}
      type="button"
    >
      <span aria-hidden="true" class="atv-doulist-check">
        <IconCheck width={12} height={12} />
      </span>
      <span class="atv-doulist-row-copy">
        <span class="atv-doulist-row-name">
          <span>{row.name}</span>
          {row.private ? <IconLock /> : null}
        </span>
        {row.count ? (
          <span class="atv-doulist-row-meta">{row.count}</span>
        ) : null}
      </span>
      <DoulistRowBadge checked={checked} readOnly={row.readOnly} />
    </button>
  </li>
);

const DoulistCreateFields = ({
  draftName,
  draftPrivate,
  onNameInput,
  onPrivateChange,
}: {
  draftName: string;
  draftPrivate: boolean;
  onNameInput: (value: string) => void;
  onPrivateChange: (checked: boolean) => void;
}) => (
  <>
    <div>
      <div class="atv-subject-field-label">
        <label htmlFor="atv-dl-new-title">片单名称</label>
        <span>必填</span>
      </div>
      <input
        autoFocus
        class="atv-subject-text-input"
        id="atv-dl-new-title"
        maxLength={40}
        onInput={(event) => onNameInput(event.currentTarget.value)}
        placeholder="给片单起个名字，如：年度必看科幻"
        type="text"
        value={draftName}
      />
    </div>
    <label class="atv-subject-checkbox-row">
      <input
        checked={draftPrivate}
        onChange={(event) => onPrivateChange(event.currentTarget.checked)}
        type="checkbox"
      />
      仅自己可见（私密片单）
    </label>
  </>
);

type DoulistBrowserBodyProps = {
  busy: boolean;
  isSelected: (row: NativeDoulistItem) => boolean;
  load: (offset: number) => void;
  next: number | null;
  note: string;
  onNoteInput: (value: string) => void;
  onSearchInput: (value: string) => void;
  onStartCreate: () => void;
  onToggleRow: (row: NativeDoulistItem) => void;
  query: string;
  rows: NativeDoulistItem[];
  search: string;
  start: number;
  status: "error" | "loading" | "ready";
};

const DoulistBrowserBody = ({
  busy,
  isSelected,
  load,
  next,
  note,
  onNoteInput,
  onSearchInput,
  onStartCreate,
  onToggleRow,
  query,
  rows,
  search,
  start,
  status,
}: DoulistBrowserBodyProps) => {
  if (status === "loading" && !rows.length) {
    return <DoulistLoadingSkeleton />;
  }
  if (status === "error" && !rows.length) {
    return (
      <div class="atv-subject-state-box is-error" role="alert">
        <span class="atv-subject-state-icon">
          <IconAlertCircle width={20} height={20} />
        </span>
        <strong class="atv-subject-state-title">无法获取片单列表</strong>
        <p class="atv-subject-state-desc">
          豆瓣暂时未能响应请求，请检查网络或登录状态后重试。
        </p>
        <button
          class="atv-subject-modal-btn is-ghost"
          onClick={() => load(start)}
          type="button"
        >
          重新加载
        </button>
      </div>
    );
  }

  return (
    <>
      <div class="atv-subject-doulist-toolbar">
        <label class="atv-subject-doulist-search">
          <IconSearch width={15} height={15} />
          <input
            aria-label="搜索片单"
            maxLength={40}
            onInput={(event) => onSearchInput(event.currentTarget.value)}
            placeholder="搜索我的片单…"
            type="search"
            value={search}
          />
        </label>
        <button
          aria-label="新建片单"
          class="atv-subject-doulist-add"
          disabled={busy}
          onClick={onStartCreate}
          title="新建片单"
          type="button"
        >
          <IconPlus />
        </button>
      </div>
      {rows.length ? (
        <ul class="atv-doulist-list">
          {rows.map((row) => (
            <DoulistRowButton
              checked={isSelected(row)}
              disabled={busy}
              key={row.id}
              onToggle={() => onToggleRow(row)}
              row={row}
            />
          ))}
        </ul>
      ) : (
        <div class="atv-subject-state-box">
          <span class="atv-subject-state-icon">
            <IconDoulistAction />
          </span>
          <strong class="atv-subject-state-title">
            {query ? "没有匹配的片单" : "还没有可用的片单"}
          </strong>
          <p class="atv-subject-state-desc">
            {query
              ? "换个关键词试试，或直接新建一个片单。"
              : "创建一个片单来归类喜欢的电影和剧集，支持设为公开或私密。"}
          </p>
          <button
            class="atv-subject-modal-btn is-primary"
            onClick={onStartCreate}
            type="button"
          >
            新建片单
          </button>
        </div>
      )}
      {status === "error" ? (
        <div class="atv-subject-inline-error" role="alert">
          加载更多片单失败，请重试。
          <button
            class="atv-subject-modal-btn is-ghost"
            disabled={busy}
            onClick={() => load(start)}
            type="button"
          >
            重试
          </button>
        </div>
      ) : null}
      {next === null || status === "error" ? null : (
        <button
          aria-busy={status === "loading"}
          class="atv-subject-modal-btn is-ghost is-block atv-busy-btn"
          disabled={status === "loading" || busy}
          onClick={() => load(next)}
          type="button"
        >
          <BusyButtonContent
            busy={status === "loading"}
            busyLabel="正在加载更多片单"
          >
            加载更多片单
          </BusyButtonContent>
        </button>
      )}
      <div>
        <div class="atv-subject-field-label">
          <label htmlFor="atv-dl-note">推荐语</label>
          <span>选填</span>
        </div>
        <textarea
          class="atv-subject-textarea"
          disabled={busy}
          id="atv-dl-note"
          maxLength={200}
          onInput={(event) => onNoteInput(event.currentTarget.value)}
          placeholder="记下为什么把它收入片单…"
          rows={2}
          value={note}
        />
      </div>
    </>
  );
};

const applyDoulistMutations = async (
  mutations: readonly { collect: boolean; row: NativeDoulistItem }[],
  subjectId: string,
  comment: string
): Promise<{ applied: Record<string, boolean>; error?: unknown }> => {
  const results = await Promise.allSettled(
    mutations.map(async (mutation) => {
      await setNativeDoulistCollection({
        collect: mutation.collect,
        comment,
        id: subjectId,
        listId: mutation.row.id,
        tkind: SUBJECT_DOULIST_KIND,
      });
      return mutation;
    })
  );

  const applied: Record<string, boolean> = {};
  let firstError: unknown;
  for (const result of results) {
    if (result.status === "fulfilled") {
      applied[result.value.row.id] = result.value.collect;
    } else if (firstError === undefined) {
      firstError = result.reason;
    }
  }
  return firstError === undefined
    ? { applied }
    : { applied, error: firstError };
};

type DoulistModalContentProps = Omit<SubjectDoulistModalProps, "onClose"> & {
  busy: boolean;
  creating: boolean;
  errorMessage: string;
  onSetBusy: (busy: boolean) => void;
  onSetCreating: (next: boolean) => void;
  onSetErrorMessage: (message: string) => void;
  titleId: string;
};

const DoulistModalContent = ({
  busy,
  creating,
  errorMessage,
  meta,
  onLoadedSummary,
  onLoginRequired,
  onNotify,
  onSaved,
  onSetBusy,
  onSetCreating,
  onSetErrorMessage,
  poster,
  subjectId,
  title,
  titleId,
}: DoulistModalContentProps) => {
  const close = useModalClose();
  const [search, setSearch] = useState("");
  const [created, setCreated] = useState<NativeDoulistItem[]>([]);
  const [browsed, setBrowsed] = useState<NativeDoulistItem[]>([]);
  const [savedOverrides, setSavedOverrides] = useState<Record<string, boolean>>(
    {}
  );
  const [draftOverrides, setDraftOverrides] = useState<Record<string, boolean>>(
    {}
  );
  const [originalReason, setOriginalReason] = useState("");
  const [reason, setReason] = useState<string>();
  const [draftName, setDraftName] = useState("");
  const [draftPrivate, setDraftPrivate] = useState(false);

  const query = search.trim();
  const { active, error, load, start, status } = useNativeDoulists({
    id: subjectId,
    query,
    tkind: SUBJECT_DOULIST_KIND,
  });

  useEffect(() => {
    if (error instanceof NativeDoulistLoginRequiredError) {
      onLoginRequired("添加到片单");
    }
  }, [error, onLoginRequired]);

  const [hasLoadedBrowse, setHasLoadedBrowse] = useState(false);

  useEffect(() => {
    if (query || !active) {
      return;
    }
    setHasLoadedBrowse(true);
    setBrowsed((previous) => [
      ...new Map(
        [...previous, ...active.rows].map((row) => [row.id, row])
      ).values(),
    ]);
    if (active.comment !== undefined) {
      setOriginalReason(active.comment);
    }
  }, [active, query]);

  useEffect(() => {
    if (!hasLoadedBrowse) {
      return;
    }
    const collectedCount = browsed.filter(
      (row) => savedOverrides[row.id] ?? row.collected ?? false
    ).length;
    onLoadedSummary?.({
      collected: collectedCount > 0,
      count: collectedCount,
    });
  }, [browsed, hasLoadedBrowse, onLoadedSummary, savedOverrides]);

  const rows = useMemo(
    () => [
      ...new Map(
        [...(active?.rows ?? []), ...(query ? [] : created)].map((row) => [
          row.id,
          row,
        ])
      ).values(),
    ],
    [active?.rows, created, query]
  );

  const knownRows = useMemo(
    () => [
      ...new Map(
        [...browsed, ...rows, ...created].map((row) => [row.id, row])
      ).values(),
    ],
    [browsed, created, rows]
  );

  const resolvedStateFor = (
    row: NativeDoulistItem,
    overrides: Record<string, boolean>
  ): boolean =>
    overrides[row.id] ??
    browsed.find((item) => item.id === row.id)?.collected ??
    row.collected ??
    false;

  const isSelected = (row: NativeDoulistItem): boolean =>
    draftOverrides[row.id] ?? resolvedStateFor(row, savedOverrides);

  const selectedCount = knownRows.filter((row) => isSelected(row)).length;
  const note = reason ?? originalReason;

  const updateSearch = (value: string) => {
    if (value.trim() !== query) {
      load(0);
    }
    setSearch(value);
  };

  const handleToggleRow = (row: NativeDoulistItem) => {
    onSetErrorMessage("");
    const current = isSelected(row);
    setDraftOverrides((previous) => ({ ...previous, [row.id]: !current }));
  };

  const handleCreateSubmit = async () => {
    const trimmed = draftName.trim();
    if (!trimmed || busy) {
      return;
    }
    onSetBusy(true);
    onSetErrorMessage("");
    try {
      const list = await createNativeDoulist(trimmed, draftPrivate);
      setCreated((previous) => [list, ...previous]);
      setDraftOverrides((previous) => ({ ...previous, [list.id]: true }));
      updateSearch("");
      setDraftName("");
      setDraftPrivate(false);
      onSetCreating(false);
      onNotify(`已创建片单「${list.name}」`);
    } catch (error_) {
      if (error_ instanceof NativeDoulistLoginRequiredError) {
        onLoginRequired("新建片单");
      } else {
        onSetErrorMessage("创建片单失败，请重试");
      }
    }
    onSetBusy(false);
  };

  const handleSave = async () => {
    if (busy) {
      return;
    }
    const toggleMutations = knownRows
      .filter(
        (row) =>
          !row.readOnly &&
          isSelected(row) !== resolvedStateFor(row, savedOverrides)
      )
      .map((row) => ({ collect: isSelected(row), row }));
    const noteModified = reason !== undefined && reason !== originalReason;
    const noteMutations =
      toggleMutations.length === 0 && noteModified
        ? knownRows
            .filter((row) => !row.readOnly && isSelected(row))
            .map((row) => ({ collect: true, row }))
        : [];
    const mutations =
      toggleMutations.length > 0 ? toggleMutations : noteMutations;

    if (!mutations.length) {
      close();
      return;
    }

    onSetBusy(true);
    onSetErrorMessage("");
    const outcome = await applyDoulistMutations(
      mutations,
      subjectId,
      note.trim()
    );
    const nextSaved = { ...savedOverrides, ...outcome.applied };
    if (Object.keys(outcome.applied).length > 0) {
      setSavedOverrides(nextSaved);
    }
    if (outcome.error !== undefined) {
      if (outcome.error instanceof NativeDoulistLoginRequiredError) {
        onLoginRequired("保存到片单");
      } else {
        onSetErrorMessage("保存片单收录失败，请稍后重试");
      }
      onSetBusy(false);
      return;
    }

    setDraftOverrides({});
    setOriginalReason(note);
    setReason(undefined);
    const finalCount = knownRows.filter((row) =>
      resolvedStateFor(row, nextSaved)
    ).length;
    onSaved({ collected: finalCount > 0, count: finalCount });
    if (toggleMutations.length === 0 && noteMutations.length > 0) {
      onNotify("已更新片单推荐语");
    } else {
      onNotify(
        finalCount > 0
          ? `已同步片单收录（${finalCount} 个片单）`
          : "已从选中片单移出"
      );
    }
    onSetBusy(false);
    close();
  };

  return (
    <>
      <div class="atv-subject-sheet-handle" />
      <SubjectSocialHeader
        closeDisabled={busy}
        closeLabel="关闭片单弹窗"
        meta={meta}
        onClose={close}
        poster={poster}
        title={creating ? "新建片单" : "添加到片单"}
        titleId={titleId}
        workTitle={title}
      />
      <div class="atv-subject-social-body">
        {creating ? (
          <DoulistCreateFields
            draftName={draftName}
            draftPrivate={draftPrivate}
            onNameInput={setDraftName}
            onPrivateChange={setDraftPrivate}
          />
        ) : (
          <DoulistBrowserBody
            busy={busy}
            isSelected={isSelected}
            load={load}
            next={active?.next ?? null}
            note={note}
            onNoteInput={setReason}
            onSearchInput={updateSearch}
            onStartCreate={() => {
              onSetErrorMessage("");
              onSetCreating(true);
            }}
            onToggleRow={handleToggleRow}
            query={query}
            rows={rows}
            search={search}
            start={start}
            status={status}
          />
        )}
        {errorMessage ? (
          <div class="atv-subject-inline-error" role="alert">
            {errorMessage}
          </div>
        ) : null}
      </div>
      <footer class="atv-subject-social-footer">
        {creating ? (
          <button
            class="atv-subject-modal-btn is-ghost"
            disabled={busy}
            onClick={() => {
              onSetErrorMessage("");
              onSetCreating(false);
            }}
            type="button"
          >
            返回列表
          </button>
        ) : (
          <span class="atv-subject-doulist-summary">
            已选 {selectedCount} 个片单
          </span>
        )}
        <div class="atv-subject-social-footer-actions">
          {creating ? (
            <button
              aria-busy={busy}
              class="atv-subject-modal-btn is-primary atv-busy-btn"
              data-submit-create="true"
              disabled={busy || !draftName.trim()}
              onClick={() => {
                handleCreateSubmit();
              }}
              type="button"
            >
              <BusyButtonContent busy={busy} busyLabel="正在创建片单">
                创建片单
              </BusyButtonContent>
            </button>
          ) : (
            <>
              <button
                class="atv-subject-modal-btn is-ghost"
                disabled={busy}
                onClick={close}
                type="button"
              >
                取消
              </button>
              <button
                aria-busy={busy}
                class="atv-subject-modal-btn is-primary atv-busy-btn"
                data-submit-save="true"
                disabled={busy || (status === "loading" && !rows.length)}
                onClick={() => {
                  handleSave();
                }}
                type="button"
              >
                <BusyButtonContent busy={busy} busyLabel="正在保存片单收录">
                  完成
                </BusyButtonContent>
              </button>
            </>
          )}
        </div>
      </footer>
    </>
  );
};

const SubjectDoulistModal = ({
  onClose,
  ...rest
}: SubjectDoulistModalProps) => {
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className="atv-modal-overlay atv-subject-social-overlay"
      focusSurface
      id="atv-subject-doulist-modal"
      onClose={onClose}
      onEscape={() => {
        if (busy) {
          return true;
        }
        if (!creating) {
          return false;
        }
        setErrorMessage("");
        setCreating(false);
        return true;
      }}
      preventClose={busy}
      surfaceClassName="atv-modal atv-subject-social-surface"
    >
      <DoulistModalContent
        {...rest}
        busy={busy}
        creating={creating}
        errorMessage={errorMessage}
        onSetBusy={setBusy}
        onSetCreating={setCreating}
        onSetErrorMessage={setErrorMessage}
        titleId={titleId}
      />
    </ModalShell>
  );
};

export { SubjectDoulistModal };
export type { DoulistSavedSummary };
