import type { ComponentChildren } from "preact";
import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "preact/hooks";

import {
  IconChevron,
  IconClose,
  IconSearch,
  IconPencil,
} from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import { normalizeInterestTags } from "@/shared/components/interest-form/normalize-tags";

import "@/shared/styles/loading.css";
import "@/shared/styles/popover.css";
import { AlbumLoginError, searchChannels } from "./transport";
import type { AlbumPhoto, Choice } from "./types";

type PickerProps = {
  title: string;
  count: string;
  anchor: HTMLButtonElement;
  close: () => void;
  children: ComponentChildren;
};

const Picker = ({ title, count, anchor, close, children }: PickerProps) => {
  const ref = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const dismiss = useCallback(() => {
    close();
    anchor.focus({ preventScroll: true });
  }, [anchor, close]);
  useLayoutEffect(() => {
    const panel = ref.current;
    const doc = anchor.ownerDocument;
    const view = doc.defaultView;
    if (!panel || !view) {
      return;
    }
    panel.showPopover();
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      const above = rect.top - 20;
      const below = view.innerHeight - rect.bottom - 20;
      const up = below < Math.min(420, panel.scrollHeight + 2) && above > below;
      panel.style.maxHeight = `${Math.min(420, Math.max(0, up ? above : below))}px`;
      panel.style.left = `${Math.max(12, Math.min(rect.right, view.innerWidth - 12) - panel.offsetWidth)}px`;
      panel.style.top = `${up ? rect.top - panel.offsetHeight - 8 : rect.bottom + 8}px`;
    };
    const outside = (event: Event) => {
      const path = event.composedPath();
      if (!path.includes(panel) && !path.includes(anchor)) {
        close();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.isComposing) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      dismiss();
    };
    position();
    panel.querySelector("input")?.focus({ preventScroll: true });
    const observer = new ResizeObserver(position);
    observer.observe(panel);
    observer.observe(anchor);
    doc.addEventListener("pointerdown", outside, true);
    doc.addEventListener("focusin", outside, true);
    doc.addEventListener("keydown", escape, true);
    view.addEventListener("resize", position);
    doc.addEventListener("scroll", position, true);
    return () => {
      observer.disconnect();
      doc.removeEventListener("pointerdown", outside, true);
      doc.removeEventListener("focusin", outside, true);
      doc.removeEventListener("keydown", escape, true);
      view.removeEventListener("resize", position);
      doc.removeEventListener("scroll", position, true);
    };
  }, [anchor, close, dismiss]);
  return (
    // oxlint-disable-next-line douban-plus/prefer-modal-shell -- Anchored non-modal popover, like InfoPopover.
    <dialog
      ref={ref}
      popover="manual"
      aria-labelledby={heading}
      class="atv-popover-surface atv-info-popover atv-album-picker"
    >
      <div class="atv-info-popover-header">
        <h2 id={heading}>{title}</h2>
        <small aria-live="polite">{count}</small>
        <button
          type="button"
          class="atv-popover-close"
          aria-label={`收起${title}`}
          onClick={dismiss}
        >
          <IconClose size={14} />
        </button>
      </div>
      <div class="atv-album-picker-body">{children}</div>
    </dialog>
  );
};

const TagIcon = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="16"
    width="16"
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.75"
    viewBox="0 0 24 24"
  >
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
    <circle cx="7" cy="7" r="1.5" />
  </svg>
);

const TagInput = ({
  tags,
  change,
}: {
  tags: string[];
  change: (tags: string[]) => void;
}) => {
  const input = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const commit = () => {
    const next = normalizeInterestTags([...tags, draft]);
    if (next.length > 5) {
      setError("每张照片最多添加 5 个标签");
      return;
    }
    if (
      next.some(
        (tag) =>
          [...tag].reduce(
            (size, char) => size + ((char.codePointAt(0) ?? 0) > 127 ? 2 : 1),
            0
          ) > 40
      )
    ) {
      setError("单个标签最多 20 个汉字或 40 个英文字符");
      return;
    }
    if (next.length !== tags.length) {
      change(next);
    }
    setDraft("");
    setError("");
  };
  const remove = (tag: string) => {
    change(tags.filter((item) => item !== tag));
    setError("");
    input.current?.focus();
  };
  return (
    <>
      <div class="atv-interest-modal-tag-field">
        {tags.map((tag) => (
          <button
            type="button"
            key={tag}
            aria-label={`移除标签：${tag}`}
            class="atv-interest-modal-tag is-current"
            onClick={() => remove(tag)}
          >
            {tag}
            <i aria-hidden="true">×</i>
          </button>
        ))}
        <input
          ref={input}
          class="atv-interest-modal-tag-input"
          aria-label="输入标签"
          placeholder="添加标签"
          value={draft}
          aria-invalid={!!error}
          onInput={(e) => {
            setDraft(e.currentTarget.value);
            setError("");
          }}
          onKeyDown={(e) => {
            if (e.isComposing) {
              return;
            }
            if (e.key === " " || e.key === "Enter") {
              e.preventDefault();
              commit();
            }
            const last = tags.at(-1);
            if (e.key === "Backspace" && !draft && last) {
              e.preventDefault();
              remove(last);
            }
          }}
        />
      </div>
      <output class="atv-album-hint" data-error={!!error}>
        {error || "按回车或空格添加，点击已选标签移除"}
      </output>
    </>
  );
};

const PhotoDetails = ({
  photo,
  disabled,
  onPhoto,
}: {
  photo: AlbumPhoto;
  disabled: boolean;
  onPhoto: (patch: Partial<Pick<AlbumPhoto, "description" | "tags">>) => void;
}) => {
  const { tags, description } = photo;
  const trigger = useRef<HTMLButtonElement>(null);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  return (
    <fieldset disabled={disabled} class="atv-album-details">
      <IconPencil width={14} height={14} />
      <textarea
        aria-label="照片描述"
        maxLength={128}
        placeholder="给这张照片写点什么…"
        value={description}
        onInput={(e) => onPhoto({ description: e.currentTarget.value })}
      />
      <div class="atv-album-tag-trigger">
        <button
          ref={trigger}
          class={`atv-people-icon-btn${anchor ? " is-active" : ""}`}
          type="button"
          aria-label="编辑照片标签"
          title="编辑照片标签"
          aria-haspopup="dialog"
          aria-expanded={!!anchor}
          onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
        >
          <TagIcon />
        </button>
        {!!tags.length && <small>{tags.length}</small>}
      </div>
      {!!tags.length && (
        <div class="atv-album-tags">
          {tags.map((tag) => (
            <button
              key={tag}
              type="button"
              class="atv-interest-modal-tag"
              aria-haspopup="dialog"
              onClick={() => setAnchor(trigger.current)}
            >
              {tag}
            </button>
          ))}
        </div>
      )}
      {anchor && !disabled && (
        <Picker
          anchor={anchor}
          close={close}
          title="照片标签"
          count={`${tags.length} / 5`}
        >
          <TagInput tags={tags} change={(next) => onPhoto({ tags: next })} />
        </Picker>
      )}
    </fieldset>
  );
};

type ChannelProps = {
  channels: Choice[];
  change: (channels: Choice[]) => void;
  onLogin: () => void;
};

const ChannelSearch = ({ channels, change, onLogin }: ChannelProps) => {
  const [draft, setDraft] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const [results, setResults] = useState<Choice[] | null>(null);
  const [failure, setFailure] = useState<"login" | "search" | null>(null);
  const [retry, setRetry] = useState(0);
  const query = draft.trim();
  useLayoutEffect(() => {
    if (failure === "login") {
      onLogin();
    }
  }, [failure, onLogin]);
  useLayoutEffect(() => {
    setFailure(null);
    setResults(null);

    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(
      async () => {
        try {
          const options = await searchChannels(query, signal);
          if (!signal.aborted) {
            setResults(options);
          }
        } catch (error) {
          if (signal.aborted) {
            return;
          }
          setFailure(error instanceof AlbumLoginError ? "login" : "search");
        }
      },
      query ? 200 : 0
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, retry]);
  const matches = results?.filter(
    (item) => !channels.some((channel) => channel.id === item.id)
  );
  const full = channels.length >= 5;
  const heading = query ? "搜索结果" : "推荐频道";
  const empty = query ? "没有匹配的频道，可按回车添加" : "暂无更多推荐频道";
  const selected = channels.some((channel) => channel.name === query);
  const add = (item: Choice, keepQuery = false) => {
    if (
      full ||
      channels.some((channel) => channel.name === item.name) ||
      item.name.includes(",") ||
      item.name.length > 12
    ) {
      return;
    }
    change([...channels, item]);
    if (!keepQuery) {
      setDraft("");
    }
    searchInput.current?.focus({ preventScroll: true });
  };
  return (
    <>
      <label class="atv-interest-modal-tag-field">
        <IconSearch width={16} height={16} />
        <input
          class="atv-interest-modal-tag-input"
          ref={searchInput}
          maxLength={12}
          aria-label="搜索频道"
          placeholder="搜索频道"
          value={draft}
          onInput={(e) => setDraft(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (!e.isComposing && ["Enter", " ", ",", ";"].includes(e.key)) {
              e.preventDefault();
              if (query && !selected) {
                add(
                  matches?.length === 1 && matches[0]
                    ? matches[0]
                    : { name: query, id: query }
                );
              }
            }
          }}
        />
      </label>
      {!!channels.length && (
        <div class="atv-album-tags">
          {channels.map((item) => (
            <button
              type="button"
              key={item.id}
              class="atv-interest-modal-tag is-current"
              aria-label={`移除频道：${item.name}`}
              onClick={() => {
                change(channels.filter((channel) => channel.id !== item.id));
                searchInput.current?.focus({ preventScroll: true });
              }}
            >
              {item.name}
              <i aria-hidden="true">×</i>
            </button>
          ))}
        </div>
      )}
      <p class="atv-album-hint" aria-live="polite">
        {full ? "已选满 5 个频道，移除后可继续添加" : heading}
      </p>
      <div class="atv-album-tags" aria-live="polite">
        {failure === "search" && (
          <button
            type="button"
            class="atv-interest-modal-tag-suggestion"
            onClick={() => setRetry(retry + 1)}
          >
            搜索失败，重试
          </button>
        )}
        {matches?.map((item) => (
          <button
            type="button"
            class="atv-interest-modal-tag-suggestion"
            key={item.id}
            disabled={full}
            onClick={() => add(item, true)}
          >
            {item.name}
          </button>
        ))}
        {!full && matches?.length === 0 && (
          <small>{selected ? "该频道已添加" : empty}</small>
        )}
        {!matches && !failure && (
          <output aria-label="正在搜索频道">
            <LoadingSpinner size="inline" tone="current" />
          </output>
        )}
      </div>
    </>
  );
};

const AlbumChannels = (props: ChannelProps) => {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  return (
    <>
      <button
        class="atv-album-row atv-album-channel"
        type="button"
        aria-label="投递频道"
        aria-haspopup="dialog"
        aria-expanded={!!anchor}
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
      >
        投递频道
        <span>
          {props.channels.map((item) => item.name).join("、") || "添加"}
        </span>
        <IconChevron />
      </button>
      {anchor && (
        <Picker
          title="投递频道"
          count={`${props.channels.length} / 5`}
          anchor={anchor}
          close={close}
        >
          <ChannelSearch {...props} />
        </Picker>
      )}
    </>
  );
};

export { AlbumChannels, PhotoDetails };
