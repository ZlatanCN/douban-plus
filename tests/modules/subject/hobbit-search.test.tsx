import { render } from "preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { HobbitChoice } from "@/domains/subject-discussions/hobbit-record";
import { SearchField } from "@/domains/subject-discussions/studio/hobbit-search";
import * as request from "@/shared/utils/request";

const field = {
  name: "birds",
  label: "鸟种",
  type: "bird",
  keyword: "bird",
  multiple: true,
  max: 100,
};
const bird = {
  id: "1",
  title: "白鹭",
  value: "1",
  cover_url: "https://img3.doubanio.com/view/photo/s.jpg",
  card_subtitle: "鹭科",
};
const other = { id: "2", title: "苍鹭" };
const root = document.createElement("div");
const onPick = vi.fn<(item: HobbitChoice) => void>();
const reply = (items: unknown[], start = 0, total = items.length) => ({
  finalUrl: "",
  responseText: JSON.stringify({ items, start, count: 10, total }),
  status: 200,
});
const get = (selector: string) => {
  const node = root.querySelector<HTMLElement>(selector);
  if (!node) {
    throw new Error(selector);
  }
  return node;
};
const tick = async (ms = 0) => {
  await Promise.resolve();
  await vi.advanceTimersByTimeAsync(ms);
};
const mount = async (
  selected: HobbitChoice[] = [],
  type = "bird",
  max = 100
) => {
  render(
    <SearchField
      ck="ck"
      id="42"
      city="深圳"
      field={{ ...field, type, keyword: type, max }}
      selected={selected}
      onPick={onPick}
    />,
    root
  );
  get("input").focus();
  await tick();
};
const key = async (name: string) => {
  get("input").dispatchEvent(
    new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })
  );
  await tick();
};

describe(SearchField, () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.append(root);
  });
  afterEach(() => {
    render(null, root);
    root.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
    onPick.mockReset();
  });

  it("renders subject covers, subtitles and a placeholder for missing covers", async () => {
    vi.spyOn(request, "gmGetResponse").mockResolvedValue(reply([bird, other]));
    await mount();
    expect(get("small").textContent).toBe("鹭科");
    expect(get("img").getAttribute("src")).toBe(bird.cover_url);
    expect(root.querySelectorAll(".rec-cover")).toHaveLength(1);
  });

  it("keeps previous results during retry and advances past duplicate pages to the end", async () => {
    const spy = vi
      .spyOn(request, "gmGetResponse")
      .mockResolvedValueOnce(reply([bird, bird], 0, 21))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(reply([bird], 10, 21))
      .mockResolvedValueOnce(reply([bird, other], 20, 21));
    await mount();
    const panel = get(".rec-panel");
    panel.dispatchEvent(new Event("scroll"));
    panel.dispatchEvent(new Event("scroll"));
    await tick();
    expect(get("button").textContent).toBe("重试");
    expect(root.querySelectorAll('[role="option"]')).toHaveLength(1);
    get("button").click();
    await tick();
    await key("ArrowDown");
    await key("ArrowDown");
    expect(
      spy.mock.calls.map(([url]) => new URL(url).searchParams.get("start"))
    ).toStrictEqual(["0", "10", "10", "20"]);
    expect(
      [...root.querySelectorAll('[role="option"], button')].map(
        (node) => node.textContent
      )
    ).toStrictEqual(["白鹭鹭科", "苍鹭"]);
    await key("ArrowDown");
    await key("Enter");
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining(other));
  });

  it("retries the initial request with Enter, shows empty results and closes on Escape", async () => {
    vi.spyOn(request, "gmGetResponse")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(reply([]));
    await mount();
    expect(root.textContent).toContain("搜索失败");
    await key("Enter");
    expect(root.textContent).toContain("没有匹配");
    await key("Escape");
    expect(get("input").getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(get("input"));
  });

  it.each([
    ["bird", 100],
    ["monument", 20],
  ] as const)(
    "blocks additions at the %s limit of %i while allowing removal",
    async (type, max) => {
      vi.spyOn(request, "gmGetResponse").mockResolvedValue(
        reply([bird, other])
      );
      const selected = Array.from({ length: max }, (_, i) => ({
        ...bird,
        id: String(i + 3),
      }));
      selected[0] = bird;
      await mount(selected, type, max);
      get('[aria-disabled="true"]').click();
      await key("ArrowUp");
      await key("Enter");
      expect(onPick).not.toHaveBeenCalled();
      await key("ArrowDown");
      expect(get("input").getAttribute("aria-activedescendant")).toBe(
        get('[aria-selected="true"]').id
      );
      await key("Enter");
      expect(onPick).toHaveBeenCalledWith(
        expect.objectContaining({ id: bird.id })
      );
      await key("Backspace");
      expect(onPick).toHaveBeenLastCalledWith(selected.at(-1));
    }
  );

  it("omits media for POIs and cancels a pending next page when the query changes", async () => {
    const late = Promise.withResolvers<ReturnType<typeof reply>>();
    const spy = vi
      .spyOn(request, "gmGetResponse")
      .mockResolvedValueOnce(reply([bird], 0, 30))
      .mockReturnValueOnce(late.promise)
      .mockResolvedValueOnce(reply([]));
    await mount([], "poi");
    expect(root.querySelector("img")).toBeNull();
    get("button").click();
    await tick();
    const input = root.querySelector("input");
    if (!input) {
      throw new Error("input");
    }
    input.value = "南山";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await tick(200);
    expect(spy.mock.calls[1][2]?.signal?.aborted).toBeTruthy();
    late.resolve(reply([other], 10, 30));
    await tick();
    expect(root.textContent).toContain("没有匹配");
    expect(root.querySelector('[role="option"]')).toBeNull();
  });
});
