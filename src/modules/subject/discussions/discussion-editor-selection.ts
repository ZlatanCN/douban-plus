import type { SubjectSuggestItem } from "@/domains/review-compose/domain";
import type { DiscussionComposeBlock } from "@/domains/subject-discussions/compose-document";

type TextBlock = Extract<DiscussionComposeBlock, { html: string }>;
type DiscussionBookmark = { before: string; after: string; text: string };
const newDiscussionParagraph = (): TextBlock => ({
  html: "",
  id: crypto.randomUUID(),
  type: "p",
});
const editorRange = (editor: HTMLElement) => {
  const selection = editor.ownerDocument.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  return range && editor.contains(range.commonAncestorContainer) ? range : null;
};
const cleanHtml = (editor: HTMLElement) =>
  editor.innerHTML.replaceAll("\u200B", "");
const splitSelection = (
  editor: HTMLElement,
  range: Range
): DiscussionBookmark => {
  const left = range.cloneRange();
  left.collapse(true);
  left.setStart(editor, 0);
  const right = range.cloneRange();
  right.collapse(false);
  right.setEnd(editor, editor.childNodes.length);
  const serialize = (part: Range) => {
    const container = editor.ownerDocument.createElement("div");
    container.append(part.cloneContents());
    return cleanHtml(container);
  };
  return {
    before: serialize(left),
    after: serialize(right),
    text: range.toString(),
  };
};
const insertDiscussionLink = (
  blocks: readonly DiscussionComposeBlock[],
  anchor: string | undefined,
  text: string,
  url: string,
  subject?: SubjectSuggestItem,
  bookmark?: DiscussionBookmark
): DiscussionComposeBlock[] => {
  const link = document.createElement("a");
  link.href = url;
  link.append(text || url);
  if (subject) {
    const { id, title, type } = subject;
    link.dataset.subject = JSON.stringify({ id, title, type, url });
  }
  const target = blocks.find(
    (block): block is TextBlock => block.id === anchor && "html" in block
  );
  if (!target) {
    return [...blocks, { ...newDiscussionParagraph(), html: link.outerHTML }];
  }
  const html =
    (bookmark?.before ?? target.html) +
    link.outerHTML +
    (bookmark?.after ?? "");
  return blocks.map((block) =>
    block === target ? { ...target, html } : block
  );
};

const selectRange = (editor: HTMLElement, range: Range) => {
  const selection = editor.ownerDocument.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
};
const placeAtEnd = (editor: HTMLElement) => {
  editor.focus();
  const range = editor.ownerDocument.createRange();
  range.selectNodeContents(editor);
  range.collapse(false);
  selectRange(editor, range);
  return range;
};
const insertText = (editor: HTMLElement, text: string) => {
  const range = editorRange(editor) ?? placeAtEnd(editor);
  range.deleteContents();
  const doc = editor.ownerDocument;
  const fragment = doc.createDocumentFragment();
  for (const [i, line] of text.replaceAll("\r\n", "\n").split("\n").entries()) {
    if (i) {
      fragment.append(doc.createElement("br"));
    }
    if (line) {
      fragment.append(line);
    }
  }
  const last = fragment.lastChild;
  if (!last) {
    return;
  }
  range.insertNode(fragment);
  range.setStartAfter(last);
  range.collapse(true);
  selectRange(editor, range);
};

const inlineTags = { bold: "strong", mark: "mark", strike: "s" };
type InlineTool = keyof typeof inlineTags;
const activeTags = (editor: HTMLElement, range: Range) => {
  const node = range.commonAncestorContainer;
  const element = node instanceof Element ? node : node.parentElement;
  const selection = range.collapsed ? null : range.cloneContents();
  return Object.entries(inlineTags)
    .filter(([, tag]) => {
      const match = element?.closest(tag);
      return (
        (match && editor.contains(match)) ||
        (selection?.childNodes.length === 1 &&
          selection.firstElementChild?.closest(tag))
      );
    })
    .map(([tool]) => tool);
};
const toggleInline = (editor: HTMLElement, tool: InlineTool) => {
  const range = editorRange(editor) ?? placeAtEnd(editor);
  const tag = inlineTags[tool];
  const doc = editor.ownerDocument;
  const selected = range.cloneContents();
  // cloneContents omits the common ancestor and all enclosing styles.
  let parent = range.commonAncestorContainer;
  while (parent !== editor) {
    if (parent instanceof HTMLElement) {
      const wrapper = parent.cloneNode(false) as HTMLElement;
      wrapper.append(selected);
      selected.append(wrapper);
    }
    parent = parent.parentNode ?? editor;
  }
  const remove = activeTags(editor, range).includes(tool);
  for (const el of selected.querySelectorAll(tag)) {
    el.replaceWith(...el.childNodes);
  }
  const { collapsed } = range;
  if (collapsed) {
    const leaf = selected.querySelector(":empty");
    (leaf ?? selected).append("\u200B");
  }
  if (!remove) {
    const wrapper = doc.createElement(tag);
    wrapper.append(selected);
    selected.append(wrapper);
  }
  const before = range.cloneRange();
  before.collapse(true);
  before.setStart(editor, 0);
  const after = range.cloneRange();
  after.collapse(false);
  after.setEnd(editor, editor.childNodes.length);
  const left = before.cloneContents();
  const right = after.cloneContents();
  const first = selected.firstChild;
  const last = selected.lastChild;
  if (!(first && last)) {
    return;
  }
  editor.replaceChildren(left, selected, right);
  const next = doc.createRange();
  next.setStartBefore(first);
  next.setEndAfter(last);
  if (first === last && first instanceof HTMLElement) {
    next.selectNodeContents(first);
  }
  if (collapsed) {
    let leaf = first;
    while (leaf.firstChild) {
      leaf = leaf.firstChild;
    }
    next.selectNodeContents(leaf);
    next.collapse(false);
  }
  selectRange(editor, next);
};
export {
  activeTags,
  cleanHtml,
  editorRange,
  insertDiscussionLink,
  insertText,
  newDiscussionParagraph,
  placeAtEnd,
  splitSelection,
  toggleInline,
};
export type { DiscussionBookmark, InlineTool, TextBlock };
