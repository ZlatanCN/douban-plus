import type { ComponentChildren } from "preact";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";

import type { SubjectReview } from "@/domains/subject-reviews";
import { IconCheck } from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

import type {
  ReviewComposeBlock,
  ReviewComposeSession,
  ReviewTextBlock,
  ReviewTextBlockType,
} from "./domain";
import {
  computeReviewCharCount,
  isTextBlock,
  plainTextOfHtml,
  strippedLengthOfHtml,
} from "./draft-serializer";
import { StudioSubmodal } from "./studio-dialogs";
import {
  AtomicBlockCard,
  BubbleSelectionBar,
  EditableFieldsHeader,
  OutlineRail,
  PreviewCanvas,
  SLASH_COMMANDS,
  SlashCommandPalette,
  TextBlockEditor,
} from "./studio-editor-canvas";
import type { SlashCommandId } from "./studio-editor-canvas";
import {
  IconAlert,
  IconBold,
  IconChevronDown,
  IconFocus,
  IconFullscreen,
  IconImage,
  IconIntro,
  IconKeyboard,
  IconLineBreak,
  IconLink,
  IconOutline,
  IconPreview,
  IconQuote,
  IconRedo,
  IconSeparator,
  IconSliders,
  IconSubjectCard,
  IconTrash,
  IconUndo,
  IconUser,
  IconVideo,
  IconWarning,
} from "./studio-icons";
import {
  SettingsPopover,
  ShortcutsPopover,
  WordStatsPopover,
} from "./studio-popovers";
import { useReviewCompose } from "./use-review-compose";
import type { ReviewComposeController } from "./use-review-compose";

type ReviewComposeModalProps = {
  authRevision?: number;
  doc: Document;
  isTV: boolean;
  onClose: () => void;
  onLoginRequired: (action: string, resume: () => void) => void;
  onPublished?: (review: SubjectReview) => void;
  subjectId: string;
  subjectPoster?: string;
  subjectTitle: string;
};

const HEADING_OPTIONS: readonly {
  sample: string;
  tag: string;
  type: ReviewTextBlockType;
}[] = [
  { sample: "正文", tag: "P", type: "p" },
  { sample: "一级标题", tag: "##", type: "h2" },
  { sample: "二级标题", tag: "###", type: "h3" },
  { sample: "三级标题", tag: "####", type: "h4" },
];

const escapeHtmlAttr = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const BOLD_DISABLED_TYPES = new Set<ReviewComposeBlock["type"]>([
  "h2",
  "h3",
  "h4",
  "quote",
]);

const appendLinkToDoc = (
  prev: ReviewComposeController["doc"],
  blockId: string,
  text: string,
  url: string
) => ({
  ...prev,
  blocks: prev.blocks.map((blk) =>
    blk.id === blockId && isTextBlock(blk)
      ? {
          ...blk,
          html: `${blk.html} <a href="${escapeHtmlAttr(url)}" rel="noopener noreferrer" target="_blank">${escapeHtmlAttr(text || url)}</a>`,
        }
      : blk
  ),
});

const stripLinksInDoc = (
  prev: ReviewComposeController["doc"],
  blockId: string
) => ({
  ...prev,
  blocks: prev.blocks.map((blk) =>
    blk.id === blockId && isTextBlock(blk)
      ? { ...blk, html: stripHtmlLinks(blk.html) }
      : blk
  ),
});

const computeStudioHeaderMeta = (
  session: ReviewComposeController["session"],
  subjectPoster: string,
  subjectTitle: string,
  phase: ReviewComposeController["phase"]
) => ({
  displayTitle: session?.subject.title || subjectTitle,
  isEditorView: phase === "editing" || phase === "submitting",
  poster: session?.subject.cover || subjectPoster,
});

const StudioEditorOverlays = ({
  activeBlock,
  activeBlockId,
  applyBold,
  bubblePos,
  clearDraft,
  commitDoc,
  confirmRemoveIntro,
  executeSlashCommand,
  insertSubjectItem,
  insertVideoByUrl,
  openLinkDialog,
  requestFocus,
  searchSubjects,
  setBlockType,
  setBubblePos,
  setSubmodal,
  slashCommands,
  slashState,
  submodal,
}: {
  activeBlock: ReviewComposeBlock | undefined;
  activeBlockId: string;
  applyBold: () => void;
  bubblePos: { left: number; top: number } | null;
  clearDraft: () => void;
  commitDoc: ReviewComposeController["commitDoc"];
  confirmRemoveIntro: () => void;
  executeSlashCommand: (id: SlashCommandId) => void;
  insertSubjectItem: ReviewComposeController["insertSubjectItem"];
  insertVideoByUrl: ReviewComposeController["insertVideoByUrl"];
  openLinkDialog: () => void;
  requestFocus: ReviewComposeController["requestFocus"];
  searchSubjects: ReviewComposeController["searchSubjects"];
  setBlockType: ReviewComposeController["setBlockType"];
  setBubblePos: (pos: { left: number; top: number } | null) => void;
  setSubmodal: ReviewComposeController["setSubmodal"];
  slashCommands: readonly (typeof SLASH_COMMANDS)[number][];
  slashState: {
    anchorBlockId: string;
    index: number;
    left: number;
    query: string;
    top: number;
  } | null;
  submodal: ReviewComposeController["submodal"];
}) => (
  <>
    <StudioSubmodal
      onApplyLink={(text, url) => {
        commitDoc((prev) => appendLinkToDoc(prev, activeBlockId, text, url), {
          syncDom: true,
        });
        requestFocus(activeBlockId, "end");
      }}
      onClearDraft={clearDraft}
      onClose={() => setSubmodal(null)}
      onConfirmDeleteIntro={confirmRemoveIntro}
      onInsertSubject={insertSubjectItem}
      onInsertVideo={insertVideoByUrl}
      onSearchSubjects={searchSubjects}
      onUnlink={() => {
        commitDoc((prev) => stripLinksInDoc(prev, activeBlockId), {
          syncDom: true,
        });
      }}
      submodal={submodal}
    />

    <BubbleSelectionBar
      onBold={applyBold}
      onHeading={(nextType) => {
        if (activeBlock && isTextBlock(activeBlock)) {
          setBlockType(
            activeBlock.id,
            activeBlock.type === nextType ? "p" : nextType
          );
        }
        setBubblePos(null);
      }}
      onLink={openLinkDialog}
      position={bubblePos}
    />

    <SlashCommandPalette
      commands={slashCommands}
      onSelect={executeSlashCommand}
      position={
        slashState ? { left: slashState.left, top: slashState.top } : null
      }
      selectedIndex={slashState?.index ?? 0}
    />
  </>
);

const runSlashAction = ({
  cmdId,
  commitDoc,
  createBlockId,
  fileInputRef,
  insertAtomicAfterActive,
  introRef,
  setBlockType,
  setSubmodal,
  targetId,
  toggleIntro,
}: {
  cmdId: SlashCommandId;
  commitDoc: ReviewComposeController["commitDoc"];
  createBlockId: ReviewComposeController["createBlockId"];
  fileInputRef: { current: HTMLInputElement | null };
  insertAtomicAfterActive: ReviewComposeController["insertAtomicAfterActive"];
  introRef: { current: HTMLTextAreaElement | null };
  setBlockType: ReviewComposeController["setBlockType"];
  setSubmodal: ReviewComposeController["setSubmodal"];
  targetId: string;
  toggleIntro: ReviewComposeController["toggleIntro"];
}) => {
  commitDoc(
    (prev) => ({
      ...prev,
      blocks: prev.blocks.map((blk) =>
        blk.id === targetId &&
        isTextBlock(blk) &&
        plainTextOfHtml(blk.html).startsWith("/")
          ? { ...blk, html: "" }
          : blk
      ),
    }),
    { recordHistory: false, syncDom: true }
  );

  if (cmdId === "h2" || cmdId === "h3" || cmdId === "h4" || cmdId === "quote") {
    setBlockType(targetId, cmdId);
  } else if (cmdId === "image") {
    fileInputRef.current?.click();
  } else if (cmdId === "video") {
    setSubmodal({ kind: "video" });
  } else if (cmdId === "subject") {
    setSubmodal({ kind: "subject" });
  } else if (cmdId === "separator") {
    insertAtomicAfterActive({ id: createBlockId(), type: "separator" });
  } else if (cmdId === "intro" && toggleIntro() === "opened") {
    window.setTimeout(() => introRef.current?.focus(), 20);
  }
};

const unwrapStrongNode = (hostDoc: Document, strongNode: Element) => {
  const fragment = hostDoc.createDocumentFragment();
  while (strongNode.firstChild) {
    fragment.append(strongNode.firstChild);
  }
  strongNode.replaceWith(fragment);
};

const wrapSelectionWithStrong = (
  hostDoc: Document,
  bodyEl: HTMLElement | null,
  activeBlockId: string
): string | null => {
  const el = bodyEl?.querySelector<HTMLElement>(
    `[data-text-id="${activeBlockId}"]`
  );
  const sel = (hostDoc.defaultView ?? window).getSelection();
  if (!el || !sel || sel.isCollapsed || sel.rangeCount === 0) {
    return null;
  }
  const range = sel.getRangeAt(0);
  if (!el.contains(range.commonAncestorContainer)) {
    return null;
  }
  const ancestor =
    range.commonAncestorContainer.nodeType === 1
      ? (range.commonAncestorContainer as Element)
      : range.commonAncestorContainer.parentElement;
  const existingStrong = ancestor?.closest("strong");
  if (existingStrong && el.contains(existingStrong)) {
    unwrapStrongNode(hostDoc, existingStrong);
    sel.removeAllRanges();
    return el.innerHTML;
  }
  const strong = hostDoc.createElement("strong");
  strong.append(range.extractContents());
  range.insertNode(strong);
  sel.removeAllRanges();
  return el.innerHTML;
};

const createLinkSubmodalState = (
  hostDoc: Document,
  doc: ReviewComposeController["doc"],
  activeBlockId: string
) => {
  const sel = (hostDoc.defaultView ?? window).getSelection();
  const selectedText = sel && !sel.isCollapsed ? sel.toString() : "";
  const active = doc.blocks.find((b) => b.id === activeBlockId);
  const hasLink = Boolean(
    active && isTextBlock(active) && /<a\b/iu.test(active.html)
  );
  return {
    hasLink,
    initialText: selectedText,
    initialUrl: "",
    kind: "link" as const,
  };
};

const readStudioBounds = (hostDoc: Document, studioEl: HTMLElement | null) => {
  const sRect = studioEl?.getBoundingClientRect();
  const win = hostDoc.defaultView;
  return {
    height: sRect?.height || win?.innerHeight || 768,
    left: sRect?.left ?? 0,
    top: sRect?.top ?? 0,
    width: sRect?.width || win?.innerWidth || 1024,
  };
};

const readBubbleSelectionPosition = (
  hostDoc: Document,
  bodyEl: HTMLElement | null,
  studioEl: HTMLElement | null
): { left: number; top: number } | null => {
  const sel = (hostDoc.defaultView ?? window).getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount || !sel.toString().trim()) {
    return null;
  }
  const range = sel.getRangeAt(0);
  const node = range.commonAncestorContainer;
  const container =
    node.nodeType === 1 ? (node as Element) : node.parentElement;
  const textBlock = container?.closest("[data-text-id]");
  if (!textBlock || !bodyEl?.contains(textBlock)) {
    return null;
  }
  const rect = range.getBoundingClientRect();
  if (!rect.width) {
    return null;
  }
  const bounds = readStudioBounds(hostDoc, studioEl);
  return {
    left: Math.max(
      96,
      Math.min(bounds.width - 96, rect.left - bounds.left + rect.width / 2)
    ),
    top: Math.max(46, rect.top - bounds.top - 10),
  };
};

const useStudioDomListeners = ({
  addImageFiles,
  applyBold,
  isEditorView,
  openLinkDialog,
  redo,
  setDragCount,
  studioRef,
  undo,
}: {
  addImageFiles: (files: readonly File[]) => void;
  applyBold: () => void;
  isEditorView: boolean;
  openLinkDialog: () => void;
  redo: () => void;
  setDragCount: (updater: (prev: number) => number) => void;
  studioRef: { current: HTMLElement | null };
  undo: () => void;
}) => {
  useEffect(() => {
    const el = studioRef.current;
    if (!el || !isEditorView) {
      return;
    }
    const handleStudioKeyDown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "b") {
        event.preventDefault();
        applyBold();
      } else if (key === "k") {
        event.preventDefault();
        openLinkDialog();
      } else if (key === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          redo();
        } else {
          undo();
        }
      }
    };
    const handleStudioPaste = (event: ClipboardEvent) => {
      const files = [...(event.clipboardData?.files ?? [])].filter((f) =>
        f.type.startsWith("image/")
      );
      if (files.length > 0) {
        event.preventDefault();
        addImageFiles(files);
      }
    };
    const handleDragEnter = (event: DragEvent) => {
      if ([...(event.dataTransfer?.types ?? [])].includes("Files")) {
        event.preventDefault();
        setDragCount((n) => n + 1);
      }
    };
    const handleDragLeave = () => {
      setDragCount((n) => Math.max(0, n - 1));
    };
    const handleDragOver = (event: DragEvent) => {
      if (
        event.dataTransfer &&
        [...event.dataTransfer.types].includes("Files")
      ) {
        event.preventDefault();
      }
    };
    const handleDrop = (event: DragEvent) => {
      event.preventDefault();
      setDragCount(() => 0);
      if (event.dataTransfer?.files.length) {
        addImageFiles([...event.dataTransfer.files]);
      }
    };
    el.addEventListener("keydown", handleStudioKeyDown);
    el.addEventListener("paste", handleStudioPaste);
    el.addEventListener("dragenter", handleDragEnter);
    el.addEventListener("dragleave", handleDragLeave);
    el.addEventListener("dragover", handleDragOver);
    el.addEventListener("drop", handleDrop);
    return () => {
      el.removeEventListener("keydown", handleStudioKeyDown);
      el.removeEventListener("paste", handleStudioPaste);
      el.removeEventListener("dragenter", handleDragEnter);
      el.removeEventListener("dragleave", handleDragLeave);
      el.removeEventListener("dragover", handleDragOver);
      el.removeEventListener("drop", handleDrop);
    };
  }, [
    addImageFiles,
    applyBold,
    isEditorView,
    openLinkDialog,
    redo,
    setDragCount,
    studioRef,
    undo,
  ]);
};

const stripHtmlLinks = (html: string) =>
  html.replaceAll(/<a[^>]*>(?<label>.*?)<\/a>/giu, "$<label>");

const parseMarkdownPrefix = (
  rawText: string
): { rest: string; type: ReviewTextBlockType } | null => {
  const mdMatch = rawText.match(/^(?<sig>#{2,4}|>|》)[\s\u00A0](?<rest>.*)$/u);
  if (!mdMatch?.groups) {
    return null;
  }
  const { rest = "", sig } = mdMatch.groups;
  if (sig === "##") {
    return { rest, type: "h2" };
  }
  if (sig === "###") {
    return { rest, type: "h3" };
  }
  if (sig === "####") {
    return { rest, type: "h4" };
  }
  return { rest, type: "quote" };
};

const resolveBlockPlaceholder = (
  index: number,
  total: number,
  type: ReviewTextBlockType
) => {
  if (index === 0 && total === 1) {
    return "写评论... 输入 / 呼出插入菜单，或直接输入 ## 标题、> 引用、--- 分隔线";
  }
  if (type === "p") {
    return "输入 / 快捷插入，或继续写作…";
  }
  return "输入小节内容…";
};

const handleBlockArrowNav = (
  event: KeyboardEvent,
  el: HTMLElement,
  idx: number,
  blocks: readonly ReviewComposeBlock[],
  requestFocus: ReviewComposeController["requestFocus"]
) => {
  const sel = window.getSelection();
  if (!sel?.isCollapsed) {
    return;
  }
  if (event.key === "ArrowUp" && idx > 0 && sel.anchorOffset === 0) {
    const prevText = blocks.slice(0, idx).toReversed().find(isTextBlock);
    if (prevText) {
      event.preventDefault();
      requestFocus(prevText.id, "end");
    }
    return;
  }
  if (
    event.key === "ArrowDown" &&
    idx < blocks.length - 1 &&
    sel.anchorOffset >= (el.textContent ?? "").length
  ) {
    const nextText = blocks.slice(idx + 1).find(isTextBlock);
    if (nextText) {
      event.preventDefault();
      requestFocus(nextText.id, "start");
    }
  }
};

type StudioChromeBarProps = {
  displayTitle: string;
  focusMode: boolean;
  fullscreenMode: boolean;
  onToggleFocus: () => void;
  onToggleFullscreen: () => void;
  onToggleOutline: () => void;
  onTogglePreview: () => void;
  outlineOpen: boolean;
  phase: ReviewComposeController["phase"];
  poster: string;
  previewMode: boolean;
  savingDot: boolean;
  titleId: string;
  writeLabel: string;
};

const StudioPosterThumb = ({ poster }: { poster: string }) => (
  <div aria-hidden="true" class="atv-rc-poster">
    {poster ? <SafeImage alt="" fallback={null} src={poster} /> : null}
  </div>
);

const StudioChromeBar = ({
  displayTitle,
  focusMode,
  fullscreenMode,
  onToggleFocus,
  onToggleFullscreen,
  onToggleOutline,
  onTogglePreview,
  outlineOpen,
  phase,
  poster,
  previewMode,
  savingDot,
  titleId,
  writeLabel,
}: StudioChromeBarProps) => (
  <div class="atv-rc-chrome">
    <div class="atv-rc-subject">
      <StudioPosterThumb poster={poster} />
      <div class="atv-rc-subject-row">
        <span class="atv-rc-subject-title" id={titleId}>
          {displayTitle}
        </span>
        <span class="atv-rc-kind-tag">{writeLabel}</span>
        <span
          aria-hidden="true"
          class={`atv-rc-draft-dot${savingDot ? " is-saving" : ""}`}
          title="草稿已自动保存在本地"
        />
      </div>
    </div>

    <div class="atv-rc-chrome-right">
      <button
        aria-label="专注心流模式"
        aria-pressed={focusMode}
        class={`atv-rc-icon-btn${focusMode ? " is-active" : ""}`}
        onClick={onToggleFocus}
        title="专注心流（高亮当前段 + 自动居中）"
        type="button"
      >
        <IconFocus />
      </button>
      <button
        aria-label="长评大纲目录"
        aria-pressed={outlineOpen}
        class={`atv-rc-icon-btn${outlineOpen ? " is-active" : ""}`}
        onClick={onToggleOutline}
        title="长评大纲目录"
        type="button"
      >
        <IconOutline />
      </button>
      <button
        aria-label="排版预览"
        aria-pressed={previewMode}
        class={`atv-rc-icon-btn${previewMode ? " is-active" : ""}`}
        disabled={phase === "submitting"}
        onClick={onTogglePreview}
        title="排版预览"
        type="button"
      >
        <IconPreview />
      </button>
      <button
        aria-label={fullscreenMode ? "退出全屏" : "专注全屏"}
        aria-pressed={fullscreenMode}
        class={`atv-rc-icon-btn atv-rc-hide-mobile${fullscreenMode ? " is-active" : ""}`}
        onClick={onToggleFullscreen}
        title={fullscreenMode ? "退出全屏" : "专注全屏"}
        type="button"
      >
        <IconFullscreen />
      </button>
      <StudioHeaderClose label={`关闭${writeLabel}`} />
    </div>
  </div>
);

type StudioFormattingRibbonProps = {
  activeBlock: ReviewComposeBlock | undefined;
  activeBlockType: ReviewComposeBlock["type"];
  addImageFiles: (files: readonly File[]) => void;
  applyBold: () => void;
  boldDisabled: boolean;
  canRedo: boolean;
  canUndo: boolean;
  commitDoc: ReviewComposeController["commitDoc"];
  createBlockId: ReviewComposeController["createBlockId"];
  fileInputRef: { current: HTMLInputElement | null };
  headingMenuOpen: boolean;
  insertAtomicAfterActive: ReviewComposeController["insertAtomicAfterActive"];
  introRef: { current: HTMLTextAreaElement | null };
  openLinkDialog: () => void;
  redo: () => void;
  requestFocus: ReviewComposeController["requestFocus"];
  setBlockType: ReviewComposeController["setBlockType"];
  setHeadingMenuOpen: (updater: (prev: boolean) => boolean) => void;
  setSubmodal: ReviewComposeController["setSubmodal"];
  showIntro: boolean;
  toggleIntro: ReviewComposeController["toggleIntro"];
  undo: () => void;
};

const StudioFormattingRibbon = ({
  activeBlock,
  activeBlockType,
  addImageFiles,
  applyBold,
  boldDisabled,
  canRedo,
  canUndo,
  commitDoc,
  createBlockId,
  fileInputRef,
  headingMenuOpen,
  insertAtomicAfterActive,
  introRef,
  openLinkDialog,
  redo,
  requestFocus,
  setBlockType,
  setHeadingMenuOpen,
  setSubmodal,
  showIntro,
  toggleIntro,
  undo,
}: StudioFormattingRibbonProps) => (
  <div class="atv-rc-ribbon-wrap">
    <div aria-label="富文本格式工具栏" class="atv-rc-ribbon" role="toolbar">
      <button
        aria-label="撤销"
        class="atv-rc-tool-btn"
        disabled={!canUndo}
        onClick={undo}
        title="撤销 ⌘Z"
        type="button"
      >
        <IconUndo />
      </button>
      <button
        aria-label="重做"
        class="atv-rc-tool-btn"
        disabled={!canRedo}
        onClick={redo}
        title="重做 ⌘⇧Z"
        type="button"
      >
        <IconRedo />
      </button>
      <span aria-hidden="true" class="atv-rc-ribbon-sep" />
      <button
        aria-expanded={headingMenuOpen}
        aria-haspopup="menu"
        class="atv-rc-tool-btn is-selector"
        onClick={() => setHeadingMenuOpen((prev) => !prev)}
        title="段落层级"
        type="button"
      >
        <span>{BLOCK_LABELS[activeBlockType]}</span>
        <IconChevronDown />
      </button>
      <button
        aria-label="加粗"
        class="atv-rc-tool-btn"
        disabled={boldDisabled}
        onClick={applyBold}
        title="加粗 ⌘B"
        type="button"
      >
        <IconBold />
      </button>
      <button
        aria-label="引用"
        aria-pressed={activeBlockType === "quote"}
        class={`atv-rc-tool-btn${activeBlockType === "quote" ? " is-active" : ""}`}
        onClick={() => {
          if (activeBlock && isTextBlock(activeBlock)) {
            setBlockType(
              activeBlock.id,
              activeBlock.type === "quote" ? "p" : "quote"
            );
          }
        }}
        title="引用块"
        type="button"
      >
        <IconQuote />
      </button>
      <span aria-hidden="true" class="atv-rc-ribbon-sep" />
      <button
        aria-label="插入图片"
        class="atv-rc-tool-btn"
        onClick={() => fileInputRef.current?.click()}
        title="图片（多选 / 拖拽 / ⌘V 粘贴）"
        type="button"
      >
        <IconImage />
      </button>
      <input
        accept="image/jpeg,image/jpg,image/gif,image/png"
        hidden
        multiple
        onChange={(event) => {
          const { files } = event.currentTarget;
          if (files?.length) {
            addImageFiles([...files]);
          }
          event.currentTarget.value = "";
        }}
        ref={fileInputRef}
        type="file"
      />
      <button
        aria-label="插入视频"
        class="atv-rc-tool-btn"
        onClick={() => setSubmodal({ kind: "video" })}
        title="插入视频"
        type="button"
      >
        <IconVideo />
      </button>
      <button
        aria-label="插入书影音等"
        class="atv-rc-tool-btn"
        onClick={() => setSubmodal({ kind: "subject" })}
        title="插入书影音等"
        type="button"
      >
        <IconSubjectCard />
      </button>
      <button
        aria-label="插入链接"
        class="atv-rc-tool-btn"
        onClick={openLinkDialog}
        title="插入链接 ⌘K"
        type="button"
      >
        <IconLink />
      </button>
      <span aria-hidden="true" class="atv-rc-ribbon-sep" />
      <button
        aria-label="分隔线"
        class="atv-rc-tool-btn"
        onClick={() =>
          insertAtomicAfterActive({ id: createBlockId(), type: "separator" })
        }
        title="分隔线"
        type="button"
      >
        <IconSeparator />
      </button>
      <button
        aria-label="分行"
        class="atv-rc-tool-btn"
        onClick={() => {
          if (
            activeBlock &&
            (activeBlock.type === "p" || activeBlock.type === "quote")
          ) {
            commitDoc(
              (prev) => ({
                ...prev,
                blocks: prev.blocks.map((b) =>
                  b.id === activeBlock.id && isTextBlock(b)
                    ? { ...b, html: `${b.html}<br />` }
                    : b
                ),
              }),
              { syncDom: true }
            );
            requestFocus(activeBlock.id, "end");
          }
        }}
        title="段内分行 Shift+↵"
        type="button"
      >
        <IconLineBreak />
      </button>
      <span aria-hidden="true" class="atv-rc-ribbon-sep" />
      <button
        aria-label="导语"
        aria-pressed={showIntro}
        class={`atv-rc-tool-btn${showIntro ? " is-active" : ""}`}
        onClick={() => {
          if (toggleIntro() === "opened") {
            window.setTimeout(() => introRef.current?.focus(), 20);
          }
        }}
        title="添加 / 删除导语"
        type="button"
      >
        <IconIntro />
      </button>
    </div>
    {headingMenuOpen ? (
      <div class="atv-rc-heading-menu" role="menu">
        {HEADING_OPTIONS.map((opt) => (
          <button
            class={`atv-rc-heading-opt is-${opt.type}${activeBlockType === opt.type ? " is-selected" : ""}`}
            key={opt.type}
            onClick={() => {
              if (activeBlock && isTextBlock(activeBlock)) {
                setBlockType(activeBlock.id, opt.type);
              }
              setHeadingMenuOpen(() => false);
            }}
            type="button"
          >
            <span>{opt.sample}</span>
            <span class="atv-rc-heading-tag">{opt.tag}</span>
          </button>
        ))}
      </div>
    ) : null}
  </div>
);

const StudioWorkspace = ({
  bodyRef,
  charCount,
  controller,
  handleTextInput,
  handleTextKeyDown,
  introRef,
  noun,
  openSlashMenu,
  outlineOpen,
  previewMode,
  session,
  setOutlineOpen,
  typewriterScroll,
}: {
  bodyRef: { current: HTMLDivElement | null };
  charCount: number;
  controller: ReviewComposeController;
  handleTextInput: (block: ReviewTextBlock, el: HTMLElement) => void;
  handleTextKeyDown: (
    event: KeyboardEvent,
    block: ReviewTextBlock,
    el: HTMLElement
  ) => void;
  introRef: { current: HTMLTextAreaElement | null };
  noun: string;
  openSlashMenu: (blockId: string, el: HTMLElement, query: string) => void;
  outlineOpen: boolean;
  previewMode: boolean;
  session: ReviewComposeSession;
  setOutlineOpen: (open: boolean) => void;
  typewriterScroll: (el: HTMLElement | null) => void;
}) => {
  const {
    activeBlockId,
    commitDoc,
    deleteBlock,
    doc,
    domSyncNonce,
    focusRequest,
    requestFocus,
    retryImageUpload,
    setActiveBlockId,
  } = controller;

  return (
    <div class="atv-rc-workspace">
      <div class="atv-rc-body" ref={bodyRef}>
        {previewMode ? (
          <PreviewCanvas doc={doc} noun={noun} session={session} />
        ) : (
          <div class="atv-rc-measure">
            <EditableFieldsHeader
              controller={controller}
              introRef={introRef}
              noun={noun}
              session={session}
            />
            <div class="atv-rc-blocks">
              {doc.blocks.map((block, index) => {
                const isAct = block.id === activeBlockId;
                if (isTextBlock(block)) {
                  const isEmpty = strippedLengthOfHtml(block.html) === 0;
                  const ph = resolveBlockPlaceholder(
                    index,
                    doc.blocks.length,
                    block.type
                  );
                  return (
                    <div
                      class={`atv-rc-block-row${isAct ? " is-active-row" : ""}${isEmpty ? " is-empty-row" : ""}`}
                      key={block.id}
                    >
                      {isAct && isEmpty ? (
                        <button
                          aria-label="快捷插入"
                          class="atv-rc-gutter-plus"
                          onClick={(event) =>
                            openSlashMenu(block.id, event.currentTarget, "")
                          }
                          tabIndex={-1}
                          title="快捷插入 (/)"
                          type="button"
                        >
                          +
                        </button>
                      ) : null}
                      <TextBlockEditor
                        block={block}
                        domSyncNonce={domSyncNonce}
                        focusRequest={focusRequest}
                        onFocusBlock={(id, el) => {
                          setActiveBlockId(id);
                          typewriterScroll(el);
                        }}
                        onInputBlock={handleTextInput}
                        onKeyDownBlock={handleTextKeyDown}
                        placeholder={ph}
                      />
                    </div>
                  );
                }
                return (
                  <div
                    class={`atv-rc-block-row${isAct ? " is-active-row" : ""}`}
                    key={block.id}
                  >
                    <AtomicBlockCard
                      block={block}
                      onDelete={deleteBlock}
                      onImageCaption={(id, caption) =>
                        commitDoc(
                          (prev) => ({
                            ...prev,
                            blocks: prev.blocks.map((b) =>
                              b.id === id && b.type === "image"
                                ? { ...b, caption }
                                : b
                            ),
                          }),
                          { recordHistory: false }
                        )
                      }
                      onImageLayout={(id, layout) =>
                        commitDoc((prev) => ({
                          ...prev,
                          blocks: prev.blocks.map((b) =>
                            b.id === id && b.type === "image"
                              ? { ...b, layout }
                              : b
                          ),
                        }))
                      }
                      onRetryImage={retryImageUpload}
                      preview={false}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <OutlineRail
        activeBlockId={activeBlockId}
        charCount={charCount}
        doc={doc}
        onClose={() => setOutlineOpen(false)}
        onJump={(id) => {
          const target = bodyRef.current?.querySelector<HTMLElement>(
            `[data-text-id="${id}"], #atv-rc-prev-${id}`
          );
          target?.scrollIntoView({ behavior: "smooth", block: "center" });
          if (target?.isContentEditable) {
            requestFocus(id, "end");
          } else {
            setActiveBlockId(id);
          }
        }}
        open={outlineOpen}
      />
    </div>
  );
};

const StudioDockBar = ({
  charCount,
  controller,
  noun,
  onPublish,
  paragraphCount,
  publishLabel,
  session,
  setSettingsOpen,
  setShortcutsOpen,
  setWordPopoverOpen,
  settingsOpen,
  shortcutsOpen,
  wordPopoverOpen,
}: {
  charCount: number;
  controller: ReviewComposeController;
  noun: string;
  onPublish: () => void;
  paragraphCount: number;
  publishLabel: string;
  session: ReviewComposeSession;
  setSettingsOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  setShortcutsOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  setWordPopoverOpen: (val: boolean | ((prev: boolean) => boolean)) => void;
  settingsOpen: boolean;
  shortcutsOpen: boolean;
  wordPopoverOpen: boolean;
}) => {
  const {
    captchaImage,
    captchaInput,
    captchaRequired,
    commitDoc,
    doc,
    phase,
    refreshCaptcha,
    setCaptchaInput,
    setSubmodal,
  } = controller;
  const activeSettingsCount =
    (doc.original ? 1 : 0) +
    (doc.aiGenerated ? 1 : 0) +
    (session.canDonate && doc.donate ? 1 : 0) +
    (captchaRequired ? 1 : 0);
  const progressRatio = Math.min(1, charCount / 140);
  let ringFillClass = "atv-rc-word-ring-fill";
  if (charCount >= 140) {
    ringFillClass = "atv-rc-word-ring-fill is-ready";
  } else if (charCount > 0) {
    ringFillClass = "atv-rc-word-ring-fill has-text";
  }

  return (
    <div class="atv-rc-dock">
      <div class="atv-rc-dock-left">
        <button
          aria-pressed={doc.spoiler}
          class={`atv-rc-spoiler-pill${doc.spoiler ? " is-on" : ""}`}
          onClick={() =>
            commitDoc((prev) => ({ ...prev, spoiler: !prev.spoiler }))
          }
          type="button"
        >
          <IconWarning />
          <span class="atv-rc-spoiler-long">
            {doc.spoiler ? session.spoilerLabel : "有关键情节透露"}
          </span>
          <span class="atv-rc-spoiler-short">剧透</span>
        </button>

        <button
          aria-expanded={settingsOpen}
          aria-label="评论设置"
          class={`atv-rc-icon-btn is-surface${settingsOpen ? " is-active" : ""}`}
          id="atv-review-settings-toggle"
          onClick={() => {
            setSettingsOpen((prev) => !prev);
            setWordPopoverOpen(false);
            setShortcutsOpen(false);
          }}
          title="评论设置（评分 / 原创 / AI声明）"
          type="button"
        >
          <IconSliders />
          {activeSettingsCount > 0 ? (
            <span class="atv-rc-badge-num">{activeSettingsCount}</span>
          ) : null}
        </button>

        <button
          aria-expanded={shortcutsOpen}
          aria-label="码字快捷键"
          class={`atv-rc-icon-btn atv-rc-hide-mobile${shortcutsOpen ? " is-active" : ""}`}
          onClick={() => {
            setShortcutsOpen((prev) => !prev);
            setSettingsOpen(false);
            setWordPopoverOpen(false);
          }}
          title="Markdown 与快捷键速查"
          type="button"
        >
          <IconKeyboard />
        </button>
      </div>

      <div class="atv-rc-dock-right">
        <button
          aria-expanded={wordPopoverOpen}
          class={`atv-rc-word-ring-btn${charCount >= 140 ? " is-ready" : ""}`}
          onClick={() => {
            setWordPopoverOpen((prev) => !prev);
            setSettingsOpen(false);
            setShortcutsOpen(false);
          }}
          title="字数、阅读时长与媒体统计"
          type="button"
        >
          <svg aria-hidden="true" height="18" viewBox="0 0 20 20" width="18">
            <circle
              cx="10"
              cy="10"
              fill="none"
              r="7.5"
              stroke="rgb(255 255 255 / 14%)"
              stroke-width="2"
            />
            <circle
              class={ringFillClass}
              cx="10"
              cy="10"
              fill="none"
              r="7.5"
              stroke-dasharray="47.12"
              stroke-dashoffset={47.12 * (1 - progressRatio)}
              stroke-linecap="round"
              stroke-width="2"
              transform="rotate(-90 10 10)"
            />
          </svg>
          <span>
            {charCount >= 140 ? `${charCount} 字` : `${charCount} / 140`}
          </span>
        </button>

        <button
          aria-label="清空草稿"
          class="atv-rc-icon-btn is-danger"
          onClick={() => setSubmodal({ kind: "confirm-clear" })}
          title="清空草稿"
          type="button"
        >
          <IconTrash />
        </button>

        <button
          aria-busy={phase === "submitting"}
          class="atv-rc-btn-primary atv-busy-btn"
          disabled={phase === "submitting"}
          id="atv-review-publish-btn"
          onClick={onPublish}
          type="button"
        >
          <BusyButtonContent
            busy={phase === "submitting"}
            busyLabel={`正在提交${noun}`}
            tone="current"
          >
            {publishLabel}
          </BusyButtonContent>
        </button>
      </div>

      <SettingsPopover
        captchaImage={captchaImage}
        captchaInput={captchaInput}
        captchaRequired={captchaRequired}
        doc={doc}
        noun={noun}
        onCaptchaInputChange={setCaptchaInput}
        onClose={() => setSettingsOpen(false)}
        onPublish={onPublish}
        onRefreshCaptcha={() => {
          refreshCaptcha();
        }}
        onStarToggle={(star) =>
          commitDoc((prev) => ({
            ...prev,
            rating: prev.rating === star ? 0 : star,
          }))
        }
        onUpdateDoc={(patch) => commitDoc((prev) => ({ ...prev, ...patch }))}
        open={settingsOpen}
        publishLabel={publishLabel}
        session={session}
        submitting={phase === "submitting"}
      />

      <ShortcutsPopover
        onClose={() => setShortcutsOpen(false)}
        open={shortcutsOpen}
      />

      <WordStatsPopover
        blocks={doc.blocks}
        charCount={charCount}
        open={wordPopoverOpen}
        paragraphCount={paragraphCount}
      />
    </div>
  );
};

const BLOCK_LABELS: Record<ReviewComposeBlock["type"], string> = {
  h2: "H2",
  h3: "H3",
  h4: "H4",
  image: "正文",
  p: "正文",
  separator: "正文",
  subject: "正文",
  video: "正文",
  quote: "正文",
};

const filterSlashCommands = (query: string) => {
  const q = query.trim().toLowerCase();
  if (!q) {
    return SLASH_COMMANDS;
  }
  return SLASH_COMMANDS.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.kw.toLowerCase().includes(q) ||
      item.id.includes(q)
  );
};

const StudioHeaderClose = ({ label }: { label: string }) => (
  <ModalCloseButton
    ariaLabel={label}
    className="atv-rc-close-btn"
    onClick={useModalClose()}
    size={16}
  />
);

const StudioStateShell = ({
  children,
  closeLabel,
  kindLabel,
  poster,
  subjectTitle,
  titleId,
}: {
  children: ComponentChildren;
  closeLabel: string;
  kindLabel: string;
  poster: string;
  subjectTitle: string;
  titleId: string;
}) => (
  <div class="atv-rc-studio">
    <div aria-hidden="true" class="atv-rc-top-accent" />
    <div class="atv-rc-chrome">
      <div class="atv-rc-subject">
        <StudioPosterThumb poster={poster} />
        <div class="atv-rc-subject-row">
          <span class="atv-rc-subject-title" id={titleId}>
            {subjectTitle}
          </span>
          <span class="atv-rc-kind-tag">{kindLabel}</span>
        </div>
      </div>
      <div class="atv-rc-chrome-right">
        <StudioHeaderClose label={closeLabel} />
      </div>
    </div>
    <div class="atv-rc-body">{children}</div>
  </div>
);

const StudioNonEditingBody = ({
  doc,
  noun,
  onClose,
  onLoginRequired,
  onReload,
  onResetForAnother,
  onRetrySubmit,
  onReturnToEditing,
  phase,
  submitError,
  writeLabel,
}: {
  doc: ReviewComposeController["doc"];
  noun: string;
  onClose: () => void;
  onLoginRequired: (action: string, resume: () => void) => void;
  onReload: () => void;
  onResetForAnother: () => void;
  onRetrySubmit: () => void;
  onReturnToEditing: () => void;
  phase: ReviewComposeController["phase"];
  submitError: string;
  writeLabel: string;
}) => {
  if (phase === "loading") {
    return (
      <output
        class="atv-rc-skeleton-stack"
        data-testid="review-compose-skeleton"
      >
        <span class="atv-sr-only">正在准备{writeLabel}编辑器</span>
        <div class="atv-skeleton-block atv-rc-skel-pill" />
        <div class="atv-skeleton-block atv-rc-skel-title" />
        <div class="atv-skeleton-block atv-rc-skel-intro" />
        <div class="atv-skeleton-block atv-rc-skel-line" />
        <div class="atv-skeleton-block atv-rc-skel-line is-mid" />
        <div class="atv-skeleton-block atv-rc-skel-line is-short" />
        <div class="atv-skeleton-block atv-rc-skel-media" />
      </output>
    );
  }
  if (phase === "unauthenticated") {
    return (
      <div class="atv-rc-state-card">
        <div class="atv-rc-state-icon">
          <IconUser />
        </div>
        <h3>登录后即可{writeLabel}</h3>
        <p>
          你在本地编辑的草稿不会丢失，完成账号登录后即可在当前窗口继续排版并直接发表。
        </p>
        <div class="atv-rc-state-actions">
          <button
            class="atv-rc-btn-primary"
            onClick={() => onLoginRequired(writeLabel, onReload)}
            type="button"
          >
            登录豆瓣账号
          </button>
          <button class="atv-rc-btn-ghost" onClick={onClose} type="button">
            返回{noun}抽屉
          </button>
        </div>
      </div>
    );
  }
  if (phase === "error") {
    return (
      <div class="atv-rc-state-card">
        <div class="atv-rc-state-icon is-danger">
          <IconAlert />
        </div>
        <h3>
          {submitError ? "发表失败，草稿已安全保留" : "暂时无法载入写作台"}
        </h3>
        <p>
          {submitError ||
            "读取豆瓣创作会话时发生网络波动，你的本地草稿内容均完整保留。"}
        </p>
        <div class="atv-rc-state-actions">
          {submitError ? (
            <>
              <button
                class="atv-rc-btn-primary"
                onClick={onRetrySubmit}
                type="button"
              >
                重试发表
              </button>
              <button
                class="atv-rc-btn-ghost"
                onClick={onReturnToEditing}
                type="button"
              >
                返回继续编辑
              </button>
              <button
                class="atv-rc-btn-ghost"
                onClick={() => {
                  const text = [
                    doc.title,
                    doc.showIntro ? doc.intro : "",
                    ...doc.blocks
                      .filter(isTextBlock)
                      .map((b) => plainTextOfHtml(b.html)),
                  ]
                    .filter(Boolean)
                    .join("\n\n");
                  navigator.clipboard?.writeText(text).catch(() => false);
                }}
                type="button"
              >
                复制全文备份
              </button>
            </>
          ) : (
            <>
              <button
                class="atv-rc-btn-primary"
                onClick={onReload}
                type="button"
              >
                重新加载
              </button>
              <button class="atv-rc-btn-ghost" onClick={onClose} type="button">
                返回{noun}抽屉
              </button>
            </>
          )}
        </div>
      </div>
    );
  }
  return (
    <div class="atv-rc-state-card">
      <div class="atv-rc-state-icon is-accent">
        <IconCheck height={22} width={22} />
      </div>
      <h3>{noun}已发表</h3>
      <p>已同步插入{noun}抽屉顶部列表，本地草稿已自动清理。</p>
      <div class="atv-rc-state-actions">
        <button class="atv-rc-btn-primary" onClick={onClose} type="button">
          回到{noun}抽屉
        </button>
        <button
          class="atv-rc-btn-ghost"
          onClick={onResetForAnother}
          type="button"
        >
          再写一篇
        </button>
      </div>
    </div>
  );
};

const ReviewComposeModal = ({
  authRevision = 0,
  doc: hostDoc,
  isTV,
  onClose,
  onLoginRequired,
  onPublished,
  subjectId,
  subjectPoster = "",
  subjectTitle,
}: ReviewComposeModalProps) => {
  const controller = useReviewCompose({
    authRevision,
    ...(onPublished ? { onPublished } : {}),
    subjectId,
  });

  const [previewMode, setPreviewMode] = useState(false);
  const [fullscreenMode, setFullscreenMode] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [isTypingDimmed, setIsTypingDimmed] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [headingMenuOpen, setHeadingMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [wordPopoverOpen, setWordPopoverOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [bubblePos, setBubblePos] = useState<{
    left: number;
    top: number;
  } | null>(null);
  const [slashState, setSlashState] = useState<{
    anchorBlockId: string;
    index: number;
    left: number;
    query: string;
    top: number;
  } | null>(null);
  const [dragCount, setDragCount] = useState(0);
  const [typingPulse, setTypingPulse] = useState(0);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const introRef = useRef<HTMLTextAreaElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const studioRef = useRef<HTMLElement>(null);
  const dragOver = dragCount > 0;

  const noun = isTV ? "剧评" : "影评";
  const writeLabel = `写${noun}`;
  const publishLabel = `发表${noun}`;
  const titleId = "atv-review-compose-title";
  const {
    activeBlockId,
    addImageFiles,
    canRedo,
    canUndo,
    clearDraft,
    commitDoc,
    confirmRemoveIntro,
    createBlockId,
    deleteBlock,
    doc,
    insertAtomicAfterActive,
    insertSubjectItem,
    insertVideoByUrl,
    phase,
    redo,
    reloadSession,
    requestFocus,
    resetForAnother,
    returnToEditing,
    savingDot,
    searchSubjects,
    session,
    setBlockType,
    setSubmodal,
    setValidationMsg,
    submit,
    submitError,
    submodal,
    toggleIntro,
    undo,
  } = controller;

  const charCount = useMemo(() => computeReviewCharCount(doc), [doc]);
  const paragraphCount = useMemo(
    () =>
      doc.blocks.filter(
        (b) => isTextBlock(b) && strippedLengthOfHtml(b.html) > 0
      ).length,
    [doc.blocks]
  );
  const slashCommands = useMemo(
    () => (slashState ? filterSlashCommands(slashState.query) : []),
    [slashState]
  );

  const activeBlock = doc.blocks.find((b) => b.id === activeBlockId);
  const activeBlockType = activeBlock?.type ?? "p";
  const boldDisabled = BOLD_DISABLED_TYPES.has(activeBlockType);

  useEffect(() => {
    if (!typingPulse || !focusMode) {
      setIsTypingDimmed(false);
      return;
    }
    setIsTypingDimmed(true);
    const timerId = window.setTimeout(() => setIsTypingDimmed(false), 1800);
    return () => window.clearTimeout(timerId);
  }, [focusMode, typingPulse]);

  const triggerTypingFade = useCallback(() => {
    if (focusMode) {
      setTypingPulse((n) => n + 1);
    }
  }, [focusMode]);

  const typewriterScroll = useCallback(
    (el: HTMLElement | null) => {
      const container = bodyRef.current;
      if (!focusMode || !el || !container) {
        return;
      }
      const rect = el.getBoundingClientRect();
      const cRect = container.getBoundingClientRect();
      const delta =
        rect.top + rect.height / 2 - (cRect.top + cRect.height * 0.46);
      if (Math.abs(delta) > 48) {
        container.scrollBy({ behavior: "smooth", top: delta });
      }
    },
    [focusMode]
  );

  const syncDomSelectionBubble = useCallback(() => {
    if (submodal || slashState || previewMode) {
      setBubblePos(null);
      return;
    }
    setBubblePos(
      readBubbleSelectionPosition(hostDoc, bodyRef.current, studioRef.current)
    );
  }, [hostDoc, previewMode, slashState, submodal]);

  useEffect(() => {
    hostDoc.addEventListener("selectionchange", syncDomSelectionBubble);
    return () =>
      hostDoc.removeEventListener("selectionchange", syncDomSelectionBubble);
  }, [hostDoc, syncDomSelectionBubble]);

  const syncActiveBlockHtml = useCallback(
    (blockId: string, html: string) => {
      commitDoc((prev) => ({
        ...prev,
        blocks: prev.blocks.map((blk) =>
          blk.id === blockId && isTextBlock(blk) ? { ...blk, html } : blk
        ),
      }));
    },
    [commitDoc]
  );

  const applyBold = useCallback(() => {
    if (!boldDisabled) {
      const nextHtml = wrapSelectionWithStrong(
        hostDoc,
        bodyRef.current,
        activeBlockId
      );
      if (nextHtml !== null) {
        syncActiveBlockHtml(activeBlockId, nextHtml);
        triggerTypingFade();
      }
    }
    setBubblePos(null);
  }, [
    activeBlockId,
    boldDisabled,
    hostDoc,
    syncActiveBlockHtml,
    triggerTypingFade,
  ]);

  const openLinkDialog = useCallback(() => {
    setBubblePos(null);
    setSubmodal(createLinkSubmodalState(hostDoc, doc, activeBlockId));
  }, [activeBlockId, doc, hostDoc, setSubmodal]);

  const openSlashMenu = useCallback(
    (blockId: string, el: HTMLElement, query: string) => {
      const rect = el.getBoundingClientRect();
      const bounds = readStudioBounds(hostDoc, studioRef.current);
      const top = Math.max(
        8,
        Math.min(bounds.height - 316, rect.bottom - bounds.top + 6)
      );
      const left = Math.max(
        12,
        Math.min(bounds.width - 260, rect.left - bounds.left)
      );
      setSlashState({ anchorBlockId: blockId, index: 0, left, query, top });
    },
    [hostDoc]
  );

  const executeSlashCommand = useCallback(
    (cmdId: SlashCommandId) => {
      const targetId = slashState?.anchorBlockId ?? activeBlockId;
      setSlashState(null);
      runSlashAction({
        cmdId,
        commitDoc,
        createBlockId,
        fileInputRef,
        insertAtomicAfterActive,
        introRef,
        setBlockType,
        setSubmodal,
        targetId,
        toggleIntro,
      });
    },
    [
      activeBlockId,
      commitDoc,
      createBlockId,
      insertAtomicAfterActive,
      setBlockType,
      setSubmodal,
      slashState?.anchorBlockId,
      toggleIntro,
    ]
  );

  const handleTextInput = useCallback(
    (block: ReviewTextBlock, el: HTMLElement) => {
      const rawText = el.textContent ?? "";
      const mdParsed = block.type === "p" ? parseMarkdownPrefix(rawText) : null;
      if (mdParsed) {
        setSlashState(null);
        commitDoc(
          (prev) => ({
            ...prev,
            blocks: prev.blocks.map((blk) =>
              blk.id === block.id
                ? { ...blk, html: mdParsed.rest, type: mdParsed.type }
                : blk
            ),
          }),
          { syncDom: true }
        );
        requestFocus(block.id, "end");
        return;
      }

      syncActiveBlockHtml(block.id, el.innerHTML);
      triggerTypingFade();

      if (rawText.startsWith("/")) {
        openSlashMenu(block.id, el, rawText.slice(1));
      } else if (slashState) {
        setSlashState(null);
      }
    },
    [
      commitDoc,
      openSlashMenu,
      requestFocus,
      slashState,
      syncActiveBlockHtml,
      triggerTypingFade,
    ]
  );

  const handleSlashKey = useCallback(
    (event: KeyboardEvent): boolean => {
      if (!slashState) {
        return false;
      }
      const count = Math.max(1, slashCommands.length);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSlashState((s) =>
          s ? { ...s, index: (s.index + 1) % count } : null
        );
        return true;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSlashState((s) =>
          s ? { ...s, index: (s.index - 1 + count) % count } : null
        );
        return true;
      }
      if (event.key === "Enter" && slashCommands.length > 0) {
        event.preventDefault();
        const chosen = slashCommands[slashState.index];
        if (chosen) {
          executeSlashCommand(chosen.id);
        }
        return true;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        setSlashState(null);
        return true;
      }
      return false;
    },
    [executeSlashCommand, slashCommands, slashState]
  );

  const handleTextKeyDown = useCallback(
    (event: KeyboardEvent, block: ReviewTextBlock, el: HTMLElement) => {
      if (handleSlashKey(event)) {
        return;
      }
      const liveHtml = el.innerHTML;
      const idx = doc.blocks.findIndex((b) => b.id === block.id);
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        const nextId = createBlockId();
        const isSep =
          block.type === "p" && plainTextOfHtml(liveHtml).trim() === "---";
        commitDoc(
          (prev) => {
            const curIdx = prev.blocks.findIndex((b) => b.id === block.id);
            const pos = curIdx === -1 ? prev.blocks.length - 1 : curIdx;
            const blocks = [...prev.blocks];
            if (isSep) {
              blocks.splice(
                pos,
                1,
                { id: block.id, type: "separator" },
                { html: "", id: nextId, type: "p" }
              );
            } else {
              blocks.splice(pos + 1, 0, { html: "", id: nextId, type: "p" });
            }
            return { ...prev, blocks };
          },
          { syncDom: isSep }
        );
        requestFocus(nextId, "start");
        return;
      }
      if (event.key === "Backspace" && strippedLengthOfHtml(liveHtml) === 0) {
        if (block.type !== "p") {
          event.preventDefault();
          setBlockType(block.id, "p");
          return;
        }
        if (idx > 0 && doc.blocks.length > 1) {
          event.preventDefault();
          const prevText = doc.blocks
            .slice(0, idx)
            .toReversed()
            .find(isTextBlock);
          deleteBlock(block.id);
          if (prevText) {
            requestFocus(prevText.id, "end");
          }
        }
        return;
      }
      handleBlockArrowNav(event, el, idx, doc.blocks, requestFocus);
    },
    [
      commitDoc,
      createBlockId,
      deleteBlock,
      doc.blocks,
      handleSlashKey,
      requestFocus,
      setBlockType,
    ]
  );

  const handlePublish = async () => {
    setHeadingMenuOpen(false);
    setWordPopoverOpen(false);
    setShortcutsOpen(false);
    const outcome = await submit();
    if (outcome.needsCaptcha) {
      setSettingsOpen(true);
    } else if (outcome.validationErr) {
      bodyRef.current?.scrollTo({ behavior: "smooth", top: 0 });
    }
  };

  const handleStudioEscape = () => {
    if (slashState) {
      setSlashState(null);
      return true;
    }
    if (submodal) {
      setSubmodal(null);
      return true;
    }
    if (
      [settingsOpen, wordPopoverOpen, shortcutsOpen, headingMenuOpen].some(
        Boolean
      )
    ) {
      setSettingsOpen(false);
      setWordPopoverOpen(false);
      setShortcutsOpen(false);
      setHeadingMenuOpen(false);
      return true;
    }
    if (fullscreenMode) {
      setFullscreenMode(false);
      return true;
    }
    return false;
  };

  const { displayTitle, isEditorView, poster } = computeStudioHeaderMeta(
    session,
    subjectPoster,
    subjectTitle,
    phase
  );
  const showFormattingRibbon = !previewMode && phase !== "submitting";

  useStudioDomListeners({
    addImageFiles,
    applyBold,
    isEditorView,
    openLinkDialog,
    redo,
    setDragCount,
    studioRef,
    undo,
  });

  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className={`atv-modal-overlay atv-rc-overlay${fullscreenMode ? " is-fullscreen" : ""}`}
      id="atv-review-compose-modal"
      onClose={onClose}
      onEscape={handleStudioEscape}
      preventClose={phase === "submitting"}
      surfaceClassName="atv-rc-surface"
    >
      {!isEditorView || !session ? (
        <StudioStateShell
          closeLabel={`关闭${writeLabel}`}
          kindLabel={writeLabel}
          poster={poster}
          subjectTitle={displayTitle}
          titleId={titleId}
        >
          <StudioNonEditingBody
            doc={doc}
            noun={noun}
            onClose={onClose}
            onLoginRequired={onLoginRequired}
            onReload={reloadSession}
            onResetForAnother={resetForAnother}
            onRetrySubmit={() => {
              submit();
            }}
            onReturnToEditing={returnToEditing}
            phase={phase}
            submitError={submitError}
            writeLabel={writeLabel}
          />
        </StudioStateShell>
      ) : (
        <section
          aria-label={writeLabel}
          class={`atv-rc-studio${focusMode ? " is-focus-mode" : ""}${isTypingDimmed ? " is-typing" : ""}`}
          ref={studioRef}
        >
          <div aria-hidden="true" class="atv-rc-top-accent" />
          {dragOver ? (
            <div class="atv-rc-drop-veil">
              <IconImage size={34} />
              <strong>松开即可将图片插入当前段落下方</strong>
              <span>支持多图拖入，也支持直接 ⌘V 粘贴截图</span>
            </div>
          ) : null}

          <StudioChromeBar
            displayTitle={displayTitle}
            focusMode={focusMode}
            fullscreenMode={fullscreenMode}
            onToggleFocus={() => {
              setFocusMode((prev) => !prev);
              setIsTypingDimmed(false);
            }}
            onToggleFullscreen={() => setFullscreenMode((prev) => !prev)}
            onToggleOutline={() => setOutlineOpen((prev) => !prev)}
            onTogglePreview={() => {
              if (!previewMode && !doc.title.trim()) {
                setValidationMsg("请填写标题");
                return;
              }
              setPreviewMode((prev) => !prev);
              setSettingsOpen(false);
              setWordPopoverOpen(false);
              setShortcutsOpen(false);
            }}
            outlineOpen={outlineOpen}
            phase={phase}
            poster={poster}
            previewMode={previewMode}
            savingDot={savingDot}
            titleId={titleId}
            writeLabel={writeLabel}
          />

          {showFormattingRibbon ? (
            <StudioFormattingRibbon
              activeBlock={activeBlock}
              activeBlockType={activeBlockType}
              addImageFiles={addImageFiles}
              applyBold={applyBold}
              boldDisabled={boldDisabled}
              canRedo={canRedo}
              canUndo={canUndo}
              commitDoc={commitDoc}
              createBlockId={createBlockId}
              fileInputRef={fileInputRef}
              headingMenuOpen={headingMenuOpen}
              insertAtomicAfterActive={insertAtomicAfterActive}
              introRef={introRef}
              openLinkDialog={openLinkDialog}
              redo={redo}
              requestFocus={requestFocus}
              setBlockType={setBlockType}
              setHeadingMenuOpen={setHeadingMenuOpen}
              setSubmodal={setSubmodal}
              showIntro={doc.showIntro}
              toggleIntro={toggleIntro}
              undo={undo}
            />
          ) : null}

          <StudioWorkspace
            bodyRef={bodyRef}
            charCount={charCount}
            controller={controller}
            handleTextInput={handleTextInput}
            handleTextKeyDown={handleTextKeyDown}
            introRef={introRef}
            noun={noun}
            openSlashMenu={openSlashMenu}
            outlineOpen={outlineOpen}
            previewMode={previewMode}
            session={session}
            setOutlineOpen={setOutlineOpen}
            typewriterScroll={typewriterScroll}
          />

          <StudioDockBar
            charCount={charCount}
            controller={controller}
            noun={noun}
            onPublish={() => {
              handlePublish();
            }}
            paragraphCount={paragraphCount}
            publishLabel={publishLabel}
            session={session}
            setSettingsOpen={setSettingsOpen}
            setShortcutsOpen={setShortcutsOpen}
            setWordPopoverOpen={setWordPopoverOpen}
            settingsOpen={settingsOpen}
            shortcutsOpen={shortcutsOpen}
            wordPopoverOpen={wordPopoverOpen}
          />

          <StudioEditorOverlays
            activeBlock={activeBlock}
            activeBlockId={activeBlockId}
            applyBold={applyBold}
            bubblePos={bubblePos}
            clearDraft={clearDraft}
            commitDoc={commitDoc}
            confirmRemoveIntro={confirmRemoveIntro}
            executeSlashCommand={executeSlashCommand}
            insertSubjectItem={insertSubjectItem}
            insertVideoByUrl={insertVideoByUrl}
            openLinkDialog={openLinkDialog}
            requestFocus={requestFocus}
            searchSubjects={searchSubjects}
            setBlockType={setBlockType}
            setBubblePos={setBubblePos}
            setSubmodal={setSubmodal}
            slashCommands={slashCommands}
            slashState={slashState}
            submodal={submodal}
          />
        </section>
      )}
    </ModalShell>
  );
};

export { ReviewComposeModal };
export type { ReviewComposeModalProps };
