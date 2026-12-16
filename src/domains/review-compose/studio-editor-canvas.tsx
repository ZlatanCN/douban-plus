import { Fragment } from "preact";
import type { RefObject } from "preact";
import { useEffect, useLayoutEffect, useRef } from "preact/hooks";

import { IconClose, IconPlay } from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";

import type {
  ReviewComposeBlock,
  ReviewComposeDocument,
  ReviewComposeSession,
  ReviewTextBlock,
  ReviewTextBlockType,
} from "./domain";
import {
  isTextBlock,
  parseInlineRuns,
  plainTextOfHtml,
  renderElementInlineRuns,
  strippedLengthOfHtml,
} from "./draft-serializer";
import { SUBJECT_TYPE_LABELS } from "./studio-dialogs";
import { IconFrameFull, IconFrameStandard, IconLink } from "./studio-icons";
import { StarRatingControl } from "./studio-popovers";
import type { ReviewComposeController } from "./use-review-compose";
import { STAR_VERDICTS } from "./use-review-compose";

const SLASH_COMMANDS = [
  {
    hint: "##",
    icon: "H2",
    id: "h2",
    kw: "h2 标题 一级 title",
    label: "一级标题",
  },
  {
    hint: "###",
    icon: "H3",
    id: "h3",
    kw: "h3 标题 二级 subtitle",
    label: "二级标题",
  },
  { hint: "####", icon: "H4", id: "h4", kw: "h4 标题 三级", label: "三级标题" },
  { hint: ">", icon: "“", id: "quote", kw: "quote 引用 台词", label: "引用块" },
  {
    hint: "多选/⌘V",
    icon: "图",
    id: "image",
    kw: "image img 图片 剧照",
    label: "插入图片",
  },
  {
    hint: "URL",
    icon: "▶",
    id: "video",
    kw: "video 视频 预告片",
    label: "插入视频",
  },
  {
    hint: "7 分类",
    icon: "▦",
    id: "subject",
    kw: "subject 书影音 电影 图书 音乐 游戏",
    label: "插入书影音等",
  },
  {
    hint: "---",
    icon: "—",
    id: "separator",
    kw: "hr sep 分隔线",
    label: "分隔线",
  },
  {
    hint: "导语",
    icon: "¶",
    id: "intro",
    kw: "intro 导语 摘要",
    label: "切换导语",
  },
] as const;

type SlashCommandId = (typeof SLASH_COMMANDS)[number]["id"];

const renderSafeInlineJsx = (html: string, discussionFormatting = false) =>
  parseInlineRuns(html).map((run, idx) => {
    if (run.type === "br") {
      return <br key={idx} />;
    }
    let inner = run.bold ? <strong>{run.value}</strong> : run.value;
    if (discussionFormatting && run.strike) {
      inner = <s>{inner}</s>;
    }
    if (discussionFormatting && run.mark) {
      inner = <mark>{inner}</mark>;
    }
    if (run.href) {
      return (
        <a href={run.href} key={idx} rel="noopener noreferrer" target="_blank">
          {inner}
        </a>
      );
    }
    return <Fragment key={idx}>{inner}</Fragment>;
  });

const ImageBlockCard = ({
  block,
  onDelete,
  onImageCaption,
  onImageLayout,
  onRetryImage,
  preview,
}: {
  block: Extract<ReviewComposeBlock, { type: "image" }>;
  onDelete?: ((id: string) => void) | undefined;
  onImageCaption?: ((id: string, caption: string) => void) | undefined;
  onImageLayout?:
    | ((id: string, layout: "standard" | "full") => void)
    | undefined;
  onRetryImage?: ((id: string) => void) | undefined;
  preview: boolean;
}) => {
  const isFull = block.layout === "full";
  const isUploading = block.status === "uploading";
  const isError = block.status === "error";

  let captionNode = null;
  if (preview) {
    if (block.caption) {
      captionNode = <p class="atv-rc-preview-caption">{block.caption}</p>;
    }
  } else {
    captionNode = (
      <input
        aria-label="图片描述"
        class="atv-rc-caption-input"
        onInput={(event) =>
          onImageCaption?.(block.id, event.currentTarget.value)
        }
        placeholder="添加图片描述（选填）"
        type="text"
        value={block.caption}
      />
    );
  }

  return (
    <div
      class={`atv-rc-atomic atv-rc-atomic-image${isFull ? " is-full" : ""}${isError ? " is-always-tools" : ""}`}
      data-block-id={block.id}
    >
      {preview ? null : (
        <div class="atv-rc-atomic-actions">
          {onImageLayout ? (
            <>
              <button
                aria-label="标准居中"
                class={`atv-rc-atomic-btn${isFull ? "" : " is-active"}`}
                onClick={() => onImageLayout?.(block.id, "standard")}
                title="标准居中"
                type="button"
              >
                <IconFrameStandard />
              </button>
              <button
                aria-label="通栏大图"
                class={`atv-rc-atomic-btn${isFull ? " is-active" : ""}`}
                onClick={() => onImageLayout?.(block.id, "full")}
                title="通栏大图"
                type="button"
              >
                <IconFrameFull />
              </button>
            </>
          ) : null}
          <button
            aria-label="删除图片"
            class="atv-rc-atomic-btn is-danger"
            onClick={() => onDelete?.(block.id)}
            title="删除图片"
            type="button"
          >
            <IconClose size={13} />
          </button>
        </div>
      )}
      <div class="atv-rc-atomic-image-frame">
        {block.src ? (
          <SafeImage
            alt={block.caption || "评论配图"}
            fallback={<div class="atv-rc-still-placeholder" />}
            loading="eager"
            src={block.src}
          />
        ) : (
          <div class="atv-rc-still-placeholder" />
        )}
        {isUploading ? (
          <output class="atv-rc-upload-overlay">
            <LoadingSpinner size="panel" tone="accent" />
            <div class="atv-rc-upload-track">
              <div
                class="atv-rc-upload-fill"
                style={{ width: `${block.progress}%` }}
              />
            </div>
            <span class="atv-rc-upload-pct">{block.progress}%</span>
            <span class="atv-sr-only">图片上传进度 {block.progress}%</span>
          </output>
        ) : null}
        {isError ? (
          <div class="atv-rc-upload-overlay">
            <span class="atv-rc-upload-err-text">
              {block.error || "上传失败"}
            </span>
            {preview ? null : (
              <button
                class="atv-rc-banner-btn"
                onClick={() => onRetryImage?.(block.id)}
                type="button"
              >
                重新上传
              </button>
            )}
          </div>
        ) : null}
      </div>
      {captionNode}
    </div>
  );
};

const VideoBlockCard = ({
  block,
  onDelete,
  preview,
}: {
  block: Extract<ReviewComposeBlock, { type: "video" }>;
  onDelete?: ((id: string) => void) | undefined;
  preview: boolean;
}) => (
  <div class="atv-rc-atomic atv-rc-atomic-video" data-block-id={block.id}>
    {preview ? null : (
      <div class="atv-rc-atomic-actions">
        <button
          aria-label="移除视频"
          class="atv-rc-atomic-btn is-danger"
          onClick={() => onDelete?.(block.id)}
          title="移除视频"
          type="button"
        >
          <IconClose size={13} />
        </button>
      </div>
    )}
    <div class="atv-rc-video-thumb">
      {block.poster || block.cover ? (
        <SafeImage alt={block.title} src={block.poster || block.cover} />
      ) : null}
      <div class="atv-rc-video-play">
        <IconPlay />
      </div>
      <span class="atv-rc-video-site">{block.siteNameCn}</span>
    </div>
    <div class="atv-rc-video-info">
      <div class="atv-rc-video-title">{block.title}</div>
      <div class="atv-rc-video-url">{block.url}</div>
    </div>
  </div>
);

const SubjectBlockCard = ({
  block,
  onDelete,
  preview,
}: {
  block: Extract<ReviewComposeBlock, { type: "subject" }>;
  onDelete?: ((id: string) => void) | undefined;
  preview: boolean;
}) => (
  <div class="atv-rc-atomic atv-rc-atomic-subject" data-block-id={block.id}>
    {preview ? null : (
      <div class="atv-rc-atomic-actions">
        <button
          aria-label="移除书影音卡片"
          class="atv-rc-atomic-btn is-danger"
          onClick={() => onDelete?.(block.id)}
          title="移除书影音卡片"
          type="button"
        >
          <IconClose size={13} />
        </button>
      </div>
    )}
    <div class={`atv-rc-subject-cover type-${block.subjectType}`}>
      <SafeImage alt="" fallback={block.title.slice(0, 2)} src={block.cover} />
    </div>
    <div class="atv-rc-subject-info">
      <div class="atv-rc-subject-head">
        <span class="atv-rc-subject-name">{block.title}</span>
        <span class="atv-rc-subject-type">
          {SUBJECT_TYPE_LABELS[block.subjectType] ?? block.subjectType}
        </span>
      </div>
      {block.ratingValue ? (
        <div class="atv-rc-subject-card-rating">
          <span>{block.ratingValue.toFixed(1)}</span>
        </div>
      ) : null}
      <div class="atv-rc-subject-summary">{block.summary}</div>
    </div>
  </div>
);

const AtomicBlockCard = ({
  block,
  onDelete,
  onImageCaption,
  onImageLayout,
  onRetryImage,
  preview,
}: {
  block: Exclude<ReviewComposeBlock, ReviewTextBlock>;
  onDelete?: (id: string) => void;
  onImageCaption?: (id: string, caption: string) => void;
  onImageLayout?: (id: string, layout: "standard" | "full") => void;
  onRetryImage?: (id: string) => void;
  preview: boolean;
}) => {
  if (block.type === "image") {
    return (
      <ImageBlockCard
        block={block}
        onDelete={onDelete}
        onImageCaption={onImageCaption}
        onImageLayout={onImageLayout}
        onRetryImage={onRetryImage}
        preview={preview}
      />
    );
  }
  if (block.type === "video") {
    return (
      <VideoBlockCard block={block} onDelete={onDelete} preview={preview} />
    );
  }
  if (block.type === "subject") {
    return (
      <SubjectBlockCard block={block} onDelete={onDelete} preview={preview} />
    );
  }
  return (
    <div class="atv-rc-atomic atv-rc-atomic-separator" data-block-id={block.id}>
      {preview ? null : (
        <div class="atv-rc-atomic-actions">
          <button
            aria-label="删除分隔线"
            class="atv-rc-atomic-btn is-danger"
            onClick={() => onDelete?.(block.id)}
            title="删除分隔线"
            type="button"
          >
            <IconClose size={13} />
          </button>
        </div>
      )}
      <div class="atv-rc-sep-rule" />
    </div>
  );
};

const TextBlockEditor = ({
  block,
  domSyncNonce,
  focusRequest,
  onFocusBlock,
  onInputBlock,
  onKeyDownBlock,
  placeholder,
  discussionFormatting = false,
  readOnly = false,
}: {
  block: ReviewTextBlock;
  discussionFormatting?: boolean;
  readOnly?: boolean;
  domSyncNonce: number;
  focusRequest: ReviewComposeController["focusRequest"];
  onFocusBlock: (id: string, el: HTMLElement) => void;
  onInputBlock: (block: ReviewTextBlock, el: HTMLElement) => void;
  onKeyDownBlock: (
    event: KeyboardEvent,
    block: ReviewTextBlock,
    el: HTMLElement
  ) => void;
  placeholder: string;
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const lastSyncRef = useRef<{ blockId: string; nonce: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) {
      lastSyncRef.current = null;
      return;
    }
    if (
      lastSyncRef.current?.nonce === domSyncNonce &&
      lastSyncRef.current?.blockId === block.id
    ) {
      return;
    }
    lastSyncRef.current = { blockId: block.id, nonce: domSyncNonce };
    renderElementInlineRuns(el, block.html, discussionFormatting);
  }, [domSyncNonce, block.id, block.html, discussionFormatting, readOnly]);

  useEffect(() => {
    const el = ref.current;
    if (!el || readOnly) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      onKeyDownBlock(event, block, el);
    };
    el.addEventListener("keydown", handleKeyDown);
    return () => el.removeEventListener("keydown", handleKeyDown);
  }, [block, onKeyDownBlock, readOnly]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !focusRequest || focusRequest.blockId !== block.id) {
      return;
    }
    el.focus({ preventScroll: true });
    const sel = window.getSelection();
    if (!sel) {
      return;
    }
    const range = document.createRange();
    range.selectNodeContents(el);
    range.collapse(focusRequest.position === "start");
    sel.removeAllRanges();
    sel.addRange(range);
  }, [block.id, focusRequest]);

  const cls = block.type === "p" ? "" : ` is-${block.type}`;
  if (readOnly) {
    const Tag = block.type === "quote" ? "blockquote" : block.type;
    return (
      <Tag
        class={`atv-rc-text-block${cls}`}
        data-text-id={block.id}
        contentEditable={false}
      >
        {renderSafeInlineJsx(block.html, discussionFormatting)}
      </Tag>
    );
  }
  return (
    <div
      class={`atv-rc-text-block${cls}`}
      aria-label={discussionFormatting ? "讨论正文" : undefined}
      contentEditable
      data-placeholder={placeholder}
      data-text-id={block.id}
      onFocus={(event) => onFocusBlock(block.id, event.currentTarget)}
      onInput={(event) => onInputBlock(block, event.currentTarget)}
      ref={ref}
    />
  );
};

const PreviewCanvas = ({
  doc,
  noun,
  session,
}: {
  doc: ReviewComposeDocument;
  noun: string;
  session: ReviewComposeSession;
}) => (
  <div class="atv-rc-measure atv-rc-preview-shell">
    <div class="atv-rc-preview-meta">
      <span class="atv-rc-avatar-dot">{session.user.name.slice(0, 1)}</span>
      <strong>{session.user.name}</strong>
      <span>评论 {session.subject.title}</span>
      {session.subject.isReleased && doc.rating > 0 ? (
        <span class="atv-rc-preview-rating">
          {"★".repeat(doc.rating)}
          {"☆".repeat(5 - doc.rating)} {STAR_VERDICTS[doc.rating]}
        </span>
      ) : null}
    </div>
    <h1 class="atv-rc-preview-title">{doc.title || "（未填写标题）"}</h1>
    {doc.spoiler ? (
      <div class="atv-rc-preview-spoiler">⚠ {session.spoilerLabel}</div>
    ) : null}
    {doc.showIntro && doc.intro.trim() ? (
      <div class="atv-rc-preview-intro">{doc.intro}</div>
    ) : null}
    <div class="atv-rc-preview-content">
      {doc.blocks.map((block) => {
        if (isTextBlock(block)) {
          if (!strippedLengthOfHtml(block.html)) {
            return null;
          }
          const inner = renderSafeInlineJsx(block.html);
          if (block.type === "h2") {
            return (
              <h2 id={`atv-rc-prev-${block.id}`} key={block.id}>
                {inner}
              </h2>
            );
          }
          if (block.type === "h3") {
            return (
              <h3 id={`atv-rc-prev-${block.id}`} key={block.id}>
                {inner}
              </h3>
            );
          }
          if (block.type === "h4") {
            return (
              <h4 id={`atv-rc-prev-${block.id}`} key={block.id}>
                {inner}
              </h4>
            );
          }
          if (block.type === "quote") {
            return <blockquote key={block.id}>{inner}</blockquote>;
          }
          return <p key={block.id}>{inner}</p>;
        }
        return <AtomicBlockCard block={block} key={block.id} preview />;
      })}
    </div>
    <div class="atv-rc-preview-footer">
      <span>
        {doc.original
          ? `© 豆瓣原创${noun} · 未经许可禁止转载`
          : "© 本文版权归作者所有"}
      </span>
      {doc.aiGenerated ? <span>· 包含人工智能生成内容</span> : null}
      {session.canDonate && doc.donate ? <span>· 已开启读者赞赏</span> : null}
    </div>
  </div>
);

const OutlineRail = ({
  activeBlockId,
  charCount,
  doc,
  onClose,
  onJump,
  open,
}: {
  activeBlockId: string;
  charCount: number;
  doc: ReviewComposeDocument;
  onClose: () => void;
  onJump: (blockId: string) => void;
  open: boolean;
}) => {
  if (!open) {
    return null;
  }
  const headings = doc.blocks.filter(
    (b): b is ReviewTextBlock =>
      b.type === "h2" || b.type === "h3" || b.type === "h4"
  );
  const minutes = Math.max(1, Math.ceil(charCount / 350));
  const images = doc.blocks.filter((b) => b.type === "image").length;
  const videos = doc.blocks.filter((b) => b.type === "video").length;
  const subjects = doc.blocks.filter((b) => b.type === "subject").length;
  return (
    <aside aria-label="长评大纲目录" class="atv-rc-outline-rail">
      <div class="atv-rc-outline-kicker">
        <span>大纲目录</span>
        <button
          aria-label="收起大纲"
          class="atv-rc-atomic-btn"
          onClick={onClose}
          type="button"
        >
          <IconClose size={13} />
        </button>
      </div>
      <div class="atv-rc-outline-list">
        {headings.length === 0 ? (
          <p class="atv-rc-outline-empty">
            输入 <code>## </code> 即可生成大纲目录
          </p>
        ) : (
          headings.map((h) => (
            <button
              class={`atv-rc-outline-item lvl-${h.type}${activeBlockId === h.id ? " is-active" : ""}`}
              key={h.id}
              onClick={() => onJump(h.id)}
              type="button"
            >
              {plainTextOfHtml(h.html).trim() || "（未命名小节）"}
            </button>
          ))
        )}
      </div>
      <div class="atv-rc-outline-meta">
        共 <strong>{charCount}</strong> 字 · 预计读完约 {minutes} 分钟
        <br />
        {images} 图 · {videos} 视频 · {subjects} 书影音
      </div>
    </aside>
  );
};

const BubbleSelectionBar = ({
  onBold,
  onHeading,
  onLink,
  position,
}: {
  onBold: () => void;
  onHeading: (type: ReviewTextBlockType) => void;
  onLink: () => void;
  position: { left: number; top: number } | null;
}) => {
  if (!position) {
    return null;
  }
  return (
    <div
      aria-label="划词快捷格式"
      class="atv-rc-bubble-menu"
      onMouseDown={(event) => event.preventDefault()}
      role="toolbar"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      tabIndex={-1}
    >
      <button
        class="atv-rc-bubble-btn"
        onClick={onBold}
        title="加粗 ⌘B"
        type="button"
      >
        B
      </button>
      <button
        aria-label="插入链接"
        class="atv-rc-bubble-btn"
        onClick={onLink}
        title="插入链接 ⌘K"
        type="button"
      >
        <IconLink size={13} />
      </button>
      <button
        class="atv-rc-bubble-btn"
        onClick={() => onHeading("quote")}
        title="切换引用"
        type="button"
      >
        “
      </button>
      <button
        class="atv-rc-bubble-btn"
        onClick={() => onHeading("h2")}
        title="设为一级标题"
        type="button"
      >
        H2
      </button>
      <button
        class="atv-rc-bubble-btn"
        onClick={() => onHeading("h3")}
        title="设为二级标题"
        type="button"
      >
        H3
      </button>
    </div>
  );
};

const SlashCommandPalette = <Id extends string>({
  commands,
  onSelect,
  position,
  selectedIndex,
}: {
  commands: readonly { id: Id; hint: string; label: string; icon: string }[];
  onSelect: (id: Id) => void;
  position: { left: number; top: number } | null;
  selectedIndex: number;
}) => {
  if (!position) {
    return null;
  }
  return (
    <section
      aria-label="快捷插入命令"
      class="atv-rc-slash-menu"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
    >
      <div class="atv-rc-slash-kicker">快捷插入 · ↑↓ 选择 · ↵ 确认</div>
      {commands.length === 0 ? (
        <p class="atv-rc-slash-empty">无匹配命令，按 Esc 取消</p>
      ) : (
        commands.map((cmd, idx) => (
          <button
            class={`atv-rc-slash-item${idx === selectedIndex ? " is-selected" : ""}`}
            key={cmd.id}
            onClick={() => onSelect(cmd.id)}
            onMouseDown={(event) => event.preventDefault()}
            type="button"
          >
            <span class="atv-rc-slash-icon">{cmd.icon}</span>
            <span class="atv-rc-slash-label">{cmd.label}</span>
            <span class="atv-rc-slash-hint">{cmd.hint}</span>
          </button>
        ))
      )}
    </section>
  );
};

const autoGrowTextarea = (el: HTMLTextAreaElement | null) => {
  if (!el) {
    return;
  }
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
};

const EditableFieldsHeader = ({
  controller,
  introRef,
  noun,
  session,
}: {
  controller: ReviewComposeController;
  introRef: RefObject<HTMLTextAreaElement | null>;
  noun: string;
  session: ReviewComposeSession;
}) => {
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const {
    commitDoc,
    dismissRestoredDraftBanner,
    dismissValidationMsg,
    doc,
    domSyncNonce,
    restoredDraftBanner,
    toggleIntro,
    validationMsg,
  } = controller;

  useLayoutEffect(() => {
    autoGrowTextarea(titleRef.current);
    autoGrowTextarea(introRef.current);
  }, [domSyncNonce, doc.title, doc.intro, doc.showIntro, introRef]);

  useEffect(() => {
    if (typeof ResizeObserver === "undefined" || !titleRef.current) {
      return;
    }
    const observer = new ResizeObserver(() => {
      autoGrowTextarea(titleRef.current);
      autoGrowTextarea(introRef.current);
    });
    observer.observe(titleRef.current);
    return () => observer.disconnect();
  }, [introRef]);

  return (
    <>
      {validationMsg ? (
        <div class="atv-rc-banner is-error" role="alert">
          <span>{validationMsg}</span>
          <button
            class="atv-rc-banner-btn"
            onClick={dismissValidationMsg}
            type="button"
          >
            知道了
          </button>
        </div>
      ) : null}

      {restoredDraftBanner ? (
        <div class="atv-rc-banner is-info">
          <span>检测到上次未发表的本地草稿，已自动恢复</span>
          <button
            class="atv-rc-banner-btn"
            onClick={dismissRestoredDraftBanner}
            type="button"
          >
            收起
          </button>
        </div>
      ) : null}

      {session.subject.isReleased ? (
        <div class="atv-rc-rating-ribbon">
          <span class="atv-rc-rating-label">给个评价吧</span>
          <StarRatingControl
            onToggle={(star) =>
              commitDoc((prev) => ({
                ...prev,
                rating: prev.rating === star ? 0 : star,
              }))
            }
            prefix="canvas"
            rating={doc.rating}
          />
        </div>
      ) : (
        <div class="atv-rc-unreleased-note">
          该作品尚未上映 / 开播，暂不展示星级评分
        </div>
      )}

      <textarea
        aria-label="评论标题"
        class={`atv-rc-title-input${validationMsg === "请填写标题" ? " is-invalid" : ""}`}
        id="atv-review-compose-title-input"
        onInput={(event) => {
          const nextTitle = event.currentTarget.value.replaceAll(/\r?\n/gu, "");
          if (event.currentTarget.value !== nextTitle) {
            event.currentTarget.value = nextTitle;
          }
          autoGrowTextarea(event.currentTarget);
          commitDoc((prev) => ({ ...prev, title: nextTitle }));
          if (validationMsg === "请填写标题" && nextTitle.trim()) {
            dismissValidationMsg();
          }
        }}
        placeholder="添加标题"
        ref={titleRef}
        rows={1}
        value={doc.title}
      />

      {doc.showIntro ? (
        <div class="atv-rc-intro-box">
          <div class="atv-rc-intro-head">
            <span>导语</span>
            <button
              aria-label="删除导语"
              class="atv-rc-atomic-btn"
              onClick={() => {
                toggleIntro();
              }}
              title="删除导语"
              type="button"
            >
              <IconClose size={13} />
            </button>
          </div>
          <textarea
            aria-label="导语"
            class="atv-rc-intro-input"
            onInput={(event) => {
              autoGrowTextarea(event.currentTarget);
              commitDoc((prev) => ({
                ...prev,
                intro: event.currentTarget.value,
              }));
            }}
            placeholder={`提炼一句导语，帮助读者更快进入这篇${noun}...`}
            ref={introRef}
            rows={2}
            value={doc.intro}
          />
        </div>
      ) : null}
    </>
  );
};

export {
  AtomicBlockCard,
  BubbleSelectionBar,
  EditableFieldsHeader,
  OutlineRail,
  PreviewCanvas,
  SLASH_COMMANDS,
  SlashCommandPalette,
  TextBlockEditor,
};
export type { SlashCommandId };
