import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";

import { DoulistListCreator } from "@/domains/doulist/doulist-list-creator";
import {
  IconChevronDown,
  IconSliders,
} from "@/domains/review-compose/studio-icons";
import { OriginalStatement } from "@/domains/review-compose/studio-popovers";
import {
  createDiscussionAnthology,
  deleteDiscussionAnthology,
} from "@/domains/subject-discussions/anthology-api";
import type { DiscussionComposeSession } from "@/domains/subject-discussions/compose-api";
import {
  DISCUSSION_EXPLANATION_OPTIONS,
  listDiscussionAnthologies,
  searchDiscussionHashtags,
} from "@/domains/subject-discussions/compose-options";
import { IconClose } from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";

import type { DiscussionDraft } from "./discussion-drafts";
import { HobbitPicker } from "./hobbit-picker";
import {
  LibraryHeader,
  LibraryRow,
  LibraryConfirm,
  LibraryState,
} from "./studio-library";
import { useOptionPanel } from "./use-option-panel";

type OptionsProps = {
  session: DiscussionComposeSession;
  userId: string;
  doc: DiscussionDraft;
  onChange: (change: Partial<DiscussionDraft>) => void;
};

const DiscussionTarget = ({ session, doc, onChange }: OptionsProps) => {
  const forum = session.kind === "forum";
  const hasEpisodes = session.episodes.length > 0;
  if (!(forum || hasEpisodes || session.tabs.length)) {
    return null;
  }
  return (
    <div class="atv-dc-context-bar">
      {forum && (
        <span class="atv-dc-context-chip">
          {hasEpisodes ? "关联剧集" : "关联作品"}
          <strong>《{session.title}》</strong>
        </span>
      )}
      {session.tabs.length > 0 && (
        <fieldset aria-label="选择小组分区" class="atv-dc-partition-group">
          {session.tabs.map(({ id, label }) => (
            <button
              aria-pressed={doc.tab === id}
              class="atv-dc-pill-opt"
              key={id}
              onClick={() => onChange({ tab: doc.tab === id ? "" : id })}
              type="button"
            >
              {label}
            </button>
          ))}
        </fieldset>
      )}
      {hasEpisodes && (
        <label class="atv-dc-episode">
          <select
            aria-label={forum ? "选择讨论范围（整部剧或分集）" : "关联分集"}
            class="atv-dc-select"
            onChange={(event) =>
              onChange({ episode: event.currentTarget.value })
            }
            value={doc.episode}
          >
            <option value="">{forum ? "整部剧" : "不关联分集"}</option>
            {session.episodes.map(({ id, label, season }) => (
              <option key={id} value={id}>
                {season ? `${season} ${label}` : label}
              </option>
            ))}
          </select>
          <IconChevronDown size={12} />
        </label>
      )}
    </div>
  );
};

// ModalShell may consume Escape before it reaches the focused control.
const dismissDiscussionOptions = (root: ParentNode | null): boolean => {
  const active = root?.querySelector("[data-discussion-option-open]");
  if (!active) {
    return false;
  }
  active.dispatchEvent(new Event("cancel"));
  return true;
};

const OptionIcon = ({ folder = false }: { folder?: boolean }) => (
  <svg
    aria-hidden="true"
    fill="none"
    height="13"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.5"
    viewBox="0 0 16 16"
    width="13"
  >
    <path
      d={
        folder
          ? "M2 4.5A1.5 1.5 0 0 1 3.5 3h3L8 4.5h4.5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5Z"
          : "M6.2 2.8 4.8 13.2M11.2 2.8 9.8 13.2M2.8 6h10.8M2.4 10h10.8"
      }
    />
  </svg>
);

const TagPicker = ({ session, doc, onChange }: OptionsProps) => {
  const { panel, open, setOpen, close, trigger } = useOptionPanel(true);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [names, setNames] = useState<string[]>([]);
  const query = text.replaceAll("#", "").trim();
  const listId = useId();
  const [index, setIndex] = useState(-1);
  useLayoutEffect(() => {
    if (index >= 0) {
      panel.ref.current
        ?.querySelector('[aria-selected="true"]')
        ?.scrollIntoView({ block: "nearest" });
    }
  }, [index, panel.ref]);
  useLayoutEffect(() => {
    if (open) {
      input.current?.focus();
    } else {
      setText("");
    }
  }, [open]);
  useLayoutEffect(() => {
    setNames([]);
    setIndex(-1);
    if (!(open && query)) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const { items } = await searchDiscussionHashtags(
          { ck: session.ck, text: query },
          controller.signal
        );
        if (!controller.signal.aborted) {
          setNames([...new Set(items.map((item) => item.name))]);
        }
      } catch {
        // Suggestions are optional. Enter still accepts custom topics offline.
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, session.ck]);
  const suggestions = names.filter((name) => !doc.tags.includes(name));
  const add = (name: string) => {
    if (name && !doc.tags.includes(name)) {
      onChange({ tags: [...doc.tags, name] });
    }
  };
  const pick = (name: string) => {
    add(name);
    close();
  };
  return (
    <div {...panel} class="atv-dc-picker">
      {open ? (
        <input
          aria-activedescendant={
            suggestions[index] ? `${listId}-${index}` : undefined
          }
          aria-autocomplete="list"
          aria-controls={suggestions.length ? listId : undefined}
          aria-expanded={suggestions.length > 0}
          aria-label="添加话题"
          role="combobox"
          autocomplete="off"
          class="atv-dc-tag-input"
          maxLength={20}
          onBlur={() => {
            add(query);
            setOpen(false);
          }}
          onInput={(event) => setText(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.isComposing) {
              return;
            }
            if (event.key === "Enter") {
              event.preventDefault();
              pick(suggestions[index] ?? query);
            } else if (
              suggestions.length &&
              ["ArrowDown", "ArrowUp"].includes(event.key)
            ) {
              event.preventDefault();
              const step = event.key === "ArrowDown" ? 1 : -1;
              setIndex(
                index < 0 && step < 0
                  ? suggestions.length - 1
                  : (index + step + suggestions.length) % suggestions.length
              );
            }
          }}
          placeholder="输入话题后回车…"
          ref={input}
          value={text}
        />
      ) : (
        <button
          class="atv-dc-tag-trigger"
          onClick={() => setOpen(true)}
          ref={trigger}
          type="button"
        >
          <OptionIcon />
          添加话题
        </button>
      )}
      {open && suggestions.length > 0 && (
        <div
          aria-label="建议话题"
          class="atv-rc-popover atv-dc-options"
          id={listId}
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The editable combobox keeps focus while its popup is open.
          role="listbox"
        >
          {suggestions.map((name, i) => (
            <button
              class={`atv-rc-heading-opt${index === i ? " is-selected" : ""}`}
              aria-selected={index === i}
              id={`${listId}-${i}`}
              // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- A native option cannot retain focus in the custom topic input on pointer selection.
              role="option"
              key={name}
              onClick={() => pick(name)}
              onMouseDown={(event) => event.preventDefault()}
              tabIndex={-1}
              type="button"
            >
              #{name}#
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

type Anthology = Awaited<
  ReturnType<typeof listDiscussionAnthologies>
>["doulists"][number];
const AnthologyPicker = ({ session, userId, doc, onChange }: OptionsProps) => {
  const { panel, open, setOpen, close, trigger } = useOptionPanel();
  const [items, setItems] = useState<Anthology[]>([]);
  const [action, setAction] = useState<"create" | Anthology>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [total, setTotal] = useState<number>();
  const mutation = useMemo(() => new AbortController(), []);
  useEffect(() => () => mutation.abort(), [mutation]);
  useEffect(() => {
    if (!open && !saving) {
      setAction(undefined);
      setError("");
    }
  }, [open, saving]);
  const [start, setStart] = useState(0);
  const [next, setNext] = useState<number>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState<number>();
  const selected = items.find((item) => String(item.id) === doc.anthologyId);
  useEffect(() => {
    if (!(open || doc.anthologyId) || failed || loaded === start) {
      return;
    }
    const controller = new AbortController();
    setBusy(true);
    listDiscussionAnthologies(
      { ck: session.ck, userId, start, count: 10 },
      controller.signal
    )
      .then((page) => {
        if (controller.signal.aborted) {
          return;
        }
        setTotal(page.total);
        setItems((previous) => [...previous.slice(0, start), ...page.doulists]);
        const offset = page.start + page.count;
        setNext(offset > start && offset < page.total ? offset : undefined);
        setLoaded(start);
        return setBusy(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setFailed(true);
          setBusy(false);
        }
      });
    return () => controller.abort();
  }, [session.ck, userId, start, open, doc.anthologyId, failed, loaded]);
  const pick = (anthologyId: string) => {
    onChange({ anthologyId });
    close();
  };
  const save = async (title: string, cover: File | null) => {
    if (!cover || saving) {
      return;
    }

    setSaving(true);
    const item = await createDiscussionAnthology(
      { ck: session.ck, title, cover },
      mutation.signal
    ).finally(() => setSaving(false));
    if (mutation.signal.aborted) {
      return;
    }
    setItems((current) => [item, ...current]);
    setNext((offset) => (offset === undefined ? undefined : offset + 1));
    setTotal((count) => (count ?? 0) + 1);
    setAction(undefined);
    pick(item.id);
  };
  const remove = async (item: Anthology) => {
    if (saving) {
      return;
    }
    const id = String(item.id);

    setSaving(true);
    setError("");
    try {
      await deleteDiscussionAnthology(
        { ck: session.ck, userId, id },
        mutation.signal
      );
      if (mutation.signal.aborted) {
        return;
      }
      setItems((current) => current.filter((entry) => String(entry.id) !== id));
      setTotal((count) => Math.max(0, (count ?? 0) - 1));
      setNext((offset) => (offset === undefined ? undefined : offset - 1));
      if (doc.anthologyId === id) {
        onChange({ anthologyId: "" });
      }
      setAction(undefined);
    } catch {
      if (!mutation.signal.aborted) {
        setError("未能确认删除，请重试");
      }
    }
    setSaving(false);
  };
  const phase = busy || loaded === undefined ? "loading" : "empty";
  return (
    <div {...panel} class="atv-dc-picker">
      <button
        aria-expanded={open}
        class={`atv-dc-anthology-btn${doc.anthologyId ? " is-picked" : ""}`}
        onClick={() => setOpen(!open)}
        ref={trigger}
        type="button"
      >
        <OptionIcon folder />
        <span>
          {selected?.title || (doc.anthologyId ? "已收入文集" : "收到文集")}
        </span>
        <IconChevronDown />
      </button>
      {open && (
        <div
          class="atv-rc-popover atv-dc-anthologies atv-studio-library"
          aria-label="文集"
        >
          {action === "create" && (
            <div class="atv-studio-library-body">
              <strong class="atv-rc-popover-title">创建文集</strong>
              <DoulistListCreator
                kind="文集"
                busy={saving}
                onCancel={() => setAction(undefined)}
                onCreate={save}
              />
            </div>
          )}
          {typeof action === "object" && (
            <LibraryConfirm
              title={`删除文集「${action.title}」？`}
              message="整个文集将从豆瓣删除，无法撤销。"
              danger
              busy={saving}
              error={error}
              confirmLabel="确认删除"
              onCancel={() => {
                setAction(undefined);
                setError("");
              }}
              onConfirm={() => {
                void remove(action);
              }}
            />
          )}
          {!action && (
            <>
              <LibraryHeader
                title="文集"
                count={total}
                createLabel="创建文集"
                busy={busy || saving}
                onCreate={() => setAction("create")}
                onClose={close}
              />
              <div class="atv-studio-library-body">
                {doc.anthologyId && (
                  <button
                    class="atv-rc-heading-opt"
                    onClick={() => pick("")}
                    type="button"
                  >
                    不收入文集
                  </button>
                )}
                {items.map((item) => (
                  <LibraryRow
                    key={item.id}
                    title={item.title}
                    detail={
                      item.items_count === undefined
                        ? ""
                        : `${item.items_count} 篇`
                    }
                    kind="anthology"
                    cover={item.cover_url}
                    selected={selected === item}
                    disabled={saving}
                    busy={false}
                    onSelect={() => pick(String(item.id))}
                    onDelete={busy ? undefined : () => setAction(item)}
                    deleteLabel={`删除文集「${item.title}」`}
                  />
                ))}
                {failed || !items.length ? (
                  <LibraryState
                    kind="anthology"
                    phase={failed ? "error" : phase}
                    onRetry={() => setFailed(false)}
                  />
                ) : (
                  busy && <LoadingSpinner size="inline" />
                )}
                {!busy && !failed && next !== undefined && (
                  <button
                    class="atv-rc-heading-opt"
                    type="button"
                    onClick={() => {
                      setLoaded(undefined);
                      setStart(next);
                    }}
                  >
                    更多文集
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};

const DiscussionTags = (props: OptionsProps) => (
  <div class="atv-dc-canvas-footer">
    <div class="atv-dc-tags-wrap">
      {props.doc.tags.map((tag) => (
        <span class="atv-dc-tag-chip" key={tag}>
          #{tag}#
          <button
            aria-label={`移除话题 ${tag}`}
            class="atv-dc-tag-remove"
            onClick={() =>
              props.onChange({
                tags: props.doc.tags.filter((name) => name !== tag),
              })
            }
            type="button"
          >
            <IconClose size={13} />
          </button>
        </span>
      ))}
      <TagPicker {...props} />
    </div>
    {props.userId && (
      <div class="atv-dc-extras" key={props.userId}>
        {props.session.kind === "group" && (
          <HobbitPicker
            ck={props.session.ck}
            userId={props.userId}
            value={props.doc.hobbit}
            onChange={(hobbit) => props.onChange({ hobbit })}
          />
        )}
        <AnthologyPicker {...props} />
      </div>
    )}
  </div>
);

const toggleExplanation = (values: string[], value: string) => {
  if (value === "N") {
    return ["N"];
  }
  const rest = values.filter((item) => item !== "N" && item !== value);
  if (!values.includes(value)) {
    return [...rest, value];
  }
  return rest.length ? rest : ["N"];
};

const DiscussionSettings = ({ session, doc, onChange }: OptionsProps) => {
  const note = session.kind === "note";
  const privateNote = note && doc.visibility === "private";
  const privacyId = useId();
  const { panel, open, setOpen, close, trigger } = useOptionPanel();
  const originalId = useId();
  const [statement, setStatement] = useState(false);
  const count =
    Number(note && (privateNote || doc.visibility === "following")) +
    Number(doc.original) +
    Number(!doc.sendStatus) +
    doc.explanations.filter((value) => value !== "N").length;
  return (
    <div {...panel} class="atv-dc-settings">
      <button
        aria-expanded={open}
        aria-label="发布设置"
        class={`atv-rc-icon-btn is-surface${open ? " is-active" : ""}`}
        onClick={() => setOpen(!open)}
        ref={trigger}
        title="发布设置（隐私、动态、原创与内容说明）"
        type="button"
      >
        <IconSliders />
        {count > 0 && <span class="atv-rc-badge-num">{count}</span>}
      </button>
      {open && (
        <section
          aria-label="发布设置"
          class="atv-rc-popover atv-rc-settings-popover"
        >
          <div class="atv-rc-popover-head">
            <h3 class="atv-rc-popover-title">发布设置</h3>
            <button
              aria-label="关闭设置"
              class="atv-rc-icon-btn"
              onClick={close}
              type="button"
            >
              <IconClose size={16} />
            </button>
          </div>
          <div class="atv-rc-setting-row">
            <span class="atv-rc-setting-kicker">隐私权限与原创声明</span>
            {note && (
              <>
                <label class="atv-rc-check-row">
                  <input
                    type="radio"
                    name={privacyId}
                    checked={!privateNote}
                    onChange={() => onChange({ visibility: "public" })}
                  />
                  公开
                </label>
                {!privateNote && (
                  <label class="atv-rc-check-row">
                    <input
                      type="checkbox"
                      checked={doc.visibility === "following"}
                      onChange={(e) =>
                        onChange({
                          visibility: e.currentTarget.checked
                            ? "following"
                            : "public",
                        })
                      }
                    />
                    仅我关注的可回复
                  </label>
                )}
              </>
            )}
            {!privateNote && (
              <label class="atv-rc-check-row">
                <input
                  checked={doc.sendStatus}
                  onChange={(event) =>
                    onChange({ sendStatus: event.currentTarget.checked })
                  }
                  type="checkbox"
                />
                同步到动态
              </label>
            )}
            {note && (
              <label class="atv-rc-check-row">
                <input
                  type="radio"
                  name={privacyId}
                  checked={privateNote}
                  onChange={() => onChange({ visibility: "private" })}
                />
                私密
              </label>
            )}
            <div class="atv-rc-check-row">
              <input
                checked={doc.original}
                id={originalId}
                onChange={(event) =>
                  onChange({ original: event.currentTarget.checked })
                }
                type="checkbox"
              />
              <span>
                <label htmlFor={originalId}>原创内容声明（已阅读并同意</label>
                <button
                  aria-expanded={statement}
                  class="atv-rc-inline-link-btn"
                  onClick={() => setStatement(!statement)}
                  type="button"
                >
                  《豆瓣原创内容说明》
                </button>
                ）
              </span>
            </div>
            {statement && <OriginalStatement />}
          </div>
          <div class="atv-rc-setting-row">
            <span class="atv-rc-setting-kicker">内容说明（可多选）</span>
            <fieldset aria-label="内容说明" class="atv-dc-notice-grid">
              {DISCUSSION_EXPLANATION_OPTIONS.map(({ label, value }) => (
                <button
                  aria-pressed={doc.explanations.includes(value)}
                  class="atv-dc-notice-pill"
                  key={value}
                  onClick={() =>
                    onChange({
                      explanations: toggleExplanation(doc.explanations, value),
                    })
                  }
                  type="button"
                >
                  {label}
                </button>
              ))}
            </fieldset>
          </div>
        </section>
      )}
    </div>
  );
};

export {
  DiscussionSettings,
  DiscussionTags,
  DiscussionTarget,
  dismissDiscussionOptions,
};
