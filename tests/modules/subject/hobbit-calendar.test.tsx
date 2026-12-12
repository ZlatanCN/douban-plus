import { render } from "preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  HobbitCalendar,
  isoDay,
} from "@/domains/subject-discussions/studio/hobbit-calendar";

const root = document.createElement("div");
const pick = vi.fn<(day: string) => void>();
const mount = (value = "") =>
  render(<HobbitCalendar value={value} onPick={pick} />, root);
const get = (selector: string) => {
  const element = root.querySelector<HTMLButtonElement>(selector);
  if (!element) {
    throw new Error(selector);
  }
  return element;
};
const day = (date: string) => get(`[data-date="${date}"]`);
const yearButton = () => get('[aria-haspopup="listbox"]');
const press = async (key: string, shiftKey = false) => {
  const event = new KeyboardEvent("keydown", {
    key,
    shiftKey,
    bubbles: true,
    cancelable: true,
  });
  document.activeElement?.dispatchEvent(event);
  await Promise.resolve();
  expect(event.defaultPrevented).toBeTruthy();
};
const focused = (date: string) => {
  expect(document.activeElement).toBe(day(date));
  expect([...root.querySelectorAll('[tabindex="0"]')]).toStrictEqual([
    day(date),
  ]);
};

describe(HobbitCalendar, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 2, 5, 0, 15));
    document.body.append(root);
  });
  afterEach(() => {
    render(null, root);
    root.remove();
    vi.useRealTimers();
    pick.mockClear();
  });

  it("uses local days, blocks future dates and keeps one tab stop", async () => {
    expect(isoDay(new Date(2024, 1, 29, 23, 59))).toBe("2024-02-29");
    mount();
    focused("2024-03-05");
    expect(day("2024-03-05").getAttribute("aria-current")).toBe("date");
    expect(day("2024-03-06").disabled).toBeTruthy();
    expect(get('[aria-label="下一月"]').disabled).toBeTruthy();
    await press("ArrowRight");
    await press("PageDown");
    focused("2024-03-05");
    expect(pick).not.toHaveBeenCalled();
  });

  it("moves by day and Sunday-based week across leap day and month boundaries", async () => {
    mount("2024-03-01");
    await press("ArrowLeft");
    focused("2024-02-29");
    await press("Home");
    focused("2024-02-25");
    await press("End");
    focused("2024-03-02");
    await press("ArrowUp");
    focused("2024-02-24");
    await press("ArrowDown");
    await press("ArrowRight");
    focused("2024-03-03");
    expect(pick).not.toHaveBeenCalled();
    await press("End");
    focused("2024-03-05");
  });

  it("clamps month and year paging without changing the selected day", async () => {
    mount("2024-01-31");
    await press("PageDown");
    focused("2024-02-29");
    await press("PageUp", true);
    focused("2023-02-28");
    await press("PageDown", true);
    focused("2024-02-28");
    await press("PageDown");
    focused("2024-03-05");
    expect(pick).not.toHaveBeenCalled();
  });

  it("keeps repeated header navigation focused until the next button is disabled", async () => {
    mount("2023-12-31");
    const next = get('[aria-label="下一月"]');
    next.focus();
    next.click();
    await Promise.resolve();
    expect(document.activeElement).toBe(next);
    expect(day("2024-01-31").tabIndex).toBe(0);
    next.click();
    await Promise.resolve();
    next.click();
    await Promise.resolve();
    focused("2024-03-05");
    expect(next.disabled).toBeTruthy();
  });

  it("navigates a descending century of years", async () => {
    mount("2024-02-29");
    yearButton().click();
    await Promise.resolve();
    expect(root.querySelectorAll('[role="option"]')).toHaveLength(101);
    expect(document.activeElement).toBe(get('[aria-selected="true"]'));
    await press("ArrowDown");
    expect(document.activeElement).toBe(get('[aria-label="2023年"]'));
    await press("End");
    expect(document.activeElement).toBe(get('[aria-label="1924年"]'));
  });

  it("cancels the list without dismissing the calendar", async () => {
    mount("2024-02-29");
    yearButton().click();
    await Promise.resolve();
    const bubble = vi.fn<() => void>();
    root.addEventListener("keydown", bubble);
    await press("Escape");
    root.removeEventListener("keydown", bubble);
    expect(bubble).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(yearButton());
    expect(yearButton().getAttribute("aria-expanded")).toBe("false");
    expect(day("2024-02-29").getAttribute("aria-pressed")).toBe("true");
  });

  it("supports older selections and clamps a jump to this year to today", async () => {
    mount("1910-12-31");
    yearButton().click();
    await Promise.resolve();
    expect(document.activeElement).toBe(get('[aria-label="1910年"]'));
    await press("Home");
    get('[aria-label="2024年"]').click();
    await Promise.resolve();
    focused("2024-03-05");
    expect(pick).not.toHaveBeenCalled();
  });

  it("confirms even the same day, clears explicitly and resets on a controlled change", async () => {
    mount("2024-02-29");
    day("2024-02-29").click();
    expect(pick).toHaveBeenLastCalledWith("2024-02-29");
    get(".rec-cal-reset").click();
    expect(pick).toHaveBeenLastCalledWith("");
    yearButton().click();
    await Promise.resolve();
    mount();
    focused("2024-03-05");
    expect(root.querySelector('[role="listbox"]')).toBeNull();
    expect(root.querySelector(".rec-cal-reset")).toBeNull();
  });

  it.each(["2024-02-31", "2025-01-01", "invalid"])(
    "recovers from %s",
    (value) => {
      mount(value);
      focused("2024-03-05");
      expect(root.querySelector('[aria-pressed="true"]')).toBeNull();
    }
  );
});
