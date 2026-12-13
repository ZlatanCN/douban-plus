import type { ComponentChildren } from "preact";
import { useRef, useState } from "preact/hooks";

import type {
  HobbitChoice,
  HobbitField,
  HobbitValues,
} from "@/domains/subject-discussions/hobbit-record";
import { IconChevron, IconClose } from "@/shared/components/common/icons";

import { HobbitCalendar, isoDay } from "./hobbit-calendar";
import { HobbitCity } from "./hobbit-city";
import { SearchField } from "./hobbit-search";
import type { SearchProps } from "./hobbit-search";
import { usePanel } from "./use-hobbit-panel";

import "./hobbit-record-form.css";

type Props = {
  userId?: string;
  ck: string;
  id: string;
  fields: HobbitField[];
  values: HobbitValues;
  onChange: (values: HobbitValues) => void;
  city?: string;
  onCity?: (city: string) => void;
};

const DialogField = ({
  value,
  label,
  onPick,
}: {
  value: string;
  label: string;
  onPick: (v: string) => void;
}) => {
  const { open, setOpen, root, panel, close } = usePanel();
  const pick = (next: string) => {
    onPick(next);
    close();
  };
  return (
    <div ref={root} class="rec-date">
      <button
        class="rec-control"
        type="button"
        aria-label={`${label}，${value || "选择日期"}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span class={value ? undefined : "rec-muted"}>
          {value || "选择日期"}
        </span>
        <IconChevron />
      </button>
      {open && (
        <div
          ref={panel}
          popover="manual"
          class="rec-panel"
          // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Manual popover keeps the picker usable as a nonmodal dialog.
          role="dialog"
          aria-label="选择日期"
        >
          <HobbitCalendar value={value} onPick={pick} />
        </div>
      )}
    </div>
  );
};

const ChoiceField = ({
  userId,
  ck,
  id,
  field,
  selected,
  onChange,
  city: parentCity,
  onCity,
}: Omit<SearchProps, "onPick" | "city"> & {
  onChange: (items: HobbitChoice[]) => void;
  userId: string;
  city?: string | undefined;
  onCity?: ((city: string) => void) | undefined;
}) => {
  const [localCity, setLocalCity] = useState("");
  const city = parentCity ?? localCity;
  const choices = useRef<HTMLDivElement>(null);
  const toggle = (item: HobbitChoice) => {
    if (selected.some((choice) => choice.id === item.id)) {
      onChange(selected.filter((choice) => choice.id !== item.id));
    } else {
      onChange([...selected, item]);
    }
    queueMicrotask(() => {
      choices.current
        ?.querySelector<HTMLElement>("input, .rec-picked button")
        ?.focus({ preventScroll: true });
    });
  };
  return (
    <div class="rec-choices" ref={choices}>
      {field.type === "poi" && (
        <HobbitCity
          ck={ck}
          userId={userId}
          inferCity={!selected.length}
          value={city}
          onPick={(next) => {
            if (next !== city) {
              (onCity ?? setLocalCity)(next);
              if (selected.length) {
                onChange([]);
              }
            }
          }}
        />
      )}
      {(field.multiple || !selected.length) && (
        <SearchField
          ck={ck}
          id={id}
          city={city}
          field={field}
          selected={selected}
          onPick={toggle}
        />
      )}
      {selected.map((item) => (
        <span class="rec-picked" key={item.id}>
          <span>{item.title}</span>
          <button
            type="button"
            aria-label={`清除${item.title}`}
            onClick={() => toggle(item)}
          >
            <IconClose size={12} />
          </button>
        </span>
      ))}
    </div>
  );
};

const isWide = (field: HobbitField) =>
  !["int", "number", "date"].includes(field.type);
const inputModes: Record<string, "numeric" | "decimal" | "text"> = {
  int: "numeric",
  number: "decimal",
  str: "text",
};
const HobbitRecordForm = ({
  userId = "",
  ck,
  id,
  fields,
  city,
  onCity,
  values,
  onChange,
}: Props) => (
  <div class="rec-form" key={id}>
    {fields
      .toSorted((a, b) => Number(isWide(a)) - Number(isWide(b)))
      .map((field) => {
        const { name, label, unit, type } = field;
        const value = values[name];
        const text = typeof value === "string" ? value : "";
        const update = (next: string | HobbitChoice[]) =>
          onChange({
            ...values,
            ...(name !== "checkin_day" &&
            next.length &&
            !values.checkin_day &&
            fields.some((f) => f.name === "checkin_day")
              ? { checkin_day: isoDay(new Date()) }
              : {}),
            [name]: next,
          });
        let control: ComponentChildren;
        const numeric = type === "int" || type === "number";
        if (type === "date") {
          control = <DialogField label={label} value={text} onPick={update} />;
        } else if (numeric || type === "str") {
          control = (
            <label class="rec-control">
              <input
                aria-label={label}
                inputMode={inputModes[type]}
                value={text}
                placeholder={numeric ? "—" : `输入${label}`}
                onInput={(event) => update(event.currentTarget.value)}
              />
              {numeric && unit && <span class="rec-unit">{unit}</span>}
            </label>
          );
        } else {
          control = (
            <ChoiceField
              userId={userId}
              city={city}
              onCity={onCity}
              ck={ck}
              id={id}
              field={field}
              selected={Array.isArray(value) ? value : []}
              onChange={update}
            />
          );
        }
        return (
          <div
            class="rec-field"
            key={name}
            data-wide={!numeric && type !== "date"}
          >
            <span class="rec-label">{label}</span>
            {control}
          </div>
        );
      })}
  </div>
);

export { HobbitRecordForm };
