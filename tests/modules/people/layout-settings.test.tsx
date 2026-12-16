import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { parseLayout } from "@/modules/people/settings/layout/layout";
import { LayoutSettingsPanel } from "@/modules/people/settings/layout/panel";
import { gmGetResponse, gmPostResponse } from "@/shared/utils/request";

import { buildDoc } from "../../helpers/doc";
import { renderIntoRoot } from "../../helpers/render";

vi.mock(import("@/shared/utils/request"));

const PROFILE = "https://www.douban.com/people/layout-test/";
const ORDER_URL = "https://www.douban.com/j/mine/page";
const RESTORE_URL = "https://www.douban.com/settings/page";
const BOOK =
  '<div class="sort" id="book"><h2>我读</h2><input id="extra" value=":reading"></div>';
const EMPTY = '<div class="sort" id="apps"></div>';
const NOTE = '<div class="sort vonly" id="note"><h2>日记</h2></div>';
const GROUP = '<div class="sort" id="group"><h2>小组</h2></div>';
const otherModules = [
  "doulist",
  "drama",
  "event",
  "game",
  "minisite",
  "movie",
  "music",
  "online",
  "photo",
  "podcasts",
  "review",
  "board",
];
const emptySlots = otherModules
  .map((id) => `<div class="sort" id="${id}"></div>`)
  .join("");
const profileHtml = (left: string, right: string, afterSlots = "") => `
  <div class="article">${left}</div>
  <div class="aside">${right}${emptySlots}${afterSlots}</div>
  <script src="https://asset.doubanio.com/cuphead/sns-static/legacy/misc/mine_dragdrop.5a89f.js"></script>
`;
const original = profileHtml(BOOK + EMPTY + NOTE, GROUP);
const response = (finalUrl: string, responseText: string) => ({
  finalUrl,
  responseText,
  status: 200,
});

let mounted: HTMLElement | undefined;

const openLayout = async () => {
  const report = vi.fn<(message: string, error?: boolean) => void>();
  const onProfileChanged = vi.fn<() => void>();
  const doc = buildDoc('<input name="ck" value="ck-layout">');
  await act(() => {
    mounted = renderIntoRoot(
      <LayoutSettingsPanel
        doc={doc}
        onProfileChanged={onProfileChanged}
        profileHref={PROFILE}
        report={report}
      />
    );
    document.body.append(mounted);
  });
  await vi.waitFor(() => {
    if (!mounted?.querySelector(".atv-layout-column")) {
      throw new Error(`Layout did not load: ${mounted?.textContent}`);
    }
  });
  return { onProfileChanged, report };
};

const button = (label: string): HTMLButtonElement => {
  const control = [...(mounted?.querySelectorAll("button") ?? [])].find(
    (item) =>
      (item.getAttribute("aria-label") ?? item.textContent?.trim()) === label
  );
  if (!control) {
    throw new Error(`Missing button ${label}`);
  }
  return control;
};

const click = async (label: string) => {
  await act(() => button(label).click());
};

const column = (side: "left" | "right"): HTMLElement => {
  const result =
    mounted?.querySelectorAll<HTMLElement>(".atv-layout-column")[
      side === "left" ? 0 : 1
    ];
  if (!result) {
    throw new Error(`Missing column ${side}`);
  }
  return result;
};

const ids = (side: "left" | "right") =>
  [...column(side).querySelectorAll<HTMLElement>("[data-layout-id]")].map(
    (row) => row.dataset.layoutId
  );

const dragTo = async (id: string, side: "left" | "right", y: number) => {
  const row = mounted?.querySelector(`[data-layout-id="${id}"]`);
  const target = column(side);
  for (const [index, item] of [...target.querySelectorAll("li")].entries()) {
    vi.spyOn(item, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, index * 40, 100, 40)
    );
  }
  const dataTransfer = new DataTransfer();
  // Happy DOM exposes DragEvent as Event, so use MouseEvent for coordinates.
  const dragEvent = (type: string) =>
    Object.assign(
      new MouseEvent(type, { bubbles: true, cancelable: true, clientY: y }),
      { dataTransfer }
    );
  await act(() => {
    row?.dispatchEvent(dragEvent("dragstart"));
  });
  const over = dragEvent("dragover");
  await act(() => {
    target.dispatchEvent(over);
  });
  await act(() => {
    target.dispatchEvent(dragEvent("drop"));
    row?.dispatchEvent(dragEvent("dragend"));
  });
  return over.defaultPrevented;
};

const post = (index: number) => {
  const [url, body] = vi.mocked(gmPostResponse).mock.calls[index] ?? [];
  return {
    body: Object.fromEntries(new URLSearchParams(body?.toString())),
    url,
  };
};

describe(LayoutSettingsPanel, () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(gmGetResponse).mockResolvedValue(response(PROFILE, original));
  });

  afterEach(() => {
    if (mounted) {
      render(null, mounted);
      mounted.remove();
      mounted = undefined;
    }
  });

  it("accepts a subset of native modules and labels an unfamiliar draggable module from its heading", () => {
    const layout = parseLayout(
      buildDoc(`
        <div class="article"><div class="sort" id="new"><h2>新模块 · 全部</h2></div></div>
        <div class="aside"></div>
        <script src="/mine_dragdrop.5a89f.js"></script>
      `)
    );
    expect(layout).toStrictEqual({
      left: [
        {
          empty: false,
          id: "new",
          label: "新模块",
          token: "new",
          verticalOnly: false,
        },
      ],
      right: [],
    });
  });

  it.each([
    [
      "empty columns",
      '<div class="article"></div><div class="aside"></div>',
      "豆瓣主页布局不完整",
    ],
    [
      "duplicate module IDs across columns",
      `<div class="article">${BOOK}</div><div class="aside">${BOOK}</div>`,
      "豆瓣主页布局不完整",
    ],
    [
      "a draggable module with a blank ID",
      '<div class="article"><div class="sort" id=" "></div></div><div class="aside"></div>',
      "豆瓣主页布局不完整",
    ],
    [
      "a missing sidebar",
      `<div class="article">${BOOK}</div>`,
      "未找到可编辑的豆瓣主页布局，请确认已登录",
    ],
  ])("rejects a native layout with %s", (_reason, columns, message) => {
    const script = '<script src="/mine_dragdrop.5a89f.js"></script>';
    expect(() => parseLayout(buildDoc(columns + script))).toThrow(message);
  });

  it("rejects a layout without the native drag-and-drop script", () => {
    const page = `<div class="article">${BOOK}</div><div class="aside"></div>`;
    expect(() => parseLayout(buildDoc(page))).toThrow(
      "未找到可编辑的豆瓣主页布局，请确认已登录"
    );
  });

  it("explains the column restriction next to the module name", async () => {
    await openLayout();
    const move = button("将 我的日记 移至右侧栏");
    expect(move.disabled).toBeTruthy();
    expect(move.closest("li")?.textContent).toContain("仅限本栏");
  });

  it("filters empty modules without dropping them from the native order and supports undo", async () => {
    await openLayout();
    expect({
      left: ids("left"),
      saveDisabled: button("保存更改").disabled,
      swapDisabled: button("将 我的日记 移至右侧栏").disabled,
    }).toStrictEqual({
      left: ["book", "note"],
      saveDisabled: true,
      swapDisabled: true,
    });
    await click("下移 我读（读书）");
    expect(document.activeElement).toBe(button("上移 我读（读书）"));
    await click("显示全部 16 个模块");
    expect(ids("left")).toStrictEqual(["note", "apps", "book"]);
    await click("撤销");
    expect(ids("left")).toStrictEqual(["book", "apps", "note"]);
    await click("隐藏空模块");
    expect({
      left: ids("left"),
      posts: vi.mocked(gmPostResponse).mock.calls,
      saveDisabled: button("保存更改").disabled,
    }).toStrictEqual({ left: ["book", "note"], posts: [], saveDisabled: true });
  });

  it("handles native drag in and across columns and rejects cross-column drops for vertical-only modules", async () => {
    await openLayout();
    await expect(dragTo("note", "right", 10)).resolves.toBeFalsy();
    await expect(dragTo("note", "left", 10)).resolves.toBeTruthy();
    expect(ids("left")).toStrictEqual(["note", "book"]);
    await expect(dragTo("book", "right", 10)).resolves.toBeTruthy();
    expect({ left: ids("left"), right: ids("right") }).toStrictEqual({
      left: ["note"],
      right: ["book", "group"],
    });
  });

  it("sends the native payload with extra tokens and reports only after the server order is confirmed", async () => {
    const { onProfileChanged, report } = await openLayout();
    await click("将 我读（读书） 移至右侧栏");
    vi.mocked(gmPostResponse).mockResolvedValue(response(ORDER_URL, ""));
    await click("保存更改");
    await vi.waitFor(() =>
      expect(report).toHaveBeenCalledWith("未能确认保存，已保留布局草稿", true)
    );
    expect(post(0)).toStrictEqual({
      body: {
        ck: "ck-layout",
        layout: `l:apps,note;r:group,${otherModules.join(",")},book:reading`,
      },
      url: ORDER_URL,
    });
    expect({
      refreshes: onProfileChanged.mock.calls.length,
      right: ids("right"),
      saveDisabled: button("保存更改").disabled,
    }).toStrictEqual({
      refreshes: 0,
      right: ["group", "book"],
      saveDisabled: false,
    });

    vi.mocked(gmGetResponse).mockResolvedValue(
      response(PROFILE, profileHtml(EMPTY + NOTE, GROUP, BOOK))
    );
    await click("保存更改");
    await vi.waitFor(() =>
      expect(report).toHaveBeenLastCalledWith("已保存页面布局")
    );
    expect({
      refreshes: onProfileChanged.mock.calls.length,
      saveDisabled: button("保存更改").disabled,
    }).toStrictEqual({ refreshes: 1, saveDisabled: true });
  });

  it.each(["save", "restore"] as const)(
    "ignores a late %s result after the layout panel closes",
    async (action) => {
      const { onProfileChanged, report } = await openLayout();
      const pending = Promise.withResolvers<ReturnType<typeof response>>();
      vi.mocked(gmPostResponse).mockResolvedValue(response(ORDER_URL, ""));
      if (action === "save") {
        vi.mocked(gmGetResponse).mockReturnValueOnce(pending.promise);
        await click("将 我读（读书） 移至右侧栏");
        await click("保存更改");
      } else {
        vi.mocked(gmPostResponse).mockReturnValueOnce(pending.promise);
        await click("恢复初始布局");
        await click("确认恢复");
      }
      const root = mounted;
      if (!root) {
        throw new Error("Missing layout panel");
      }
      await act(() => render(null, root));
      await act(async () => {
        if (action === "save") {
          pending.resolve(
            response(PROFILE, profileHtml(EMPTY + NOTE, GROUP, BOOK))
          );
        } else {
          pending.reject(new Error("Network failure"));
        }
        await pending.promise.catch(() => null);
      });
      expect(report).not.toHaveBeenCalled();
      expect(onProfileChanged).not.toHaveBeenCalled();
    }
  );

  it("only restores after confirmation and returns focus on cancel", async () => {
    await openLayout();
    await click("恢复初始布局");
    await click("取消");
    expect(gmPostResponse).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button("恢复初始布局"));
  });

  it("preserves the draft after a failed restore and reloads the native default on retry", async () => {
    const { onProfileChanged, report } = await openLayout();
    await click("将 我读（读书） 移至右侧栏");
    vi.mocked(gmPostResponse).mockResolvedValueOnce(
      response("https://accounts.douban.com/passport/login", "")
    );
    await click("恢复初始布局");
    await click("确认恢复");
    await vi.waitFor(() =>
      expect(report).toHaveBeenCalledWith("恢复初始布局失败，请重试", true)
    );
    expect({
      refreshes: onProfileChanged.mock.calls.length,
      right: ids("right"),
    }).toStrictEqual({ refreshes: 0, right: ["group", "book"] });

    vi.mocked(gmPostResponse).mockResolvedValueOnce(
      response(RESTORE_URL, '<form><input name="restore_submit"></form>')
    );
    vi.mocked(gmGetResponse).mockResolvedValue(
      response(PROFILE, profileHtml(NOTE + BOOK + EMPTY, GROUP))
    );
    await click("恢复初始布局");
    await click("确认恢复");
    await vi.waitFor(() =>
      expect(report).toHaveBeenLastCalledWith("已恢复豆瓣初始页面布局")
    );
    expect(post(1)).toStrictEqual({
      body: { ck: "ck-layout", restore_submit: "恢复到初始布局设置" },
      url: RESTORE_URL,
    });
    expect({
      left: ids("left"),
      refreshes: onProfileChanged.mock.calls.length,
      right: ids("right"),
      saveDisabled: button("保存更改").disabled,
    }).toStrictEqual({
      left: ["note", "book"],
      refreshes: 1,
      right: ["group"],
      saveDisabled: true,
    });
  });
});
