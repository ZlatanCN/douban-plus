import { Fragment } from "preact";
import type { ComponentChildren } from "preact";

import {
  IconBold,
  IconChevronDown,
  IconImage,
  IconLineBreak,
  IconLink,
  IconQuote,
  IconSeparator,
  IconSubjectCard,
} from "@/domains/review-compose/studio-icons";

import type { TextBlock } from "./discussion-editor-selection";

const glyph = (path: string) => (
  <svg
    aria-hidden="true"
    width="16"
    height="16"
    viewBox="0 0 20 20"
    fill="none"
    stroke="currentColor"
    stroke-width="1.55"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path d={path} />
  </svg>
);
const headings = {
  p: "正文",
  h2: "一级标题",
  h3: "二级标题",
  h4: "三级标题",
} as const;
const tools = [
  ["heading", "段落与标题级别", <IconChevronDown key="ChevronDown" />],
  ["bold", "加粗", <IconBold key="Bold" />],
  ["mark", "文字高亮", glyph("M3 17h14M5 13l2-4 7-7 4 4-7 7-4 2zM7 9l4 4")],
  [
    "strike",
    "删除线",
    glyph("M15 5c-1-3-10-3-10 1 0 2 2 3 5 4s5 1 5 4c0 4-9 4-10 1M2 10h16"),
  ],
  [
    "ordered",
    "有序列表",
    glyph("M8 5h10M8 10h10M8 15h10M2 4l1-1v4M2 13c1-2 4 0 0 3h2"),
  ],
  [
    "unordered",
    "无序列表",
    glyph("M7 5h11M7 10h11M7 15h11M2 5h1M2 10h1M2 15h1"),
  ],
  ["center", "居中对齐", glyph("M2 4h16M5 8h10M2 12h16M5 16h10")],
  ["quote", "引用块", <IconQuote key="Quote" />],
  ["highlight", "块高亮", glyph("M3 3h14v14H3zM10 6v5M10 14h.1")],
  ["separator", "插入分隔线", <IconSeparator key="Separator" />],
  ["image", "上传图片", <IconImage key="Image" />],
  [
    "item",
    "添加行内条目",
    glyph("M6 3l-4 7 4 7M9 3l-4 7 4 7M11 3l4 7-4 7M14 3l4 7-4 7"),
  ],
  ["card", "插入条目卡片", <IconSubjectCard key="SubjectCard" />],
  ["link", "插入链接", <IconLink key="Link" />],
  ["break", "插入软回车", <IconLineBreak key="LineBreak" />],
] as const;
type Tool = (typeof tools)[number][0] | keyof typeof headings;
const commands = [
  { id: "h2", label: "一级标题", hint: "##", icon: "H2" },
  { id: "h3", label: "二级标题", hint: "###", icon: "H3" },
  { id: "h4", label: "三级标题", hint: "####", icon: "H4" },
  { id: "unordered", label: "无序列表", hint: "-", icon: "•" },
  { id: "ordered", label: "有序列表", hint: "1.", icon: "1." },
  { id: "quote", label: "引用块", hint: ">", icon: "“" },
  { id: "highlight", label: "块高亮提示", hint: "!", icon: "!" },
  { id: "image", label: "上传图片", hint: "⌘V", icon: "图" },
  { id: "card", label: "插入影视条目卡", hint: "Card", icon: "▦" },
  { id: "separator", label: "分隔线", hint: "---", icon: "—" },
] as const;
const shortcuts = new Map<string, string>([
  ["bold", "⌘B"],
  ["link", "⌘K"],
  ["break", "Shift+↵"],
]);
const DiscussionTools = ({
  block,
  active,
  apply,
  open,
  bubble,
  children,
  history,
}: {
  block: TextBlock | undefined;
  active: string[];
  apply: (tool: Tool) => void;
  open?: boolean;
  bubble?: boolean;
  children?: ComponentChildren;
  history?: ComponentChildren;
}) => {
  const heading = block?.type === "quote" ? "p" : (block?.type ?? "p");
  const buttons = tools.map(([tool, label, icon]) => {
    if (bubble && !["bold", "mark", "strike", "link"].includes(tool)) {
      return null;
    }
    const selected =
      active.includes(tool) ||
      block?.type === tool ||
      block?.format === tool ||
      (tool === "center" && block?.alignment === "center");
    const shortcut = shortcuts.get(tool);
    return (
      <Fragment key={tool}>
        {!bubble && ["ordered", "image", "break"].includes(tool) ? (
          <span class="atv-rc-ribbon-sep" />
        ) : null}
        <button
          type="button"
          class={`${bubble ? "atv-rc-bubble-btn" : "atv-rc-tool-btn"}${tool === "heading" ? " is-selector" : ""}${selected ? " is-active" : ""}`}
          aria-expanded={tool === "heading" ? open : undefined}
          aria-label={label}
          title={shortcut ? `${label} (${shortcut})` : label}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => apply(tool)}
        >
          {tool === "heading" ? headings[heading] : null}
          {icon}
        </button>
      </Fragment>
    );
  });
  if (bubble) {
    return buttons;
  }
  return (
    <div aria-label="正文格式" class="atv-rc-ribbon-wrap">
      <div class="atv-rc-ribbon">
        {history}
        {buttons}
      </div>
      {open ? (
        <div class="atv-rc-heading-menu">
          {(Object.keys(headings) as (keyof typeof headings)[]).map((type) => (
            <button
              class={`atv-rc-heading-opt${type === heading ? " is-active" : ""}`}
              key={type}
              type="button"
              onClick={() => apply(type)}
              onMouseDown={(event) => event.preventDefault()}
            >
              <span class="atv-rc-heading-tag">{type.toUpperCase()}</span>
              {headings[type]}
            </button>
          ))}
        </div>
      ) : null}
      {children}
    </div>
  );
};
export { commands, DiscussionTools };
export type { Tool };
