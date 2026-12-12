import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, describe, expect, it, vi } from "vitest";

import { searchHobbitChoices } from "@/domains/subject-discussions/hobbit-record";
import type {
  HobbitField,
  HobbitValues,
} from "@/domains/subject-discussions/hobbit-record";
import { HobbitRecordForm } from "@/domains/subject-discussions/studio/hobbit-record-form";

vi.mock(import("@/domains/subject-discussions/hobbit-record"), () => ({
  searchHobbitChoices: vi.fn<typeof searchHobbitChoices>(),
}));
vi.mock(
  import("@/domains/subject-discussions/hobbit-city"),
  async (original) => ({
    ...(await original()),
    fetchHotCities: () =>
      Promise.resolve([
        {
          name: "北京",
          id: "108288",
          label: "北京",
          aliases: ["beijing"],
          children: [],
          branch: false,
        },
      ]),
    fetchRegions: () => Promise.resolve({ roots: [], hot: [] }),
  })
);
const search = vi.mocked(searchHobbitChoices);
const book = { id: "1", title: "三体", subtitle: "刘慈欣", value: "book:1" };
const fields: HobbitField[] = [
  { name: "day", label: "日期", type: "date" },
  { name: "km", type: "number", label: "距离", unit: "km" },
  { name: "books", type: "subject", label: "图书", multiple: true },
  { name: "place", type: "poi", label: "地点", unit: "个" },
];
const root = document.createElement("div");
const change = vi.fn<(values: HobbitValues) => void>();
const Harness = () => {
  const [city, setCity] = useState("深圳");
  const [values, setValues] = useState<HobbitValues>({});
  return (
    <div class="atv-hp">
      <HobbitRecordForm
        city={city}
        onCity={setCity}
        ck="ck"
        id="42"
        fields={fields}
        values={values}
        onChange={(next) => {
          change(next);
          setValues(next);
        }}
      />
    </div>
  );
};
const mount = () => {
  document.body.append(root);
  render(<Harness />, root);
};
const get = (selector: string) => {
  const el = root.querySelector<HTMLElement>(selector);
  if (!el) {
    throw new Error(selector);
  }
  return el;
};
const key = (node: HTMLElement, name: string) =>
  node.dispatchEvent(
    new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })
  );
const input = (name: string, value: string) => {
  const el = get(`[aria-label="${name}"]`);
  if (!(el instanceof HTMLInputElement)) {
    throw new TypeError(name);
  }
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  return el;
};
const tick = async (ms = 0) => {
  await Promise.resolve();
  await vi.advanceTimersByTimeAsync(ms);
};
describe(HobbitRecordForm, () => {
  afterEach(() => {
    render(null, root);
    root.remove();
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it("blocks future days and consumes nested Escape", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 2, 2, 0, 15));
    mount();
    const trigger = get('[aria-haspopup="dialog"]');
    trigger.click();
    await tick();
    expect(get('[aria-label="下一月"]').hasAttribute("disabled")).toBeTruthy();
    expect(get('[aria-label="3月3日"]').hasAttribute("disabled")).toBeTruthy();
    const bubble = vi.fn<() => void>();
    root.addEventListener("keydown", bubble, { once: true });
    expect(key(get('[aria-label="3月2日"]'), "Escape")).toBeFalsy();
    await tick();
    expect(bubble).not.toHaveBeenCalled();
    root.removeEventListener("keydown", bubble);
    expect(document.activeElement).toBe(trigger);
  });

  it("keeps decimal text and local leap days", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2024, 2, 2, 0, 15));
    mount();
    expect(get('[aria-label="距离"]').closest("label")?.textContent).toBe("km");
    input("距离", "1.20");
    await tick();
    get('[aria-haspopup="dialog"]').click();
    await tick();
    get('[aria-label="上一月"]').click();
    await tick();
    get('[aria-label="2月29日"]').click();
    await tick();
    expect(change).toHaveBeenLastCalledWith({ km: "1.20", day: "2024-02-29" });
    expect(root.querySelector('[role="dialog"]')).toBeNull();
  });

  it("debounces, aborts old queries, ignores late results and toggles multiple choices", async () => {
    vi.useFakeTimers();
    mount();
    const stale = Promise.withResolvers<(typeof book)[]>();
    search.mockReturnValueOnce(stale.promise).mockResolvedValue([book]);
    input("图书", "一");
    await tick(199);
    expect(search).not.toHaveBeenCalled();
    await tick(1);
    const signal = search.mock.calls[0]?.[1];
    const el = input("图书", "三");
    await tick(200);
    expect(signal?.aborted).toBeTruthy();
    stale.resolve([]);
    await tick();
    expect(get('[role="option"]').textContent).toContain("刘慈欣");
    key(el, "ArrowDown");
    await tick();
    key(el, "Enter");
    await tick();
    expect(change).toHaveBeenLastCalledWith({ books: [book] });
    get('[role="option"]').click();
    await tick();
    expect(change).toHaveBeenLastCalledWith({ books: [] });
  });

  it("uses the chosen city for POI and restores the input after clearing", async () => {
    vi.useFakeTimers();
    mount();
    search.mockResolvedValue([book]);
    get('[aria-label="当前城市：深圳"]').click();
    await tick();
    const city = [...root.querySelectorAll("button")].find(
      (button) => button.textContent === "北京"
    );
    city?.click();
    await tick();
    input("地点", "公园");
    await tick(200);
    expect(search).toHaveBeenCalledWith(
      { ck: "ck", id: "42", field: fields[3], city: "北京", q: "公园" },
      expect.any(AbortSignal)
    );
    get('[role="option"]').click();
    await tick();
    expect(change).toHaveBeenLastCalledWith({ place: [book] });
    expect(document.activeElement).toBe(get('[aria-label="清除三体"]'));
    get('[aria-label="清除三体"]').click();
    await tick();
    expect(document.activeElement).toBe(get('[aria-label="地点"]'));
  });

  it("clears a previous place when switching cities and hides count units", async () => {
    vi.useFakeTimers();
    search.mockResolvedValue([book]);
    mount();
    expect(root.textContent).not.toContain("地点(个)");
    input("地点", "公园");
    await tick(200);
    get('[role="option"]').click();
    await tick();
    get('[aria-label="当前城市：深圳"]').click();
    await tick();
    [...root.querySelectorAll("button")]
      .find((button) => button.textContent === "北京")
      ?.click();
    await tick();
    expect(change).toHaveBeenLastCalledWith({ place: [] });
    expect(root.querySelector('[aria-label="清除三体"]')).toBeNull();
  });

  it("shows empty and failed results and dismisses on an outside pointer", async () => {
    vi.useFakeTimers();
    mount();
    search
      .mockResolvedValueOnce([])
      .mockRejectedValueOnce(new Error("offline"));
    input("图书", "无");
    await tick(200);
    expect(root.textContent).toContain("没有匹配");
    input("图书", "错");
    await tick(200);
    expect(root.textContent).toContain("搜索失败");
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    await tick();
    expect(root.querySelector('[role="listbox"]')).toBeNull();
  });
});
