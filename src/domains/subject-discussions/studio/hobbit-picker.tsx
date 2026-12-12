import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import {
  getDiscussionHobbit,
  listDiscussionHobbits,
} from "@/domains/subject-discussions/compose-options";
import { getHobbitFields } from "@/domains/subject-discussions/hobbit-record";
import type {
  HobbitField,
  HobbitValues,
} from "@/domains/subject-discussions/hobbit-record";
import {
  IconCheck,
  IconClose,
  IconAlertCircle,
} from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";

import type { DiscussionDraft } from "./discussion-drafts";
import { isoDay } from "./hobbit-calendar";
import { HobbitRecordForm } from "./hobbit-record-form";
import { useOptionPanel } from "./use-option-panel";

import "./hobbit-picker.css";

type Binding = DiscussionDraft["hobbit"];
type Props = {
  ck: string;
  userId: string;
  value: Binding;
  onChange: (value: Binding) => void;
};
type Page = Awaited<ReturnType<typeof listDiscussionHobbits>>;
type Item = Page["items"][number];
type Detail = Awaited<ReturnType<typeof getDiscussionHobbit>>;
const Chevron = ({ rotation = 0 }: { rotation?: number }) => (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path transform={`rotate(${rotation} 12 12)`} d="m9 6 6 6-6 6" />
  </svg>
);
const Sprout = () => (
  <svg
    aria-hidden="true"
    width="15"
    height="15"
    viewBox="0 0 24 24"
    stroke="currentColor"
    stroke-width="1.7"
    fill="none"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d="M12 21v-6C12 7 16 4 22 4c0 6-3 10-10 10ZM12 17C5 17 2 13 2 7c6 0 10 4 10 10Z" />
  </svg>
);
const Tile = ({ icon }: { icon: string | undefined }) => (
  <span class="tile" aria-hidden="true">
    {icon ? <SafeImage src={icon} alt="" fallback={<Sprout />} /> : <Sprout />}
  </span>
);
const Current = ({
  item,
  bound = false,
}: {
  item: NonNullable<Binding>;
  bound?: boolean;
}) => (
  <div class="current">
    <Tile icon={item.icon} />
    <div class="copy">
      <strong title={item.title}>{item.title}</strong>
      <small>
        {item.count === undefined ? "发布后加入" : `${item.count} 条记录`}
      </small>
    </div>
    {bound && <span class="tagline">已关联</span>}
  </div>
);
const Skeleton = () => (
  <output class="sk-list" aria-label="正在获取小事">
    {Array.from({ length: 8 }, (_, i) => (
      <div class="sk-row" key={i}>
        <div class="sk-tile" />
        <div class="sk-bar a" />
        <div class="sk-bar b" />
      </div>
    ))}
  </output>
);
const Problem = ({
  empty = false,
  retry,
}: {
  empty?: boolean;
  retry: () => void;
}) => (
  <div
    class="state"
    data-tone={empty ? undefined : "danger"}
    aria-live="polite"
  >
    <span class="glyph">{empty ? <Sprout /> : <IconAlertCircle />}</span>
    <b>{empty ? "暂无可选小事" : "没能获取小事"}</b>
    <p>
      {empty
        ? "这个号下还没有小事，刷新看看。"
        : "网络或豆瓣接口出了点问题，重试一次通常就好。"}
    </p>
    <button type="button" class="btn ghost" onClick={retry}>
      <svg
        width="14"
        height="14"
        aria-hidden="true"
        viewBox="0 0 24 24"
        stroke="currentColor"
        fill="none"
        stroke-width="2"
      >
        <path d="M20 10a8 8 0 1 0 0 5M20 4v6h-6" />
      </svg>
      {empty ? "刷新" : "重试"}
    </button>
  </div>
);
const HobbitList = ({
  ck,
  userId,
  select,
  value,
}: {
  ck: string;
  userId: string;
  select: (item: Item) => void;
  value: Binding;
}) => {
  const [page, setPage] = useState<Page>();
  const [start, setStart] = useState(0);
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<"busy" | "ready" | "error">("busy");
  const sentinel = useRef<HTMLOutputElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    listDiscussionHobbits({ ck, userId, start }, signal)
      .then((result) => {
        if (signal.aborted) {
          return;
        }
        setPage((previous) => ({
          ...result,
          items: start
            ? [...(previous?.items ?? []), ...result.items]
            : result.items,
        }));
        return setState("ready");
      })
      .catch(() => {
        if (!signal.aborted) {
          setState("error");
        }
      });
    return () => controller.abort();
  }, [ck, userId, start, retry]);
  const reload = () => {
    setState("busy");
    setRetry(retry + 1);
  };
  const next = page?.next;
  useEffect(() => {
    const node = sentinel.current;
    if (
      !node ||
      state !== "ready" ||
      next === undefined ||
      !globalThis.IntersectionObserver
    ) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setState("busy");
          setStart(next);
        }
      },
      { root: node.parentElement, rootMargin: "60px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [state, next]);
  if (!page?.items.length) {
    return state === "busy" ? (
      <Skeleton />
    ) : (
      <Problem empty={state === "ready"} retry={reload} />
    );
  }
  return (
    <>
      {page.items.map((item) => (
        <button
          key={item.id}
          class="row"
          type="button"
          aria-current={value?.id === item.id}
          aria-label={item.title}
          onClick={() => select(item)}
        >
          <Tile icon={item.icon} />
          <span class="label" title={item.title}>
            {item.title}
          </span>
          {item.joined && <span class="meta">{item.count} 条记录</span>}
          <span class="chevline">
            <Chevron />
          </span>
        </button>
      ))}
      <output
        ref={sentinel}
        class="loadend"
        data-kind={
          next === undefined
            ? "end"
            : { ready: "idle", busy: "loading", error: "error" }[state]
        }
      >
        {next === undefined && "到这儿了"}
        {next !== undefined && state === "busy" && (
          <span class="spinner" aria-label="正在载入更多小事" />
        )}
        {state === "error" && (
          <>
            没能加载更多
            <button type="button" onClick={reload}>
              重试
            </button>
          </>
        )}
      </output>
    </>
  );
};

const dateOnly = (fields: HobbitField[], values: HobbitValues) =>
  values.checkin_day &&
  fields.length > 1 &&
  !fields.some((f) => f.name !== "checkin_day" && values[f.name]?.length);
const validDay = (raw: string) => {
  const date = new Date(`${raw}T00:00:00`);
  return (
    Number.isFinite(date.getTime()) &&
    isoDay(date) === raw &&
    date <= new Date()
  );
};
const missingField = (fields: HobbitField[], values: HobbitValues) =>
  fields.some((f) => values[f.name]?.length)
    ? fields.find((f) => f.required && !values[f.name]?.length)
    : undefined;
const recordError = (fields: HobbitField[], values: HobbitValues) => {
  const missing = missingField(fields, values);
  if (missing) {
    return `请填写${missing.label}`;
  }
  if (dateOnly(fields, values)) {
    return "请至少填写一个日期之外的记录项";
  }
  for (const { name, label, type, min, max } of fields.filter(
    (f) => f.type !== "str"
  )) {
    const raw = values[name];
    if (!raw?.length) {
      continue;
    }
    if (type === "date" && typeof raw === "string") {
      if (!validDay(raw)) {
        return "请选择有效的日期";
      }
      continue;
    }
    if (typeof raw === "string" && !/^\d+(?:\.\d+)?$/u.test(raw.trim())) {
      return `请填写有效的${label}`;
    }
    const n = Array.isArray(raw) ? raw.length : Number(raw);
    if (!Number.isFinite(n) || (type === "int" && !Number.isInteger(n))) {
      return `${label}必须是整数`;
    }
    if (min !== undefined && n < min) {
      return `${label}不能小于 ${min}`;
    }
    if (max !== undefined && n > max) {
      return `${label}不能大于 ${max}`;
    }
  }
  return "";
};
const summarize = (item: Item, title: string) => ({
  id: item.id,
  title,
  ...(item.icon ? { icon: item.icon } : {}),
  ...(item.joined ? { count: item.count } : {}),
});
const description = (fields: HobbitField[]) =>
  fields.length > 3
    ? `记录${fields
        .slice(0, 3)
        .map((f) => f.label)
        .join("、")}等详细信息`
    : "";
const HobbitDetail = ({
  userId,
  ck,
  item,
  value,
  onChange,
  back,
  enabled,
  toggle,
}: Pick<Props, "ck" | "value" | "onChange" | "userId"> & {
  item: Item;
  back: () => void;
  enabled: boolean;
  toggle: () => void;
}) => {
  const [section, setSection] = useState(value?.sectionId);
  const [city, setCity] = useState(() => value?.city ?? "");
  const [values, setValues] = useState<HobbitValues>(() => value?.values ?? {});
  const [detail, setDetail] = useState<Detail>();
  const [fields, setFields] = useState<HobbitField[]>();
  const [failed, setFailed] = useState(false);
  const [configError, setConfigError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState("");
  const { id } = item;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    getDiscussionHobbit({ ck, id }, signal)
      .then((result) => {
        if (signal.aborted) {
          return;
        }
        setDetail(result);
        return setSection((current) =>
          result.sections.some((s) => s.id === current) ? current : undefined
        );
      })
      .catch(() => {
        if (!signal.aborted) {
          setFailed(true);
        }
      });
    getHobbitFields({ ck, id }, signal)
      .then((result) => {
        if (!signal.aborted) {
          setFields(result);
        }
        return result;
      })
      .catch(() => {
        if (!signal.aborted) {
          setConfigError(true);
        }
      });
    return () => controller.abort();
  }, [ck, id, retry]);
  const reload = () => {
    setFailed(false);
    setConfigError(false);
    setRetry(retry + 1);
  };
  if (!detail) {
    return (
      <div class="pop-body">
        {failed ? <Problem retry={reload} /> : <Skeleton />}
      </div>
    );
  }
  const current = summarize(item, detail.title);
  const save = () => {
    const issue = enabled ? recordError(fields ?? [], values) : "";
    if (issue) {
      setError(issue);
      return;
    }
    try {
      const selected =
        enabled && fields?.length
          ? Object.fromEntries(
              fields.flatMap((field) => {
                const v = values[field.name];
                return v?.length ? [[field.name, v]] : [];
              })
            )
          : undefined;
      onChange({
        ...current,
        ...(section ? { sectionId: section } : {}),
        ...(selected && Object.keys(selected).length
          ? { values: selected, ...(city ? { city } : {}) }
          : {}),
      });
    } catch {
      setError("没记上，再试一次");
    }
  };
  return (
    <>
      <div class="pop-body">
        <Current item={current} />
        <div class="field">
          <span>分区</span>
          <div class="chips" aria-label="选择小事分区">
            {detail.sections.length ? (
              detail.sections.map((s) => (
                <button
                  key={s.id}
                  class="chip"
                  type="button"
                  aria-pressed={s.id === section}
                  onClick={() =>
                    setSection(section === s.id ? undefined : s.id)
                  }
                >
                  {s.label}
                </button>
              ))
            ) : (
              <span class="meta">这条小事没有分区</span>
            )}
          </div>
        </div>
        {configError && (
          <div class="loadend" data-kind="error" role="alert">
            获取记录信息失败
            <button type="button" onClick={reload}>
              重试
            </button>
          </div>
        )}
        {!configError && !fields && (
          <div class="loadend" data-kind="loading">
            <output class="spinner" aria-label="正在获取记录信息" />
          </div>
        )}
        {fields && fields.length > 0 && (
          <div class="rec">
            <label class="rec-head">
              <input
                type="checkbox"
                checked={enabled}
                aria-label="添加记录信息"
                onChange={() => {
                  toggle();
                  setError("");
                }}
              />
              <span class="rec-check">
                <IconCheck />
              </span>
              <span class="rec-title">添加记录信息</span>
              {!enabled && <span class="rec-opt">可选</span>}
            </label>
            {description(fields) && (
              <p class="rec-desc">{description(fields)}</p>
            )}
            {enabled && (
              <HobbitRecordForm
                userId={userId}
                city={city}
                onCity={setCity}
                ck={ck}
                id={id}
                fields={fields}
                values={values}
                onChange={(next) => {
                  setError("");
                  setValues(next);
                }}
              />
            )}
          </div>
        )}
        {error && (
          <div class="errline" role="alert">
            <IconAlertCircle />
            {error}
          </div>
        )}
      </div>
      <div class="pop-foot">
        <button class="btn ghost" type="button" onClick={back}>
          返回
        </button>
        <span class="spacer" />
        <button
          class="btn primary"
          type="button"
          disabled={Boolean(
            (detail.sections.length && !section) || (enabled && !fields)
          )}
          onClick={save}
        >
          <span class="btn-label">确定</span>
        </button>
      </div>
    </>
  );
};

const placePanel = (el: HTMLElement, anchor: Element) => {
  const box = anchor.getBoundingClientRect();
  const { offsetWidth: w, offsetHeight: h } = el;
  const top = box.top - h - 8;
  const below = top < 8 && box.bottom + h + 8 <= innerHeight;
  el.style.left = `${String(Math.max(8, Math.min(innerWidth - w - 8, box.right - w)))}px`;
  el.style.top = `${String(Math.max(8, Math.min(innerHeight - h - 8, below ? box.bottom + 8 : top)))}px`;
};
const HobbitOptions = ({
  ck,
  userId,
  value,
  onChange,
  close,
}: Props & { close: () => void }) => {
  const pop = useRef<HTMLElement>(null);
  const [bound, setBound] = useState(Boolean(value));
  const [selected, setSelected] = useState<Item>();
  const [enabled, setEnabled] = useState(false);
  const unboundPhase = selected ? "detail" : "list";
  const phase = bound ? "bound" : unboundPhase;
  useLayoutEffect(() => {
    const el = pop.current;
    const anchor = el?.previousElementSibling;
    if (!el || !anchor) {
      return;
    }
    el.showPopover?.();
    const place = () => placePanel(el, anchor);
    place();
    const observer = globalThis.ResizeObserver
      ? new ResizeObserver(place)
      : undefined;
    observer?.observe(el);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, []);
  useLayoutEffect(() => {
    pop.current?.focus({ preventScroll: true });
  }, [phase]);
  const back = () => {
    if (selected?.id === value?.id) {
      setBound(true);
    }
    setSelected(undefined);
    setEnabled(false);
  };
  return (
    <section
      popover="manual"
      class="pop atv-popover-surface"
      ref={pop}

      aria-label="记到小事"
      tabIndex={-1}
      data-phase={phase}
      data-rec={String(enabled)}
    >
      <div class="pop-head">
        {selected && (
          <button
            class="icon-btn atv-popover-close"
            type="button"
            onClick={back}
            aria-label="返回列表"
          >
            <Chevron rotation={180} />
          </button>
        )}
        <div class="lead">
          <h2>记到小事</h2>
          <p>
            {
              {
                list: "发布后，讨论会记到所选小事",
                detail: "选择分区，确定后记到这条讨论",
                bound: "这条讨论会记到所选小事",
              }[phase]
            }
          </p>
        </div>
        <button
          type="button"
          class="icon-btn atv-popover-close"
          aria-label="关闭"
          onClick={close}
        >
          <IconClose size={16} />
        </button>
      </div>
      {bound && value && (
        <div class="pop-body">
          <Current item={value} bound />
          <div class="actions">
            <button
              class="action"
              type="button"
              onClick={() => {
                setBound(false);
                setSelected({
                  id: value.id,
                  title: value.title,
                  joined: value.count !== undefined,
                  count: value.count ?? 0,
                  ...(value.icon ? { icon: value.icon } : {}),
                });
                setEnabled(Boolean(value.values));
              }}
            >
              编辑小事
              <span class="chevline">
                <Chevron />
              </span>
            </button>
            <button
              type="button"
              class="action"
              onClick={() => setBound(false)}
            >
              重新选择小事
              <span class="chevline">
                <Chevron />
              </span>
            </button>
            <button
              type="button"
              class="action"
              data-variant="danger"
              onClick={() => onChange(undefined)}
            >
              取消关联小事
            </button>
          </div>
        </div>
      )}
      {selected && (
        <HobbitDetail
          userId={userId}
          ck={ck}
          item={selected}
          back={back}
          enabled={enabled}
          toggle={() => setEnabled(!enabled)}
          value={selected.id === value?.id ? value : undefined}
          onChange={onChange}
        />
      )}
      {phase === "list" && (
        <div class="pop-body">
          <HobbitList
            ck={ck}
            userId={userId}
            value={value}
            select={(item) => {
              setSelected(item);
              setEnabled(item.id === value?.id && Boolean(value.values));
            }}
          />
        </div>
      )}
    </section>
  );
};
const HobbitPicker = (props: Props) => {
  const { panel, open, setOpen, trigger, close } = useOptionPanel();
  return (
    <div {...panel} class="atv-hp">
      <button
        type="button"
        ref={trigger}

        aria-expanded={open}
        class="hp-trigger"
        data-picked={String(Boolean(props.value))}
        onClick={() => setOpen(!open)}
      >
        <Sprout />
        <span>{props.value?.title ?? "记到小事"}</span>
        <Chevron rotation={90} />
      </button>
      {open && (
        <HobbitOptions
          {...props}
          close={close}
          onChange={(binding) => {
            props.onChange(binding);
            close();
          }}
        />
      )}
    </div>
  );
};
export { HobbitPicker };
