import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  readDiscussionBlocks,
  serializeDiscussionBlocks,
} from "@/domains/subject-discussions/compose-document";
import type { DiscussionComposeBlock } from "@/domains/subject-discussions/compose-document";
import {
  DiscussionEditor,
  insertDiscussionLink,
  newDiscussionParagraph,
} from "@/domains/subject-discussions/studio/discussion-editor";
import type { DiscussionBookmark } from "@/domains/subject-discussions/studio/discussion-editor";

const root = document.createElement("div");
const mount = (
  initial: DiscussionComposeBlock[] = [newDiscussionParagraph()]
) => {
  document.body.append(root);
  let blocks = initial;
  const onUpload = vi.fn<(files: readonly File[], anchor?: string) => void>();
  const onInsert =
    vi.fn<(kind: string, id?: string, bookmark?: DiscussionBookmark) => void>();
  const draw = (preview = false) =>
    render(
      <DiscussionEditor
        blocks={blocks}
        nonce={0}
        onChange={(update) => {
          blocks = update(blocks);
          draw();
        }}
        onInsert={onInsert}
        onRetryImage={vi.fn<(id: string) => void>()}
        onUpload={onUpload}
        preview={preview}
      />,
      root
    );
  act(() => draw());
  const editor = root.querySelector<HTMLElement>("[data-text-id]");
  if (!editor) {
    throw new Error("missing editor");
  }
  act(() => editor.focus());
  const input = (text: string) =>
    act(() => {
      editor.textContent = text;
      editor.dispatchEvent(new Event("input", { bubbles: true }));
    });
  const key = (name: string, options: KeyboardEventInit = {}) =>
    act(() => {
      editor.dispatchEvent(
        new KeyboardEvent("keydown", {
          bubbles: true,
          cancelable: true,
          key: name,
          ...options,
        })
      );
    });
  const click = (label: string) =>
    act(() => {
      const button = root.querySelector<HTMLButtonElement>(
        `button[aria-label="${label}"]`
      );
      if (!button) {
        throw new Error(label);
      }
      button.click();
    });
  const select = (start: number, end: number) => {
    const range = document.createRange();
    const node = editor.firstChild ?? editor;
    range.setStart(node, start);
    range.setEnd(node, end);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
  };
  return {
    blocks: () => blocks,
    click,
    editor,
    input,
    key,
    onInsert,
    onUpload,
    preview: () => act(() => draw(true)),
    select,
  };
};
describe("discussion DRE", () => {
  afterEach(() => {
    render(null, root);
    root.remove();
    window.getSelection()?.removeAllRanges();
  });

  it("exposes 15 tools, all heading levels, numbered lists, callouts and alignment", () => {
    const ui = mount();
    expect(root.querySelectorAll(".atv-rc-ribbon button")).toHaveLength(15);
    ui.click("段落与标题级别");
    expect(root.querySelectorAll(".atv-rc-heading-opt")).toHaveLength(4);
    ui.input("#### ");
    expect(ui.blocks()[0]).toMatchObject({ type: "h4", html: "" });
    ui.click("有序列表");
    ui.click("居中对齐");
    expect(ui.blocks()[0]).toMatchObject({
      alignment: "center",
      format: "ordered",
      type: "p",
    });
    ui.click("块高亮");
    expect(ui.blocks()[0]).toMatchObject({ format: "highlight" });
  });

  it("navigates slash commands and splits paragraphs at the caret", () => {
    const ui = mount();
    ui.input("/");
    ui.key("ArrowDown");
    ui.key("Enter");
    expect(ui.blocks()[0]).toMatchObject({ type: "h3", html: "" });
    ui.input("前后");
    ui.select(1, 1);
    ui.key("Enter");
    expect(ui.blocks()).toMatchObject([
      { html: "前" },
      { html: "后", type: "p" },
    ]);
  });

  it("replaces selected text with a native inline subject and keeps it on the next edit", () => {
    const ui = mount();
    ui.input("前中后");
    ui.select(1, 2);
    ui.click("添加行内条目");
    const [kind, id, bookmark] = ui.onInsert.mock.calls[0] ?? [];
    expect(kind).toBe("item");
    expect(bookmark?.text).toBe("中");
    const subject = {
      cover: "",
      id: "123",
      rating: null,
      summary: "",
      title: "电影",
      type: "movie",
      url: "https://movie.douban.com/subject/123/",
    };
    const raw = serializeDiscussionBlocks(
      insertDiscussionLink(
        ui.blocks(),
        id,
        "《电影》",
        subject.url,
        subject,
        bookmark
      )
    );
    expect(raw).toMatchObject({
      blocks: [{ text: "前《电影》后" }],
      entityMap: {
        1: { type: "SUBJECT", data: { display: "inline", id: "123" } },
      },
    });
    const restored = readDiscussionBlocks(raw);

    render(null, root);
    const next = mount(restored ?? []);
    expect(next.editor.querySelector("a")?.dataset.subject).toContain("电影");
    act(() => {
      next.editor.append("!");
      next.editor.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(serializeDiscussionBlocks(next.blocks())).toMatchObject({
      entityMap: { 1: { type: "SUBJECT" } },
    });
  });

  it("formats text, opens a link with the selection and does not edit in preview", () => {
    const ui = mount();
    ui.input("abcd");
    ui.select(1, 3);
    ui.key("b", { metaKey: true });
    ui.click("文字高亮");
    ui.click("删除线");
    ui.key("k", { ctrlKey: true });
    expect(ui.onInsert.mock.calls[0]?.[2]?.text).toBe("bc");
    expect(serializeDiscussionBlocks(ui.blocks())).toMatchObject({
      blocks: [
        {
          inlineStyleRanges: [
            { style: "BOLD" },
            { style: "MARK" },
            { style: "STRIKETHROUGH" },
          ],
          text: "abcd",
        },
      ],
    });
    ui.preview();
    expect(root.querySelector(".atv-rc-ribbon")).toBeNull();
    const preview = root.querySelector("p[data-text-id]");
    expect(preview?.getAttribute("contenteditable")).toBe("false");
    act(() => {
      preview?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true })
      );
    });
    expect(ui.blocks()).toHaveLength(1);
  });

  it("inserts a soft break, handles IME and consumes the separator shortcut", () => {
    const ui = mount();
    ui.input("ab");
    ui.select(1, 1);
    ui.key("Enter", { shiftKey: true });
    expect(ui.blocks()[0]).toMatchObject({ html: "a<br>b" });
    ui.input("---");
    ui.key("Enter", { isComposing: true });
    expect(ui.blocks()).toHaveLength(1);
    ui.key("Enter");
    expect(ui.blocks()).toMatchObject([{ type: "separator" }, { type: "p" }]);
  });

  it("routes pasted and dropped images to the target block", () => {
    const ui = mount();
    const file = new File(["image"], "image.png", { type: "image/png" });
    for (const type of ["paste", "drop"]) {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(
        event,
        type === "paste" ? "clipboardData" : "dataTransfer",
        { value: { files: [file] } }
      );
      act(() => {
        ui.editor.dispatchEvent(event);
      });
      expect(event.defaultPrevented).toBeTruthy();
    }
    expect(ui.onUpload).toHaveBeenCalledTimes(2);
    expect(ui.onUpload).toHaveBeenCalledWith([file], ui.blocks()[0]?.id);
  });
});
