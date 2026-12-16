import { render } from "preact";
import { useLayoutEffect } from "preact/hooks";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DiscussionComposeSession } from "@/domains/subject-discussions/compose-api";
import { serializeDiscussionBlocks } from "@/domains/subject-discussions/compose-document";
import {
  deleteDiscussionDraft,
  getDiscussionDraft,
  listDiscussionDrafts,
  saveDiscussionDraft,
} from "@/domains/subject-discussions/compose-options";
import { useDiscussionDrafts } from "@/domains/subject-discussions/studio/discussion-drafts";
import type { DiscussionDraft } from "@/domains/subject-discussions/studio/discussion-drafts";

vi.mock(import("@/domains/subject-discussions/compose-options"), () => ({
  getDiscussionDraft: vi.fn<typeof getDiscussionDraft>(),
  listDiscussionDrafts: vi.fn<typeof listDiscussionDrafts>(),
  saveDiscussionDraft: vi.fn<typeof saveDiscussionDraft>(),
  deleteDiscussionDraft: vi.fn<typeof deleteDiscussionDraft>(),
}));

const session: DiscussionComposeSession = {
  kind: "group",
  id: "10",
  ck: "private-ck",
  uploadAuthToken: "private-upload",
  href: "",
  title: "",
  tabs: [{ id: "20", label: "讨论" }],
  episodes: [{ id: "30", label: "第一集" }],
};
const blank: DiscussionDraft = {
  title: "",
  blocks: [],
  episode: "",
  tab: "",
  tags: [],
  anthologyId: "",
  original: false,
  sendStatus: true,
  explanations: [],
};
const edited: DiscussionDraft = {
  title: "本地标题",
  blocks: [{ id: "abc", type: "p", html: "正文" }],
  episode: "30",
  tab: "20",
  tags: ["电影"],
  anthologyId: "40",
  original: true,
  sendStatus: false,
  explanations: ["A"],
};
const remote = {
  id: 7,
  draft_props: {
    subtype: "group",
    group_id: "10",
    title: "云端标题",
    content: serializeDiscussionBlocks(edited.blocks),
    topic_tag_ids: [30, 20],
  },
};
const root = document.createElement("div");
const restore = vi.fn<(doc: DiscussionDraft) => void>();
let drafts: ReturnType<typeof useDiscussionDrafts>;
const Studio = ({
  doc,
  userId,
  target,
}: {
  doc: DiscussionDraft;
  userId: string;
  target: DiscussionComposeSession;
}) => {
  const controls = useDiscussionDrafts({
    doc,
    userId,
    session: target,
    onRestore: restore,
    disabled: false,
  });
  useLayoutEffect(() => {
    drafts = controls;
  }, [controls]);
  return (
    <>
      {controls.button}
      {controls.overlay}
    </>
  );
};
const mount = (doc = blank, userId = "1", target = session) =>
  act(() => render(<Studio doc={doc} target={target} userId={userId} />, root));
const click = async (label: string) => {
  const button = [...root.querySelectorAll("button")].find(
    (node) =>
      node.getAttribute("aria-label") === label ||
      node.textContent?.includes(label)
  );
  if (!button) {
    throw new Error(`找不到按钮 ${label}`);
  }
  await act(async () => {
    button.click();
    await Promise.resolve();
  });
};
const data = new Map<string, string>();
const storage = {
  getItem: vi.fn<Storage["getItem"]>((key: string) => data.get(key) ?? null),
  setItem: vi.fn<Storage["setItem"]>((key: string, value: string) =>
    data.set(key, value)
  ),
  removeItem: vi.fn<Storage["removeItem"]>((key: string) => data.delete(key)),
};
describe("discussion drafts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("localStorage", storage);
    vi.mocked(listDiscussionDrafts).mockResolvedValue({
      drafts: [
        { id: 7, title: "云端标题", group: { id: "10" }, subtype: "group" },
      ],
      total: 1,
    });
    vi.mocked(getDiscussionDraft).mockResolvedValue(remote);
    vi.mocked(saveDiscussionDraft).mockResolvedValue(remote);
    vi.mocked(deleteDiscussionDraft).mockResolvedValue(undefined);
  });
  afterEach(() => {
    render(null, root);
    data.clear();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it("keeps native notes separate and restores cloud notes privately", async () => {
    const target = {
      ...session,
      kind: "note" as const,
      tabs: [],
      episodes: [],
    };
    vi.mocked(listDiscussionDrafts).mockResolvedValue({
      drafts: [
        { id: 7, title: "日记草稿", subtype: "note" },
        { id: 8, title: "条目讨论", subtype: "subject_discussion" },
      ],
      total: 2,
    });
    vi.mocked(getDiscussionDraft).mockResolvedValue({
      id: 7,
      draft_props: {
        subtype: "note",
        title: "日记草稿",
        content: remote.draft_props.content,
      },
    });
    mount(blank, "1", target);
    await click("打开草稿箱");
    await click("条目讨论");
    expect(getDiscussionDraft).not.toHaveBeenCalled();
    await click("日记草稿");
    await click("确认恢复");
    expect(restore).toHaveBeenCalledWith(
      expect.objectContaining({ visibility: "private", title: "日记草稿" })
    );
    mount({ ...blank, title: "新日记", blocks: edited.blocks }, "1", target);
    await act(async () => {
      await drafts.save();
    });
    expect(saveDiscussionDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 7,
        draftProps: expect.objectContaining({
          subtype: "note",
          title: "新日记",
        }),
      }),
      expect.any(AbortSignal)
    );
  });

  it("autosaves a long note after five idle seconds and removes only the published draft", async () => {
    const target = {
      ...session,
      kind: "note" as const,
      tabs: [],
      episodes: [],
    };
    const draft = { ...blank, blocks: edited.blocks };
    const long = {
      ...draft,
      blocks: [{ id: "p", type: "p" as const, html: "日".repeat(51) }],
    };
    mount(blank, "1", target);
    mount(draft, "1", target);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5100);
    });
    expect(saveDiscussionDraft).not.toHaveBeenCalled();
    mount(long, "1", target);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4999);
    });
    expect(saveDiscussionDraft).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(saveDiscussionDraft).toHaveBeenCalledOnce();
    mount({ ...long, title: "修改" }, "1", target);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(saveDiscussionDraft).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: 7 }),
      expect.any(AbortSignal)
    );
    act(() => drafts.published());
    expect(deleteDiscussionDraft).toHaveBeenCalledWith({
      ck: session.ck,
      id: 7,
    });
  });

  it("debounces local edits without writing on mount", () => {
    mount();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(listDiscussionDrafts).not.toHaveBeenCalled();
    mount({ ...edited, title: "旧标题" });
    mount(edited);
    expect(drafts.dirty).toBeTruthy();
    act(() => {
      vi.advanceTimersByTime(650);
    });
    expect(storage.setItem).toHaveBeenCalledOnce();
    expect(saveDiscussionDraft).not.toHaveBeenCalled();
  });

  it("isolates accounts and targets and requires explicit restoration", async () => {
    mount();
    mount(edited);
    act(() => {
      vi.advanceTimersByTime(650);
    });
    mount(blank, "2");
    await click("打开草稿箱");
    expect(root.textContent).not.toContain("本地标题");
    mount(blank, "1", { ...session, id: "11" });
    await click("打开草稿箱");
    expect(root.textContent).not.toContain("本地标题");
    mount();
    await click("打开草稿箱");
    await click("本地标题");
    expect(restore).not.toHaveBeenCalled();
    await click("确认恢复");
    expect(restore).toHaveBeenCalledWith(edited);
  });

  it("excludes credentials and unfinished uploads and cancels queued writes on discard", async () => {
    mount();
    mount({
      ...edited,
      blocks: [
        ...edited.blocks,
        {
          id: "img",
          type: "image",
          status: "uploading",
          src: "blob:preview",
          caption: "",
          layout: "standard",
          progress: 5,
        },
      ],
    });
    act(() => {
      vi.advanceTimersByTime(700);
    });
    expect([...data.values()].join(",")).not.toMatch(/private-|blob:/u);
    await act(async () => {
      await expect(drafts.save()).resolves.toBeFalsy();
    });
    expect(saveDiscussionDraft).not.toHaveBeenCalled();
    mount(edited);
    act(() => {
      drafts.clear();
      vi.advanceTimersByTime(1000);
    });
    expect(data.size).toBe(0);
    expect(deleteDiscussionDraft).not.toHaveBeenCalled();
  });

  it("prevents empty saves and only reads the body when opening a summary", async () => {
    mount({ ...blank, blocks: [{ id: "1", type: "p", html: "<br>" }] });
    await click("打开草稿箱");
    expect(
      root.querySelector<HTMLButtonElement>('[aria-label="存新草稿"]')?.disabled
    ).toBeTruthy();
    expect(getDiscussionDraft).not.toHaveBeenCalled();
    vi.mocked(getDiscussionDraft).mockRejectedValueOnce(new Error("offline"));
    await click("云端标题");
    expect(restore).not.toHaveBeenCalled();
    await click("重试");
    await click("确认恢复");
    expect(restore).toHaveBeenCalledOnce();
  });

  it("paginates after retry and confirms restore", async () => {
    vi.mocked(listDiscussionDrafts)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({
        drafts: [
          {
            id: 7,
            subtype: "group",
            group: { id: "11" },
            title: "其他小组",
          },
        ],
        total: 11,
      });
    mount();
    await click("打开草稿箱");
    await click("重试");
    await click("其他小组");
    expect(restore).not.toHaveBeenCalled();
    await click("下一页");
    expect(listDiscussionDrafts).toHaveBeenLastCalledWith(
      { ck: session.ck, start: 10, count: 10 },
      expect.any(AbortSignal)
    );
    await click("云端标题");
    await click("确认恢复");
    expect(restore).toHaveBeenCalledWith({
      ...blank,
      title: "云端标题",
      blocks: edited.blocks,
      episode: "30",
      tab: "20",
    });
  });

  it("updates only the selected native draft unless saving a new copy", async () => {
    mount();
    await click("打开草稿箱");
    await click("云端标题");
    await click("确认恢复");
    mount(edited);
    await act(async () => {
      await expect(drafts.save()).resolves.toBeTruthy();
    });
    expect(saveDiscussionDraft).toHaveBeenCalledWith(
      {
        ck: session.ck,
        id: 7,
        draftProps: {
          ...remote.draft_props,
          title: edited.title,
          topic_tag_ids: ["30", "20"],
          image_ids: [],
          image_layout: undefined,
        },
      },
      expect.any(AbortSignal)
    );
    expect(drafts.dirty).toBeFalsy();
    await click("打开草稿箱");
    await click("存新草稿");
    expect(
      vi.mocked(saveDiscussionDraft).mock.lastCall?.[0].id
    ).toBeUndefined();
  });

  it("shows the shared skeleton while fetching an empty library", async () => {
    const pending =
      Promise.withResolvers<Awaited<ReturnType<typeof listDiscussionDrafts>>>();
    vi.mocked(listDiscussionDrafts).mockReturnValueOnce(pending.promise);
    mount();
    await click("打开草稿箱");
    expect(
      root.querySelector(".atv-studio-library-body .atv-library-skeleton")
    ).toBeTruthy();
    expect(root.textContent).not.toMatch(/加载|正在读取/u);
    await act(async () => {
      pending.resolve({ drafts: [], total: 0 });
      await pending.promise;
    });
    expect(root.textContent).toContain("暂无豆瓣草稿");
  });

  it("retries a new copy without overwriting the previous draft on failure", async () => {
    mount(edited);
    await act(async () => {
      await drafts.save();
    });
    const previous = [...data.values()];
    mount({ ...edited, title: "新标题" });
    await click("打开草稿箱");
    const pending = Promise.withResolvers<typeof remote>();
    vi.mocked(saveDiscussionDraft).mockReturnValueOnce(pending.promise);
    await click("存新草稿");
    expect(
      root.querySelector('[aria-label="存新草稿"][aria-busy="true"]')
    ).toBeTruthy();
    await act(async () => {
      pending.reject(new Error("offline"));
      await Promise.resolve();
    });
    expect([...data.values()]).toStrictEqual(previous);
    expect(root.textContent).toContain("云端标题");
    await click("重试");
    expect(
      vi.mocked(saveDiscussionDraft).mock.lastCall?.[0].id
    ).toBeUndefined();
    expect(drafts.dirty).toBeFalsy();
  });

  it("deletes only the local copy after confirmation and cancels pending writes", async () => {
    mount();
    mount(edited);
    act(() => {
      vi.advanceTimersByTime(650);
    });
    mount({ ...edited, title: "未保存修改" });
    await click("打开草稿箱");
    await click("删除本地草稿");
    await click("取消");
    expect(storage.removeItem).not.toHaveBeenCalled();
    await click("删除本地草稿");
    await click("确认删除");
    act(() => {
      vi.advanceTimersByTime(650);
    });
    expect(data.size).toBe(0);
    expect(drafts.dirty).toBeTruthy();
    expect(restore).not.toHaveBeenCalled();
    expect(deleteDiscussionDraft).not.toHaveBeenCalled();
  });

  it("keeps local deletion open for retry after a storage failure", async () => {
    mount();
    mount(edited);
    act(() => {
      vi.advanceTimersByTime(650);
    });
    await click("打开草稿箱");
    await click("删除本地草稿");
    storage.removeItem.mockImplementationOnce(() => {
      throw new Error("denied");
    });
    await click("确认删除");
    expect(root.textContent).toContain("删除本地草稿失败");
    expect(data.size).toBe(1);
    await click("确认删除");
    expect(data.size).toBe(0);
    expect(root.textContent).toContain("云端标题");
  });

  it("protects a newer local copy while confirmation is open", async () => {
    mount();
    mount(edited);
    act(() => {
      vi.advanceTimersByTime(650);
    });
    await click("打开草稿箱");
    await click("删除本地草稿");
    mount({ ...edited, title: "新版本" });
    act(() => {
      vi.advanceTimersByTime(650);
    });
    await click("确认删除");
    expect(storage.removeItem).not.toHaveBeenCalled();
    await click("取消");
    expect(root.textContent).toContain("新版本");
  });

  it("does not close on a stale save result", async () => {
    mount();
    mount(edited);
    const pending = drafts.save();
    mount({ ...edited, title: "新标题" });
    await act(async () => {
      await expect(pending).resolves.toBeFalsy();
    });
    expect(drafts.dirty).toBeTruthy();
  });

  it("detaches a deleted draft and keeps the editor and local copy", async () => {
    mount();
    await click("打开草稿箱");
    await click("云端标题");
    await click("确认恢复");
    mount(edited);
    await click("打开草稿箱");
    vi.mocked(listDiscussionDrafts).mockResolvedValue({ drafts: [], total: 0 });
    await click("删除草稿「云端标题」");
    await click("确认删除");
    expect(root.textContent).toContain("暂无豆瓣草稿");
    expect(root.textContent).toContain(edited.title);
    await act(async () => {
      await drafts.save();
    });
    expect(
      vi.mocked(saveDiscussionDraft).mock.lastCall?.[0].id
    ).toBeUndefined();
  });

  it("reports unsupported native content without replacing the editor", async () => {
    vi.mocked(getDiscussionDraft).mockResolvedValue({
      ...remote,
      draft_props: { ...remote.draft_props, content: { bad: true } },
    });
    mount();
    await click("打开草稿箱");
    await click("云端标题");
    expect(root.textContent).toContain("暂不支持此草稿格式");
    expect(restore).not.toHaveBeenCalled();
  });

  it("does not delete on cancel and surfaces a failed deletion", async () => {
    vi.mocked(deleteDiscussionDraft).mockRejectedValueOnce(
      new Error("offline")
    );
    mount();
    await click("打开草稿箱");
    await click("删除草稿「云端标题」");
    act(() => {
      drafts.closeOverlay();
    });
    expect(deleteDiscussionDraft).not.toHaveBeenCalled();
    await click("删除草稿「云端标题」");
    await click("确认删除");
    expect(root.textContent).toContain("删除豆瓣草稿失败");
    await click("确认删除");
    expect(deleteDiscussionDraft).toHaveBeenCalledTimes(2);
    expect(root.textContent).not.toContain("删除豆瓣草稿失败");
    expect(deleteDiscussionDraft).toHaveBeenCalledWith(
      { ck: session.ck, id: 7 },
      expect.any(AbortSignal)
    );
  });

  it("keeps unsaved changes on a failed save and uses forum episode tags", async () => {
    vi.mocked(saveDiscussionDraft).mockRejectedValueOnce(new Error("offline"));
    const forum = { ...session, kind: "forum" as const };
    mount(blank, "1", forum);
    mount(edited, "1", forum);
    await act(async () => {
      await expect(drafts.save()).resolves.toBeFalsy();
    });
    expect(drafts.dirty).toBeTruthy();
    expect(root.textContent).toContain("豆瓣草稿保存失败");
    expect(
      vi.mocked(saveDiscussionDraft).mock.lastCall?.[0].draftProps
    ).toMatchObject({ subtype: "subject_discussion", topic_tag_ids: ["30"] });
  });
});
