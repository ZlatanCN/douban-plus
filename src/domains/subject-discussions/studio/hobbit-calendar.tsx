import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";

import { IconChevron } from "@/shared/components/common/icons";

import "./hobbit-calendar.css";

const isoDay = (date: Date) =>
  [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");

type Props = {
  value: string;
  onPick: (day: string) => void;
};

const offsets = new Map([
  ["ArrowLeft", -1],
  ["ArrowRight", 1],
  ["ArrowUp", -7],
  ["ArrowDown", 7],
]);

// setFullYear also handles years 1–99 without adding 1900.
const localDay = (year: number, month: number, day: number) => {
  const result = new Date(2000, 0, 1, 12);
  result.setFullYear(year, month, day);
  return result;
};

const YearList = ({
  id,
  year,
  latest,
  earliest,
  onChoose,
}: {
  id: string;
  year: number;
  latest: number;
  earliest: number;
  onChoose: (year: number) => void;
}) => {
  const [active, setActive] = useState(year);
  const option = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (active) {
      option.current?.focus();
    }
  }, [active]);
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Navigation previews a year without committing it.
    <div class="rec-cal-years" id={id} role="listbox" aria-label="年份">
      {Array.from({ length: latest - earliest + 1 }, (_, index) => {
        const item = latest - index;
        return (
          <button
            key={item}
            type="button"
            // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Each option supports native button activation.
            role="option"
            aria-label={`${item}年`}
            aria-selected={item === year}
            ref={item === active ? option : null}
            tabIndex={item === active ? 0 : -1}
            onClick={() => onChoose(item)}
            onKeyDown={(event) => {
              const target = new Map([
                ["Home", latest],
                ["End", earliest],
                ["ArrowDown", item - 1],
                ["ArrowUp", item + 1],
                ["PageDown", item - 10],
                ["PageUp", item + 10],
              ]).get(event.key);
              if (target !== undefined) {
                event.preventDefault();
                setActive(Math.max(earliest, Math.min(latest, target)));
              }
            }}
          >
            {item}年
          </button>
        );
      })}
    </div>
  );
};

const Calendar = ({ value, onPick }: Props) => {
  const today = useMemo(() => isoDay(new Date()), []);
  const latest = Number(today.slice(0, 4));
  const selected =
    value >= "0001-01-01" &&
    value <= today &&
    isoDay(new Date(`${value}T12:00:00`)) === value
      ? value
      : today;
  const [cursor, setCursor] = useState(selected);
  const [yearsOpen, setYearsOpen] = useState(false);
  const yearsId = useId();
  const yearButton = useRef<HTMLButtonElement>(null);
  const current = useRef<HTMLButtonElement>(null);
  const date = new Date(`${cursor}T12:00:00`);
  const year = date.getFullYear();
  const month = date.getMonth();
  const first = localDay(year, month, 1).getDay();
  const count = localDay(year, month + 1, 0).getDate();
  const lastMonth = today.slice(0, 7);
  const [focusDay, setFocusDay] = useState(true);
  useLayoutEffect(() => {
    if (cursor && !yearsOpen && focusDay) {
      current.current?.focus();
    }
  }, [cursor, yearsOpen, focusDay]);

  const changeMonth = (delta: number, fromHeader = false) => {
    const last = localDay(year, month + delta + 1, 0);
    if (last.getFullYear() < 1 || last.getFullYear() > latest) {
      return;
    }
    const target = isoDay(
      localDay(year, month + delta, Math.min(last.getDate(), date.getDate()))
    );
    const next = target > today ? today : target;
    setFocusDay(
      !fromHeader ||
        (delta > 0 && next.startsWith(lastMonth)) ||
        next.startsWith("0001-01")
    );
    setYearsOpen(false);
    setCursor(next);
  };

  const navigate = (event: KeyboardEvent, number: number, column: number) => {
    const { key } = event;
    if (key === "PageUp" || key === "PageDown") {
      event.preventDefault();
      changeMonth((key === "PageUp" ? -1 : 1) * (event.shiftKey ? 12 : 1));
      return;
    }
    let delta = offsets.get(key);
    if (key === "Home") {
      delta = -column;
    }
    if (key === "End") {
      delta = 6 - column;
    }
    if (delta === undefined) {
      return;
    }
    event.preventDefault();
    const target = localDay(year, month, number + delta);
    if (target.getFullYear() > 0 && target.getFullYear() <= latest) {
      setFocusDay(true);
      const next = isoDay(target);
      setCursor(next > today ? today : next);
    }
  };

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Intercept Escape from child controls before the outer dialog closes.
    <div
      class="rec-calendar"
      onKeyDown={(event) => {
        if (yearsOpen && event.key === "Escape" && !event.isComposing) {
          event.preventDefault();
          event.stopPropagation();
          setYearsOpen(false);
          yearButton.current?.focus();
        }
      }}
    >
      <div class="rec-cal-head">
        <button
          type="button"
          aria-label="上一月"
          disabled={cursor.startsWith("0001-01")}
          onClick={() => changeMonth(-1, true)}
        >
          <IconChevron />
        </button>
        <div class="rec-cal-title" aria-live="polite">
          <span>{month + 1}月</span>
          <button
            type="button"
            class="rec-cal-year"
            ref={yearButton}
            aria-label={`选择年份，当前 ${year} 年`}
            aria-expanded={yearsOpen}
            aria-controls={yearsOpen ? yearsId : undefined}
            aria-haspopup="listbox"
            onClick={() => {
              setFocusDay(false);
              setYearsOpen(!yearsOpen);
            }}
          >
            {year} 年<IconChevron />
          </button>
        </div>
        <button
          type="button"
          aria-label="下一月"
          disabled={cursor.startsWith(lastMonth)}
          onClick={() => changeMonth(1, true)}
        >
          <IconChevron />
        </button>
      </div>
      {yearsOpen ? (
        <YearList
          id={yearsId}
          year={year}
          latest={latest}
          earliest={Math.min(latest - 100, year, Number(selected.slice(0, 4)))}
          onChoose={(next) => changeMonth((next - year) * 12)}
        />
      ) : (
        <>
          <div class="rec-cal-grid" aria-hidden="true">
            {Array.from("日一二三四五六", (day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <table
            class="rec-cal-days"
            // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role -- Calendar table uses roving focus and grid navigation.
            role="grid"
            aria-label={`${year}年${month + 1}月`}
          >
            <tbody>
              {Array.from(
                { length: Math.ceil((first + count) / 7) },
                (_, week) => (
                  <tr class="rec-cal-grid" key={week}>
                    {Array.from({ length: 7 }, (__, column) => {
                      const number = week * 7 + column - first + 1;
                      const day = isoDay(localDay(year, month, number));
                      return (
                        <td key={day}>
                          {number >= 1 && number <= count && (
                            <button
                              type="button"
                              data-date={day}
                              ref={day === cursor ? current : null}
                              tabIndex={day === cursor ? 0 : -1}
                              aria-label={`${month + 1}月${number}日`}
                              aria-current={day === today ? "date" : undefined}
                              aria-pressed={day === value}
                              disabled={day > today}
                              onClick={() => onPick(day)}
                              onKeyDown={(event) =>
                                navigate(event, number, column)
                              }
                            >
                              {number}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                )
              )}
            </tbody>
          </table>
          {value && (
            <button
              class="rec-cal-reset"
              type="button"
              onClick={() => onPick("")}
            >
              清空日期
            </button>
          )}
        </>
      )}
    </div>
  );
};

const HobbitCalendar = (props: Props) => (
  <Calendar key={props.value} {...props} />
);

export { isoDay, HobbitCalendar };
