/* eslint-disable complexity -- The disclosure keeps list, creator, and save states in one native details element. */
/* eslint-disable jsx-a11y/no-noninteractive-element-interactions -- Native details toggle and key events drive the disclosure. */
import { useId, useRef, useState } from "preact/hooks";

import { IconCheck, IconClose } from "@/shared/components/common/icons";
import {
  BusyButtonContent,
  LoadingSpinner,
} from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";

import { DoulistListCreator } from "./doulist-list-creator";
import { resolveDoulistMembership } from "./membership";
import {
  createRexxarDoulist,
  readRexxarDoulists,
  setRexxarCollection,
} from "./rexxar-doulist";
import type { RexxarDoulistItem } from "./rexxar-doulist";

const DoulistBookmark = ({ collected }: { collected: boolean }) => (
  <svg
    aria-hidden="true"
    fill={collected ? "currentColor" : "none"}
    height="16"
    viewBox="0 0 24 24"
    width="16"
  >
    <path
      d="M6 4h12v16l-6-4-6 4z"
      stroke="currentColor"
      stroke-linejoin="round"
      stroke-width="1.75"
    />
  </svg>
);

const DoulistCollections = ({
  apiPath,
  collected,
  count,
  onChange,
}: {
  apiPath: string;
  collected: boolean;
  count?: number;
  onChange: (collected: boolean) => void;
}) => {
  const titleId = useId();
  const trigger = useRef<HTMLElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  const [lists, setLists] = useState<RexxarDoulistItem[]>([]);
  const [nextStart, setNextStart] = useState<number | null>(0);
  const [loading, setLoading] = useState(false);
  const [listError, setListError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [reason, setReason] = useState("");
  const [saveError, setSaveError] = useState("");
  const selected = lists.find((list) => list.id === selectedId);
  const saveLabel = selected?.is_collected ? "移出豆列" : "确定";
  const summaryLabel = (() => {
    const base = collected ? "已收藏，管理豆列" : "收藏到豆列";
    return typeof count === "number" ? `${base}（${count}）` : base;
  })();

  const resetDraft = () => {
    setSelectedId("");
    setCreating(false);
    setReason("");
    setSaveError("");
  };

  const closePanel = () => {
    if (details.current) {
      // eslint-disable-next-line react/immutability -- Closing the native disclosure is how this panel dismisses.
      details.current.open = false;
      resetDraft();
      trigger.current?.focus();
    }
  };

  const loadLists = async () => {
    if (nextStart === null || loading) {
      return;
    }
    setLoading(true);
    setListError(false);
    try {
      const page = await readRexxarDoulists(apiPath, nextStart);
      setLists((current) => {
        const ids = new Set(current.map((list) => list.id));
        return [...current, ...page.lists.filter((list) => !ids.has(list.id))];
      });
      setNextStart(page.nextStart);
    } catch {
      setListError(true);
    }
    setLoading(false);
  };

  const createList = async (title: string, cover: File | null) => {
    setSaving(true);
    try {
      const list = await createRexxarDoulist(title, cover);
      setLists((current) => [
        list,
        ...current.filter(({ id }) => id !== list.id),
      ]);
      setSelectedId(list.id);
      setReason("");
      setCreating(false);
    } catch (error_) {
      setSaving(false);
      throw error_;
    }
    setSaving(false);
  };

  const saveSelection = async () => {
    if (!selected || saving) {
      return;
    }
    const isCollected = !selected.is_collected;
    const updateList = (value: boolean) => {
      setLists((current) =>
        current.map((list) =>
          list.id === selected.id ? { ...list, is_collected: value } : list
        )
      );
    };
    const nextCollected = resolveDoulistMembership(
      lists.map((list) =>
        list.id === selected.id ? isCollected : list.is_collected
      ),
      nextStart === null
    );
    setSaving(true);
    setSaveError("");
    onChange(nextCollected ?? collected);
    try {
      const confirmed = await setRexxarCollection(
        apiPath,
        selected,
        reason.trim()
      );
      if (typeof confirmed === "boolean") {
        onChange(confirmed);
      }
      updateList(isCollected);
      closePanel();
    } catch {
      onChange(collected);
      setSaveError("保存失败，请重试");
    }
    setSaving(false);
  };

  return (
    <details
      class="atv-discussion-collections"
      onKeyDown={(event) => {
        if (event.key === "Escape" && details.current?.open) {
          event.stopPropagation();
          if (!saving) {
            closePanel();
          }
        }
      }}
      onToggle={(event) => {
        if (event.currentTarget.open && nextStart === 0 && !listError) {
          return loadLists();
        }
        if (!event.currentTarget.open) {
          resetDraft();
        }
      }}
      ref={details}
    >
      <summary
        aria-label={summaryLabel}
        class={`atv-social-action${typeof count === "number" ? " atv-discussion-like" : ""}${collected ? " is-liked" : ""}`}
        onClick={(event) => {
          if (saving) {
            event.preventDefault();
          }
        }}
        ref={trigger}
        title={summaryLabel}
      >
        <DoulistBookmark collected={collected} />
        {typeof count === "number" ? (
          <span aria-hidden="true" class="atv-social-action-count">
            {count}
          </span>
        ) : null}
      </summary>
      <section
        aria-labelledby={titleId}
        class="atv-discussion-collection-panel"
      >
        <header class="atv-discussion-collection-heading">
          <span class="atv-discussion-collection-mark">
            <DoulistBookmark collected={collected} />
          </span>
          <h3 id={titleId}>{creating ? "新建豆列" : "收藏到豆列"}</h3>
          <button
            aria-label="关闭豆列面板"
            class="atv-discussion-collection-close"
            disabled={saving}
            onClick={closePanel}
            type="button"
          >
            <IconClose size={15} />
          </button>
        </header>
        <div class="atv-discussion-collection-body">
          {creating ? (
            <DoulistListCreator
              busy={saving}
              onCancel={() => setCreating(false)}
              onCreate={createList}
            />
          ) : (
            <>
              <button
                class="atv-discussion-collection-new"
                disabled={saving}
                onClick={() => setCreating(true)}
                type="button"
              >
                <span aria-hidden="true">+</span> 新建豆列
              </button>
              {lists.length ? (
                <ul>
                  {lists.map((list) => (
                    <li key={list.id}>
                      <button
                        aria-pressed={list.id === selectedId}
                        disabled={saving}
                        onClick={() => {
                          setSelectedId(list.id === selectedId ? "" : list.id);
                          setReason("");
                          setSaveError("");
                        }}
                        type="button"
                      >
                        {list.cover ? (
                          <SafeImage
                            alt=""
                            className="atv-discussion-collection-cover"
                            fallback={null}
                            src={list.cover}
                          />
                        ) : null}
                        <span class="atv-discussion-collection-title">
                          {list.title}
                        </span>
                        {list.is_collected ? (
                          <span class="atv-discussion-collection-saved">
                            已收藏
                          </span>
                        ) : null}
                        <span
                          aria-hidden="true"
                          class="atv-discussion-collection-check"
                        >
                          {list.id === selectedId ? <IconCheck /> : null}
                        </span>
                      </button>
                      {list.id === selectedId && !list.is_collected ? (
                        <textarea
                          aria-label="收藏理由（选填）"
                          class="atv-discussion-collection-input"
                          disabled={saving}
                          onInput={(event) =>
                            setReason(event.currentTarget.value)
                          }
                          placeholder="收藏理由（选填）"
                          rows={2}
                          value={reason}
                        />
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : null}
              {nextStart === null && !lists.length ? (
                <p class="atv-discussion-collection-empty">还没有可用的豆列</p>
              ) : null}
              {lists.length === 0 &&
              (loading || (nextStart === 0 && !listError)) ? (
                <div
                  aria-busy="true"
                  class="atv-discussion-collection-skeleton"
                >
                  <output class="atv-sr-only">正在加载豆列</output>
                  {[0, 1].map((row) => (
                    <div
                      aria-hidden="true"
                      class="atv-discussion-collection-skeleton-row"
                      key={row}
                    >
                      <span class="atv-skeleton-block atv-discussion-collection-skeleton-line" />
                      <span class="atv-skeleton-block atv-discussion-collection-skeleton-check" />
                    </div>
                  ))}
                </div>
              ) : null}
              {lists.length > 0 &&
              (loading || (nextStart === 0 && !listError)) ? (
                <output class="atv-discussion-collection-status">
                  <LoadingSpinner size="inline" />
                  <span class="atv-sr-only">正在加载更多豆列</span>
                </output>
              ) : null}
              {nextStart !== null &&
              !loading &&
              (listError || nextStart > 0) ? (
                <button
                  class="atv-discussion-collection-secondary"
                  disabled={saving}
                  onClick={loadLists}
                  type="button"
                >
                  {listError ? "加载失败，重试" : "加载更多豆列"}
                </button>
              ) : null}
              {saveError ? (
                <output class="atv-discussion-collection-error">
                  {saveError}
                </output>
              ) : null}
            </>
          )}
        </div>
        {creating ? null : (
          <footer class="atv-discussion-collection-buttons">
            <button
              class="atv-discussion-collection-secondary"
              disabled={saving}
              onClick={closePanel}
              type="button"
            >
              取消
            </button>
            <button
              aria-busy={saving}
              class="atv-discussion-collection-primary atv-busy-btn"
              disabled={!selected || saving}
              onClick={saveSelection}
              type="button"
            >
              <BusyButtonContent busy={saving} busyLabel="正在保存豆列收藏">
                {saveLabel}
              </BusyButtonContent>
            </button>
          </footer>
        )}
      </section>
    </details>
  );
};

export { DoulistBookmark, DoulistCollections };
