import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

import {
  AtomicBlockCard,
  SlashCommandPalette,
  TextBlockEditor,
} from "@/domains/review-compose/studio-editor-canvas";
import { IconUndo, IconRedo } from "@/domains/review-compose/studio-icons";
import type { DiscussionComposeBlock } from "@/domains/subject-discussions/compose-document";

import {
  activeTags,
  cleanHtml,
  editorRange,
  insertText,
  newDiscussionParagraph,
  placeAtEnd,
  splitSelection,
  toggleInline,
} from "./discussion-editor-selection";
import type {
  DiscussionBookmark,
  TextBlock,
} from "./discussion-editor-selection";
import { commands, DiscussionTools } from "./discussion-editor-tools";
import type { Tool } from "./discussion-editor-tools";

type DiscussionEditorProps = {
  renderBody?: (body: ComponentChildren) => ComponentChildren;
  blocks: DiscussionComposeBlock[];
  nonce: number;
  onChange: (
    update: (previous: DiscussionComposeBlock[]) => DiscussionComposeBlock[]
  ) => void;
  onInsert: (
    item: "item" | "card" | "link",
    blockId: string | undefined,
    bookmark?: DiscussionBookmark
  ) => void;
  onRetryImage: (id: string) => void;
  onUpload: (files: readonly File[], anchor?: string) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  preview: boolean;
};
type Position = { left: number; top: number };
const blockStyle = (
  block: TextBlock,
  tool: TextBlock["type"] | NonNullable<TextBlock["format"]> | "center",
  reset = false
): TextBlock => {
  if (tool === "center") {
    const { alignment, ...rest } = block;
    return alignment ? rest : { ...rest, alignment: "center" };
  }
  const { format, type, ...rest } = block;
  if (reset) {
    rest.html = "";
  }
  if (tool === "ordered" || tool === "unordered" || tool === "highlight") {
    return {
      ...rest,
      type: "p",
      ...(format === tool && !reset ? {} : { format: tool }),
    };
  }
  return {
    ...rest,
    type: tool === "quote" && type === "quote" && !reset ? "p" : tool,
  };
};
const shortcuts = new Map<
  string,
  NonNullable<TextBlock["format"]> | TextBlock["type"]
>([
  ["##", "h2"],
  ["###", "h3"],
  ["####", "h4"],
  [">", "quote"],
  ["-", "unordered"],
  ["1.", "ordered"],
  ["!", "highlight"],
]);
const imageFiles = (files: FileList | undefined) =>
  [...(files ?? [])].filter((file) => file.type.startsWith("image/"));
const bookmarkFor = (editor: HTMLElement | undefined) => {
  const range = editor && editorRange(editor);
  return editor && range ? splitSelection(editor, range) : undefined;
};
const atBlockStart = (editor: HTMLElement, range: Range) => {
  const before = range.cloneRange();
  before.setStart(editor, 0);
  return !before.toString() && !before.cloneContents().querySelector("br");
};
const defaultBody = (body: ComponentChildren) => body;
const endsWithText = (blocks: DiscussionComposeBlock[]) => {
  const last = blocks.at(-1);
  return last && "html" in last;
};
const DiscussionEditor = ({
  renderBody = defaultBody,
  blocks,
  nonce,
  onChange,
  onInsert,
  onRetryImage,
  onUpload,
  preview,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: DiscussionEditorProps) => {
  const fileInput = useRef<HTMLInputElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string>();
  const [focus, setFocus] = useState<{
    blockId: string;
    nonce: number;
    position: "start" | "end";
  } | null>(null);
  const [heading, setHeading] = useState(false);
  const [drag, setDrag] = useState(false);
  const [slash, setSlash] = useState<(Position & { index: number }) | null>(
    null
  );
  const [bubble, setBubble] = useState<Position | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const activeBlock =
    blocks.find(
      (block): block is TextBlock => block.id === active && "html" in block
    ) ?? blocks.find((block): block is TextBlock => "html" in block);
  const activeEditor = () =>
    [
      ...(root.current?.querySelectorAll<HTMLElement>("[data-text-id]") ?? []),
    ].find((el) => el.dataset.textId === activeBlock?.id);
  const closeMenus = () => {
    setHeading(false);
    setSlash(null);
    setBubble(null);
  };
  useEffect(() => {
    const host = root.current;
    if (!host || preview) {
      closeMenus();
      return;
    }
    const doc = host.ownerDocument;
    const updateSelection = () => {
      const editor = host.querySelector<HTMLElement>("[data-text-id]:focus");
      const range = editor && editorRange(editor);
      setTags(editor && range ? activeTags(editor, range) : []);
      if (
        !range ||
        range.collapsed ||
        !range.toString() ||
        !range.getBoundingClientRect
      ) {
        setBubble(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      const box = host.getBoundingClientRect();
      setBubble({
        left: Math.max(
          70,
          Math.min(box.width - 70, rect.left - box.left + rect.width / 2)
        ),
        top: rect.top - box.top - 6,
      });
    };
    const dismiss = (event: Event) => {
      if (
        !event
          .composedPath()
          .some(
            (node) =>
              node instanceof Element &&
              node.matches(
                ".atv-rc-slash-menu,.atv-rc-heading-menu,.atv-rc-ribbon,.atv-rc-bubble-menu"
              )
          )
      ) {
        closeMenus();
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && (heading || slash || bubble)) {
        event.preventDefault();
        event.stopPropagation();
        closeMenus();
      }
    };
    doc.addEventListener("selectionchange", updateSelection);
    doc.addEventListener("pointerdown", dismiss);
    doc.addEventListener("keydown", escape, true);
    return () => {
      doc.removeEventListener("selectionchange", updateSelection);
      doc.removeEventListener("pointerdown", dismiss);
      doc.removeEventListener("keydown", escape, true);
    };
  }, [preview, heading, slash, bubble]);
  useEffect(() => {
    root.current
      ?.querySelector(".atv-rc-slash-item.is-selected")
      ?.scrollIntoView?.({ block: "nearest" });
  }, [slash]);
  const focusBlock = (blockId: string, position: "start" | "end" = "start") => {
    setActive(blockId);
    setFocus((prev) => ({ blockId, position, nonce: (prev?.nonce ?? 0) + 1 }));
  };
  const patch = (id: string, update: (block: TextBlock) => TextBlock) =>
    onChange((previous) =>
      previous.map((block) =>
        block.id === id && "html" in block ? update(block) : block
      )
    );
  const save = (id: string, editor: HTMLElement) => {
    const html = cleanHtml(editor);
    patch(id, (block) => ({ ...block, html }));
  };
  const openSlash = (editor: HTMLElement) => {
    const box = root.current?.getBoundingClientRect();
    if (!box) {
      return;
    }
    const rect = editor.getBoundingClientRect();
    setSlash({
      index: 0,
      left: Math.max(0, Math.min(box.width - 248, rect.left - box.left)),
      top:
        (rect.bottom + 320 > window.innerHeight && rect.top > 320
          ? rect.top - 316
          : rect.bottom + 4) - box.top,
    });
  };
  const separator = (anchor?: string, replace = false) => {
    const next = newDiscussionParagraph();
    const line = { type: "separator", id: crypto.randomUUID() } as const;
    onChange((previous) => {
      const index = previous.findIndex((block) => block.id === anchor);
      const start = index === -1 ? previous.length : index + (replace ? 0 : 1);
      return previous.toSpliced(start, replace ? 1 : 0, line, next);
    });
    focusBlock(next.id);
  };

  const apply = (tool: Tool) => {
    closeMenus();
    const editor = activeEditor();
    const id = activeBlock?.id;
    if (tool === "heading") {
      setHeading(!heading);
      return;
    }
    if (tool === "image") {
      fileInput.current?.click();
      return;
    }
    if (tool === "item" || tool === "card" || tool === "link") {
      onInsert(tool, id, tool === "card" ? undefined : bookmarkFor(editor));
      return;
    }
    if (tool === "separator") {
      separator(id, !editor?.textContent && Boolean(editor));
      return;
    }
    if (!id || !editor) {
      return;
    }
    if (tool === "break") {
      insertText(editor, "\n");
      save(id, editor);
      return;
    }
    if (tool === "bold" || tool === "strike" || tool === "mark") {
      toggleInline(editor, tool);
      save(id, editor);
      return;
    }
    patch(id, (block) => blockStyle(block, tool));
    if (!editorRange(editor)) {
      placeAtEnd(editor);
    }
  };
  const input = (block: TextBlock, editor: HTMLElement) => {
    const text = editor.textContent ?? "";
    if (text === "/") {
      editor.replaceChildren();
      openSlash(editor);
      save(block.id, editor);
      return;
    }
    setSlash(null);
    const style = shortcuts.get(text.slice(0, -1));
    if (style && /[ \u00A0]$/u.test(text)) {
      editor.replaceChildren();
      patch(block.id, (current) => blockStyle(current, style, true));
      return;
    }
    save(block.id, editor);
  };
  const keyDown = (
    event: KeyboardEvent,
    block: TextBlock,
    editor: HTMLElement
  ) => {
    if (event.isComposing) {
      return;
    }
    const { key } = event;
    if (slash) {
      if (key === "ArrowDown" || key === "ArrowUp") {
        event.preventDefault();
        setSlash({
          ...slash,
          index:
            (slash.index + (key === "ArrowDown" ? 1 : -1) + commands.length) %
            commands.length,
        });
        return;
      }
      if (key === "Enter" || key === "Tab") {
        event.preventDefault();
        apply(commands[slash.index]?.id ?? "h2");
        return;
      }
      setSlash(null);
    }
    if (event.ctrlKey || event.metaKey) {
      const letter = key.toLowerCase();
      if (letter === "b" || letter === "k") {
        event.preventDefault();
        apply(letter === "b" ? "bold" : "link");
      }
      if (letter === "z") {
        const run = event.shiftKey ? onRedo : onUndo;
        if (run) {
          event.preventDefault();
          run();
        }
      }
      return;
    }
    if (key === "Enter") {
      splitBlock(event, block, editor);
    }
    if (key === "Backspace") {
      mergeBlock(event, block, editor);
    }
  };
  const splitBlock = (
    event: KeyboardEvent,
    block: TextBlock,
    editor: HTMLElement
  ) => {
    event.preventDefault();
    if (event.shiftKey) {
      apply("break");
      return;
    }
    if (editor.textContent === "---") {
      separator(block.id, true);
      return;
    }
    if (!editor.textContent && (block.format || block.type === "quote")) {
      apply("p");
      return;
    }
    const parts = splitSelection(
      editor,
      editorRange(editor) ?? placeAtEnd(editor)
    );
    const next = newDiscussionParagraph();
    next.html = parts.after;
    if (block.format === "ordered" || block.format === "unordered") {
      next.format = block.format;
    }
    const range = editorRange(editor);
    if (range) {
      range.setEnd(editor, editor.childNodes.length);
      range.deleteContents();
    }
    onChange((previous) =>
      previous.flatMap<DiscussionComposeBlock>((item) =>
        item.id === block.id ? [{ ...block, html: parts.before }, next] : [item]
      )
    );
    focusBlock(next.id);
  };
  const mergeBlock = (
    event: KeyboardEvent,
    block: TextBlock,
    editor: HTMLElement
  ) => {
    const range = editorRange(editor);
    if (!range?.collapsed || !atBlockStart(editor, range)) {
      return;
    }
    if (block.format || block.type !== "p") {
      event.preventDefault();
      apply("p");
      return;
    }
    const previous = blocks[blocks.indexOf(block) - 1];
    if (!previous) {
      return;
    }
    event.preventDefault();
    if (!("html" in previous)) {
      onChange((items) => items.filter((item) => item.id !== previous.id));
      return;
    }
    const target = [
      ...(root.current?.querySelectorAll<HTMLElement>("[data-text-id]") ?? []),
    ].find((el) => el.dataset.textId === previous.id);
    if (!target) {
      return;
    }
    const boundary = target.childNodes.length;
    target.append(...editor.childNodes);
    const caret = placeAtEnd(target);
    caret.setStart(target, boundary);
    caret.collapse(true);
    const html = cleanHtml(target);
    onChange((items) =>
      items
        .filter((item) => item.id !== block.id)
        .map((item) => (item.id === previous.id ? { ...previous, html } : item))
    );
  };
  const upload = (files: FileList | undefined, id?: string) => {
    const images = imageFiles(files);
    if (images.length) {
      onUpload(images, id ?? activeBlock?.id);
    }
  };

  const ordinals: number[] = [];
  for (const block of blocks) {
    ordinals.push(
      "html" in block && block.format === "ordered"
        ? (ordinals.at(-1) ?? 0) + 1
        : 0
    );
  }
  return (
    <>
      {preview ? (
        <div />
      ) : (
        <DiscussionTools
          active={tags}
          block={activeBlock}
          apply={apply}
          open={heading}
          history={
            onUndo || onRedo ? (
              <>
                <button
                  class="atv-rc-tool-btn"
                  type="button"
                  aria-label="撤销"
                  disabled={!onUndo || canUndo === false}
                  onClick={onUndo}
                >
                  <IconUndo />
                </button>
                <button
                  class="atv-rc-tool-btn"
                  type="button"
                  aria-label="重做"
                  disabled={!onRedo || canRedo === false}
                  onClick={onRedo}
                >
                  <IconRedo />
                </button>
                <span class="atv-rc-ribbon-sep" />
              </>
            ) : null
          }
        >
          <input
            accept="image/*"
            hidden
            multiple
            onChange={(event) => {
              upload(event.currentTarget.files ?? undefined);
              event.currentTarget.value = "";
            }}
            ref={fileInput}
            type="file"
          />
        </DiscussionTools>
      )}
      {renderBody(
        <div
          class="atv-discussion-compose-blocks"
          key="discussion-blocks"
          ref={root}
          onDragOver={(event) => {
            if (!preview && event.dataTransfer?.types.includes("Files")) {
              event.preventDefault();
              setDrag(true);
            }
          }}
          onDragLeave={(event) => {
            if (
              !(
                event.relatedTarget instanceof Node &&
                event.currentTarget.contains(event.relatedTarget)
              )
            ) {
              setDrag(false);
            }
          }}
          onDrop={(event) => {
            if (preview) {
              return;
            }
            event.preventDefault();
            setDrag(false);
            const target =
              event.target instanceof Element
                ? event.target.closest<HTMLElement>("[data-block-id]")
                : null;
            upload(event.dataTransfer?.files, target?.dataset.blockId);
          }}
          onPaste={(event) => {
            if (
              preview ||
              !(event.target instanceof HTMLElement) ||
              !event.target.dataset.textId
            ) {
              return;
            }
            event.preventDefault();
            const files = imageFiles(event.clipboardData?.files);
            if (files.length) {
              onUpload(files, event.target.dataset.textId);
              return;
            }
            const text = event.clipboardData?.getData("text/plain");
            if (text) {
              insertText(event.target, text);
              save(event.target.dataset.textId, event.target);
            }
          }}
        >
          {blocks.map((block, index) => {
            const ordinal = ordinals[index];
            if (!("html" in block)) {
              return (
                <div data-block-id={block.id} key={block.id}>
                  <AtomicBlockCard
                    block={block}
                    preview={preview}
                    onDelete={(id) =>
                      onChange((items) =>
                        items.length === 1
                          ? [newDiscussionParagraph()]
                          : items.filter((item) => item.id !== id)
                      )
                    }
                    onImageCaption={(id, caption) =>
                      onChange((items) =>
                        items.map((item) =>
                          item.type === "image" && item.id === id
                            ? { ...item, caption }
                            : item
                        )
                      )
                    }
                    onRetryImage={onRetryImage}
                  />
                </div>
              );
            }
            const selected = !preview && block.id === activeBlock?.id;
            return (
              <div
                data-block-id={block.id}
                class={`atv-rc-block-row atv-discussion-compose-paragraph${selected ? " is-active-row" : ""}${block.format ? ` is-${block.format}` : ""}${block.alignment ? " is-centered" : ""}`}
                key={block.id}
              >
                {selected ? (
                  <button
                    class="atv-rc-gutter-plus"
                    type="button"
                    aria-label="快捷插入"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      const editor = activeEditor();
                      if (editor) {
                        editor.focus();
                        openSlash(editor);
                      }
                    }}
                  >
                    +
                  </button>
                ) : null}
                {ordinal || block.format === "unordered" ? (
                  <span
                    aria-hidden="true"
                    class="atv-discussion-compose-marker"
                  >
                    {ordinal ? `${ordinal}.` : "•"}
                  </span>
                ) : null}
                <TextBlockEditor
                  block={block}
                  discussionFormatting
                  domSyncNonce={nonce}
                  focusRequest={preview ? null : focus}
                  onFocusBlock={(id) => setActive(id)}
                  onInputBlock={input}
                  onKeyDownBlock={keyDown}
                  placeholder={
                    !preview && index === 0
                      ? "此刻你想要分享…（输入 / 呼出快捷插入，或直接 ⌘V 粘贴截图）"
                      : ""
                  }
                  readOnly={preview}
                />
              </div>
            );
          })}
          {!preview && !endsWithText(blocks) ? (
            <div class="atv-rc-block-row">
              <button
                class="atv-rc-tool-btn"
                type="button"
                aria-label="添加段落"
                title="添加段落"
                onClick={() => {
                  const next = newDiscussionParagraph();
                  onChange((items) => [...items, next]);
                  focusBlock(next.id);
                }}
              >
                +
              </button>
            </div>
          ) : null}
          {!preview && bubble ? (
            <div
              class="atv-rc-bubble-menu"
              style={{ left: bubble.left, top: bubble.top }}
            >
              <DiscussionTools
                active={tags}
                apply={apply}
                block={activeBlock}
                bubble
              />
            </div>
          ) : null}
          {!preview && slash ? (
            <SlashCommandPalette
              commands={commands}
              onSelect={apply}
              position={slash}
              selectedIndex={slash.index}
            />
          ) : null}
          {!preview && drag ? (
            <div class="atv-rc-drop-veil">松开即可将图片插入当前段落下方</div>
          ) : null}
        </div>
      )}
    </>
  );
};
export { DiscussionEditor, newDiscussionParagraph };
export { insertDiscussionLink } from "./discussion-editor-selection";
export type { DiscussionBookmark };
