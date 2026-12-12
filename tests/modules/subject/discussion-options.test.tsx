import { render } from "preact";
import { useState } from "preact/hooks";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createDiscussionAnthology,
  deleteDiscussionAnthology,
} from "@/domains/subject-discussions/anthology-api";
import type { DiscussionComposeSession } from "@/domains/subject-discussions/compose-api";
import {
  getDiscussionHobbit,
  listDiscussionHobbits,
  listDiscussionAnthologies,
  searchDiscussionHashtags,
} from "@/domains/subject-discussions/compose-options";
import { getHobbitFields } from "@/domains/subject-discussions/hobbit-record";
import type { DiscussionDraft } from "@/domains/subject-discussions/studio/discussion-drafts";
import {
  DiscussionSettings,
  DiscussionTags,
  DiscussionTarget,
  dismissDiscussionOptions,
} from "@/domains/subject-discussions/studio/discussion-options";

vi.mock(
  import("@/domains/subject-discussions/hobbit-record"),
  async (original) => ({
    ...(await original()),
    getHobbitFields: vi.fn<typeof getHobbitFields>(),
  })
);
vi.mock(
  import("@/domains/subject-discussions/compose-options"),
  async (original) => ({
    ...(await original()),
    getDiscussionHobbit: vi.fn<typeof getDiscussionHobbit>(),
    listDiscussionHobbits: vi.fn<typeof listDiscussionHobbits>(),
    listDiscussionAnthologies: vi.fn<typeof listDiscussionAnthologies>(),
    searchDiscussionHashtags: vi.fn<typeof searchDiscussionHashtags>(),
  })
);

vi.mock(import("@/domains/subject-discussions/anthology-api"), () => ({
  createDiscussionAnthology: vi.fn<typeof createDiscussionAnthology>(),
  deleteDiscussionAnthology: vi.fn<typeof deleteDiscussionAnthology>(),
}));
const root = document.createElement("div");
const session: DiscussionComposeSession = {
  kind: "forum",
  id: "1",
  ck: "token",
  href: "",
  uploadAuthToken: "",
  title: "电影",
  tabs: [],
  episodes: [],
};
const draft: DiscussionDraft = {
  title: "",
  blocks: [],
  episode: "",
  tab: "",
  tags: [],
  anthologyId: "",
  sendStatus: true,
  original: false,
  explanations: ["N"],
};
const mount = (
  overrides: Partial<DiscussionComposeSession> = {},
  userId = "123"
) => {
  const changes = vi.fn<(patch: Partial<DiscussionDraft>) => void>();
  const Harness = () => {
    const [doc, setDoc] = useState(draft);
    const props = {
      session: { ...session, ...overrides },
      doc,
      userId,
      onChange: (patch: Partial<DiscussionDraft>) => {
        changes(patch);
        setDoc({ ...doc, ...patch });
      },
    };
    return (
      <>
        <DiscussionTarget {...props} />
        <DiscussionTags {...props} />
        <DiscussionSettings {...props} />
      </>
    );
  };
  document.body.append(root);
  act(() => render(<Harness />, root));
  return changes;
};
const click = (name: string) => {
  const button = [...root.querySelectorAll("button")].find(
    (item) =>
      item.getAttribute("aria-label") === name || item.textContent === name
  );
  if (!button) {
    throw new Error(`Missing button ${name}`);
  }
  act(() => button.click());
};
const enter = (value: string) => {
  const input = root.querySelector("input");
  if (!input) {
    throw new Error("Missing tag input");
  }
  act(() => {
    input.value = value;
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  return input;
};
const key = (input: HTMLElement, name: string, isComposing = false) => {
  const event = new KeyboardEvent("keydown", {
    key: name,
    bubbles: true,
    cancelable: true,
    isComposing,
  });
  act(() => {
    input.dispatchEvent(event);
  });
  return event;
};

describe("discussion options", () => {
  afterEach(() => {
    act(() => render(null, root));
    root.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.resetAllMocks();
  });

  it("keeps native season and tab IDs separate in groups", () => {
    const changes = mount({
      kind: "group",
      tabs: [{ label: "剧情", id: "t1" }],
      episodes: [{ label: "整季", season: "第二季", id: "s2" }],
    });
    click("剧情");
    expect(changes).toHaveBeenCalledWith({ tab: "t1" });
    const select = root.querySelector("select");
    if (!select) {
      throw new Error("Missing episode selector");
    }
    expect(select.textContent).toContain("第二季 整季");
    act(() => {
      select.value = "s2";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(changes).toHaveBeenLastCalledWith({ episode: "s2" });
    click("剧情");
    expect(changes).toHaveBeenLastCalledWith({ tab: "" });
    expect(select.value).toBe("s2");
  });

  it("shows the full series option for TV and hides anthologies without a viewer", () => {
    mount({ episodes: [{ label: "第1集", id: "1" }] }, "");
    expect(root.querySelector("select")?.value).toBe("");
    expect(root.textContent).toContain("整部剧");
    expect(root.textContent).not.toContain("收到文集");
  });

  it("requires a visible section, accepts an empty record, then removes it", async () => {
    vi.mocked(getHobbitFields).mockResolvedValue([
      { name: "checkin_day", label: "日期", type: "date" },
    ]);
    vi.mocked(listDiscussionHobbits).mockResolvedValue({
      items: [{ id: "50337", title: "看电影", joined: false, count: 0 }],
      next: undefined,
    });
    vi.mocked(getDiscussionHobbit).mockResolvedValue({
      id: "50337",
      title: "看电影",
      sections: [{ id: "1159", label: "聊新片" }],
    });
    const changes = mount({ kind: "group" });
    expect(root.textContent).toContain("收到文集");
    click("记到小事");
    await vi.waitFor(() => expect(root.textContent).toContain("看电影"));
    click("看电影");
    await vi.waitFor(() => expect(root.textContent).toContain("聊新片"));
    click("确定");
    expect(changes).not.toHaveBeenCalled();
    act(() => root.querySelector<HTMLInputElement>(".rec-head input")?.click());
    await vi.waitFor(() => expect(root.textContent).toContain("日期"));
    click("聊新片");
    click("确定");
    expect(changes).toHaveBeenLastCalledWith({
      hobbit: expect.objectContaining({
        id: "50337",
        title: "看电影",
        sectionId: "1159",
      }),
    });
    click("看电影");
    click("取消关联小事");
    expect(changes).toHaveBeenLastCalledWith({ hobbit: undefined });
  });

  it("keeps invalid edits local and restores the confirmed values on reselection", async () => {
    vi.mocked(getHobbitFields).mockResolvedValue([
      { name: "checkin_day", label: "日期", type: "date", required: true },
      { name: "book", label: "图书", type: "subject_book", keyword: "book" },
      { name: "percent", label: "进度", type: "int", min: 0, max: 100 },
    ]);
    vi.mocked(listDiscussionHobbits).mockResolvedValue({
      items: [{ id: "99", title: "读书", joined: true, count: 8 }],
      next: undefined,
    });
    vi.mocked(getDiscussionHobbit).mockResolvedValue({
      id: "99",
      title: "读书",
      sections: [],
    });
    const changes = mount({ kind: "group" });
    click("记到小事");
    const choose = async () => {
      await vi.waitFor(() => expect(root.querySelector(".row")).toBeTruthy());
      act(() => root.querySelector<HTMLButtonElement>(".atv-hp .row")?.click());
      await vi.waitFor(() =>
        expect(root.textContent).toContain("这条小事没有分区")
      );
    };
    await choose();
    act(() => root.querySelector<HTMLInputElement>(".rec-head input")?.click());
    const progress = () =>
      root.querySelector<HTMLInputElement>('[aria-label="进度"]');
    const type = (v: string) => {
      const field = progress();
      if (!field) {
        throw new Error("missing progress");
      }
      act(() => {
        field.value = v;
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    type("101");
    click("确定");
    expect([root.textContent, changes.mock.calls]).toStrictEqual([
      expect.stringContaining("进度不能大于 100"),
      [],
    ]);
    type("0");
    act(() =>
      root.querySelector<HTMLButtonElement>(".rec-date button")?.click()
    );
    click("清空日期");
    click("确定");
    expect(root.textContent).toContain("请填写日期");
    type("1");
    type("0");
    click("确定");
    expect(changes).toHaveBeenLastCalledWith({
      hobbit: expect.objectContaining({
        values: {
          percent: "0",
          checkin_day: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/u),
        },
      }),
    });
    click("读书");
    click("重新选择小事");
    await choose();
    expect(progress()?.value).toBe("0");
    type("40");
    click("关闭");
    click("读书");
    click("编辑小事");
    await vi.waitFor(() => expect(progress()?.value).toBe("0"));
    click("关闭");
    expect(changes).toHaveBeenCalledOnce();
  });

  it("respects IME, deduplicates custom tags and cancels Escape", () => {
    const changes = mount();
    click("添加话题");
    const input = enter(" #沙丘# ");
    key(input, "Enter", true);
    expect(changes).not.toHaveBeenCalled();
    key(input, "Enter");
    click("添加话题");
    key(enter("沙丘"), "Enter");
    click("添加话题");
    expect(key(enter("取消"), "Escape").defaultPrevented).toBeTruthy();
    expect(changes).toHaveBeenCalledExactlyOnceWith({ tags: ["沙丘"] });
  });

  it("commits tags on blur and removes individual tags", () => {
    const changes = mount();
    click("添加话题");
    key(enter("沙丘"), "Enter");
    click("添加话题");
    const custom = enter("科幻");
    act(() => custom.blur());
    expect(changes).toHaveBeenLastCalledWith({ tags: ["沙丘", "科幻"] });
    click("移除话题 沙丘");
    expect(changes).toHaveBeenLastCalledWith({ tags: ["科幻"] });
  });

  it("aborts stale suggestions and selects a suggestion by keyboard", async () => {
    vi.useFakeTimers();
    const search = vi.mocked(searchDiscussionHashtags);
    search
      .mockResolvedValueOnce({ items: [{ name: "旧话题" }] })
      .mockResolvedValueOnce({ items: [{ name: "科幻电影" }] });
    const changes = mount();
    click("添加话题");
    enter("旧");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(201);
    });
    const input = enter("科幻");
    expect(search.mock.calls[0]?.[1]?.aborted).toBeTruthy();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(201);
    });
    expect(root.textContent).not.toContain("旧话题");
    key(input, "ArrowDown");
    key(input, "Enter");
    expect(changes).toHaveBeenLastCalledWith({ tags: ["科幻电影"] });
  });

  it("pages through anthologies, selects by ID, and clears the selection", async () => {
    const list = vi.mocked(listDiscussionAnthologies);
    list
      .mockResolvedValueOnce({
        count: 10,
        start: 0,
        total: 11,
        doulists: [{ id: 1, title: "电影" }],
      })
      .mockResolvedValueOnce({
        count: 10,
        start: 10,
        total: 11,
        doulists: [{ id: 2, title: "观影笔记" }],
      });
    const changes = mount();
    expect(list).not.toHaveBeenCalled();
    click("收到文集");
    await vi.waitFor(() => expect(root.textContent).toContain("更多文集"));
    click("更多文集");
    await vi.waitFor(() => expect(root.textContent).toContain("观影笔记"));
    expect(list.mock.calls[1]?.[0]).toStrictEqual({
      ck: "token",
      userId: "123",
      start: 10,
      count: 10,
    });
    click("观影笔记");
    expect(changes).toHaveBeenLastCalledWith({ anthologyId: "2" });
    click("观影笔记");
    click("不收入文集");
    expect(changes).toHaveBeenLastCalledWith({ anthologyId: "" });
  });

  it("requires a cover and creates and selects an anthology from the empty panel", async () => {
    vi.mocked(listDiscussionAnthologies).mockResolvedValue({
      count: 10,
      start: 0,
      total: 0,
      doulists: [],
    });
    vi.mocked(createDiscussionAnthology).mockResolvedValue({
      id: "88",
      title: "随笔",
    });
    const changes = mount();
    click("收到文集");
    await vi.waitFor(() => expect(root.textContent).toContain("暂无文集"));
    click("创建文集");
    const name = root.querySelector<HTMLInputElement>(
      'input[aria-label="文集名称"]'
    );
    const file = root.querySelector<HTMLInputElement>("input[type=file]");
    if (!name || !file) {
      throw new Error("Missing form");
    }
    act(() => {
      name.value = "随笔";
      name.dispatchEvent(new Event("input"));
    });
    expect(
      root.querySelector<HTMLButtonElement>("button[type=submit]")?.disabled
    ).toBeTruthy();
    const image = new File(["photo"], "a.jpg", { type: "image/jpeg" });
    Object.defineProperty(file, "files", { value: [image] });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:test");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    act(() => {
      file.dispatchEvent(new Event("change"));
    });
    const preview = root.querySelector("img");
    if (!preview) {
      throw new Error("Missing preview");
    }
    Object.defineProperties(preview, {
      naturalWidth: { value: 10 },
      naturalHeight: { value: 10 },
    });
    act(() => {
      preview.dispatchEvent(new Event("load"));
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      Object.assign(Object.create(null), {
        fillRect: vi.fn<() => void>(),
        drawImage: vi.fn<() => void>(),
      })
    );
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) =>
      done(image)
    );
    act(() => {
      root
        .querySelector("form")
        ?.dispatchEvent(new Event("submit", { cancelable: true }));
    });
    await vi.waitFor(() =>
      expect(changes).toHaveBeenCalledWith({ anthologyId: "88" })
    );
    expect(root.textContent).toContain("随笔");
  });

  it("retains a selected anthology on failed removal, then clears it after confirmation", async () => {
    vi.mocked(listDiscussionAnthologies).mockResolvedValue({
      count: 10,
      start: 0,
      total: 1,
      doulists: [{ id: "28", title: "随笔" }],
    });
    vi.mocked(deleteDiscussionAnthology)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce();
    const changes = mount();
    click("收到文集");
    await vi.waitFor(() => expect(root.textContent).toContain("随笔"));
    click("随笔");
    click("随笔");
    click("删除文集「随笔」");
    click("取消");
    expect(deleteDiscussionAnthology).not.toHaveBeenCalled();
    click("删除文集「随笔」");
    click("确认删除");
    await vi.waitFor(() => expect(root.textContent).toContain("未能确认删除"));
    expect(changes).toHaveBeenLastCalledWith({ anthologyId: "28" });
    click("确认删除");
    await vi.waitFor(() =>
      expect(changes).toHaveBeenLastCalledWith({ anthologyId: "" })
    );
    expect(root.textContent).toContain("暂无文集");
  });

  it("retries failed anthology lookup without changing the draft", async () => {
    const list = vi.mocked(listDiscussionAnthologies);
    list.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({
      count: 10,
      start: 0,
      total: 1,
      doulists: [{ id: "28", title: "随笔" }],
    });
    const changes = mount();
    click("收到文集");
    await vi.waitFor(() => expect(root.textContent).toContain("获取文集失败"));
    click("重试");
    await vi.waitFor(() => expect(root.textContent).toContain("随笔"));
    expect(changes).not.toHaveBeenCalled();
  });

  it("picks the clicked suggestion instead of committing the search query", async () => {
    vi.useFakeTimers();
    vi.mocked(searchDiscussionHashtags).mockResolvedValueOnce({
      items: [{ name: "科幻电影" }],
    });
    const changes = mount();
    click("添加话题");
    enter("科幻");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(201);
    });
    const down = new MouseEvent("mousedown", {
      cancelable: true,
      bubbles: true,
    });
    root.querySelector('[role="option"]')?.dispatchEvent(down);
    expect(down.defaultPrevented).toBeTruthy();
    click("#科幻电影#");
    expect(changes).toHaveBeenCalledExactlyOnceWith({ tags: ["科幻电影"] });
  });

  it("updates original and sync only when checked", () => {
    const changes = mount();
    click("发布设置");
    click("《豆瓣原创内容说明》");
    expect(changes).not.toHaveBeenCalled();
    for (const box of root.querySelectorAll("input")) {
      act(() => box.click());
    }
    expect(changes).toHaveBeenCalledWith({ sendStatus: false });
    expect(changes).toHaveBeenCalledWith({ original: true });
  });

  it("excludes N from multi-selection and counts active explanations", () => {
    const changes = mount();
    click("发布设置");
    click("含AI生成内容");
    click("含虚构内容");
    expect(changes).toHaveBeenLastCalledWith({ explanations: ["A", "X"] });
    expect(root.querySelector(".atv-rc-badge-num")?.textContent).toBe("2");
    click("无需标注");
    expect(changes).toHaveBeenLastCalledWith({ explanations: ["N"] });
  });

  it("consumes only the first Escape and restores focus", () => {
    mount();
    click("发布设置");
    act(() => {
      expect(dismissDiscussionOptions(root)).toBeTruthy();
    });
    expect(document.activeElement?.getAttribute("aria-label")).toBe("发布设置");
    expect(dismissDiscussionOptions(root)).toBeFalsy();
  });
});
