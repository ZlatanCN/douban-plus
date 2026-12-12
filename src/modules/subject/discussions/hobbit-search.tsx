import { useId, useLayoutEffect, useRef, useState } from "preact/hooks";

import { searchHobbitChoices } from "@/domains/subject-discussions/hobbit-record";
import type {
  HobbitChoice,
  HobbitField,
} from "@/domains/subject-discussions/hobbit-record";
import { IconCheck, IconSearch } from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";

import { usePanel } from "./use-hobbit-panel";

import "./hobbit-search.css";

type SearchProps = {
  ck: string;
  id: string;
  field: HobbitField;
  city: string;
  selected: HobbitChoice[];
  onPick: (choice: HobbitChoice) => void;
};

const useChoices = (
  { ck, id, field, city }: SearchProps,
  q: string,
  open: boolean
) => {
  const [items, setItems] = useState<HobbitChoice[]>([]);
  const [status, setStatus] = useState<"busy" | "error" | "more" | "done">(
    "busy"
  );
  const [active, setActive] = useState(-1);
  const load = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect(() => {
    setItems([]);
    setActive(-1);
    setStatus("busy");
    if (!open) {
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const choices = new Map<string, HobbitChoice>();
    let start = 0;
    const request = async () => {
      load.current = undefined;
      setStatus("busy");
      try {
        const page = await searchHobbitChoices(
          { ck, id, field, city, q, ...(start ? { start } : {}) },
          signal
        );
        if (signal.aborted) {
          return;
        }
        for (const item of page) {
          if (!choices.has(item.id)) {
            choices.set(item.id, item);
          }
        }
        setItems([...choices.values()]);
        if (page.nextStart === undefined) {
          setStatus("done");
          return;
        }
        start = page.nextStart;
        setStatus("more");
      } catch {
        if (signal.aborted) {
          return;
        }
        setStatus("error");
      }
      load.current = request;
    };
    const timer = setTimeout(request, q ? 200 : 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
      load.current = undefined;
    };
  }, [ck, id, field, city, q, open]);
  return { items, status, active, setActive, load };
};

const SearchField = (props: SearchProps) => {
  const { field, selected, onPick } = props;
  const { open, setOpen, root, panel } = usePanel();
  const listId = useId();
  const [query, setQuery] = useState("");
  const q = query.trim();
  const { items, status, active, setActive, load } = useChoices(props, q, open);
  const picked = new Set(selected.map((item) => item.id));
  const full =
    field.multiple && field.max !== undefined && selected.length >= field.max;
  const disabled = (item: HobbitChoice) => full && !picked.has(item.id);
  useLayoutEffect(() => {
    panel.current?.scrollTo?.(0, 0);
  }, [q, props.city, panel]);
  const pick = (item: HobbitChoice) => {
    if (disabled(item)) {
      return;
    }
    onPick(item);
    if (!field.multiple) {
      setOpen(false);
      setQuery("");
    }
  };
  const move = (down: boolean) => {
    setOpen(true);
    if (!open || !items.length) {
      return;
    }
    if (down && active === items.length - 1 && status !== "done") {
      load.current?.();
      return;
    }
    const next = down
      ? (active + 1) % items.length
      : (active > 0 ? active : items.length) - 1;
    setActive(next);
    panel.current
      ?.querySelectorAll('[role="option"]')
      .item(next)
      ?.scrollIntoView?.({ block: "nearest" });
  };
  const navigate = (event: KeyboardEvent) => {
    if (event.isComposing) {
      return;
    }
    const last = selected.at(-1);
    if (
      !query &&
      last &&
      (event.key === "Backspace" || event.key === "Delete")
    ) {
      event.preventDefault();
      onPick(last);
      return;
    }
    if (event.key === "Enter" && open) {
      event.preventDefault();
      if (items[active]) {
        pick(items[active]);
      } else if (status === "error") {
        load.current?.();
      }
      return;
    }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
      return;
    }
    event.preventDefault();
    move(event.key === "ArrowDown");
  };
  return (
    <div ref={root} class="rec-search">
      <label class="rec-control">
        <IconSearch width={14} height={14} />
        <input
          role="combobox"
          aria-label={field.label}
          aria-autocomplete="list"
          aria-controls={open ? listId : undefined}
          aria-expanded={open}
          aria-busy={open && status === "busy"}
          aria-activedescendant={
            open && active >= 0 ? `${listId}-${active}` : undefined
          }
          autocomplete="off"
          placeholder={`搜索${field.label.replace(/^添加/u, "")}`}
          value={query}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onInput={(event) => {
            const text = event.currentTarget.value;
            setQuery(text);
            setOpen(Boolean(text.trim()));
          }}
          onKeyDown={navigate}
        />
      </label>
      {open && (
        <div
          ref={panel}
          class="rec-panel"
          popover="manual"
          onScroll={({ currentTarget: box }) => {
            if (
              status === "more" &&
              box.scrollHeight - box.scrollTop - box.clientHeight <= 40
            ) {
              load.current?.();
            }
          }}
        >
          {full && <output class="rec-limit">最多选择 {field.max} 项</output>}
          {/* oxlint-disable jsx-a11y/prefer-tag-over-role, jsx-a11y/no-noninteractive-element-to-interactive-role, jsx-a11y/click-events-have-key-events -- Rich combobox options use aria-activedescendant and keyboard handling on the input. */}
          <ul
            role="listbox"
            id={listId}
            aria-label={`${field.label}候选`}
            aria-multiselectable={field.multiple}
            aria-busy={status === "busy"}
          >
            {items.map((item, index) => (
              <li
                key={item.id}
                role="option"
                id={`${listId}-${index}`}
                aria-selected={picked.has(item.id)}
                aria-disabled={disabled(item)}
                data-active={active === index}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => pick(item)}
              >
                {field.type !== "poi" &&
                  (item.image ? (
                    <SafeImage alt="" src={item.image} />
                  ) : (
                    <span class="rec-cover" aria-hidden="true" />
                  ))}
                <span class="rec-result">
                  <span>{item.title}</span>
                  {item.subtitle && <small>{item.subtitle}</small>}
                </span>
                {picked.has(item.id) && <IconCheck width={14} height={14} />}
              </li>
            ))}
          </ul>
          {/* oxlint-enable jsx-a11y/prefer-tag-over-role, jsx-a11y/no-noninteractive-element-to-interactive-role, jsx-a11y/click-events-have-key-events */}
          {status === "busy" && (
            <output class="rec-empty">
              <LoadingSpinner size="inline" tone="current" />
            </output>
          )}
          {status === "done" && !items.length && (
            <output class="rec-empty">没有匹配的候选</output>
          )}
          {status === "error" && <output class="rec-empty">搜索失败</output>}
          {(status === "more" || status === "error") && (
            <button
              type="button"
              class="rec-next"
              onClick={() => {
                root.current
                  ?.querySelector("input")
                  ?.focus({ preventScroll: true });
                load.current?.();
              }}
            >
              {status === "error" ? "重试" : "加载更多"}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export { SearchField, type SearchProps };
