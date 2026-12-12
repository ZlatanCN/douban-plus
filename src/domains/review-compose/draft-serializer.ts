import type {
  ReviewComposeBlock,
  ReviewComposeDocument,
  ReviewTextBlockType,
} from "./domain";

type DraftInlineStyleRange = {
  length: number;
  offset: number;
  style: "BOLD";
};

type DraftEntityRange = {
  key: number;
  length: number;
  offset: number;
};

type DraftRawBlock = {
  data: Record<string, never>;
  depth: number;
  entityRanges: DraftEntityRange[];
  inlineStyleRanges: DraftInlineStyleRange[];
  key: string;
  text: string;
  type:
    | "unstyled"
    | "header-two"
    | "header-three"
    | "header-four"
    | "blockquote"
    | "atomic";
};

type DraftRawEntity = {
  data: Record<string, unknown>;
  mutability: "IMMUTABLE" | "MUTABLE";
  type: "IMAGE" | "VIDEO" | "SUBJECT" | "SEPARATOR" | "LINK";
};

type DraftRawContentState = {
  blocks: DraftRawBlock[];
  entityMap: Record<string, DraftRawEntity>;
};

const DRAFT_BLOCK_TYPES: Record<ReviewTextBlockType, DraftRawBlock["type"]> = {
  h2: "header-two",
  h3: "header-three",
  h4: "header-four",
  p: "unstyled",
  quote: "blockquote",
};

const TEXT_BLOCK_TYPES = new Set<ReviewComposeBlock["type"]>([
  "p",
  "h2",
  "h3",
  "h4",
  "quote",
]);

const isTextBlock = (
  block: ReviewComposeBlock
): block is Extract<ReviewComposeBlock, { type: ReviewTextBlockType }> =>
  TEXT_BLOCK_TYPES.has(block.type);

const blockKeyFromId = (
  id: string,
  index: number,
  usedKeys: Set<string>
): string => {
  const cleaned = id.replaceAll(/[^a-zA-Z0-9]/gu, "");
  const base = cleaned.slice(0, 8) || `blk${index}`;
  let candidate = base;
  let suffix = index;
  while (usedKeys.has(candidate)) {
    candidate = `${base.slice(0, 5)}${suffix.toString(36)}`;
    suffix += 1;
  }
  usedKeys.add(candidate);
  return candidate;
};

const parseInlineHtml = (
  html: string,
  registerLink: (url: string) => number
): {
  entityRanges: DraftEntityRange[];
  inlineStyleRanges: DraftInlineStyleRange[];
  text: string;
} => {
  const parsed = new DOMParser().parseFromString(
    `<div>${html}</div>`,
    "text/html"
  );
  const root = parsed.body.firstElementChild;
  if (!root) {
    return { entityRanges: [], inlineStyleRanges: [], text: "" };
  }

  let text = "";
  const inlineStyleRanges: DraftInlineStyleRange[] = [];
  const entityRanges: DraftEntityRange[] = [];

  const appendText = (chunk: string, bold: boolean, linkUrl: string | null) => {
    if (!chunk) {
      return;
    }
    const offset = text.length;
    text += chunk;
    const { length } = chunk;
    if (bold) {
      inlineStyleRanges.push({ length, offset, style: "BOLD" });
    }
    if (linkUrl) {
      entityRanges.push({
        key: registerLink(linkUrl),
        length,
        offset,
      });
    }
  };

  const walk = (node: Node, bold: boolean, linkUrl: string | null): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      appendText(node.textContent ?? "", bold, linkUrl);
      return;
    }
    if (!(node instanceof Element)) {
      return;
    }
    const tag = node.tagName.toLowerCase();
    if (tag === "br") {
      appendText("\n", bold, linkUrl);
      return;
    }
    const nextBold = bold || tag === "strong" || tag === "b";
    let nextLink = linkUrl;
    if (tag === "a") {
      const href = node.getAttribute("href")?.trim();
      if (href && /^(?:https?:\/\/|\/)/iu.test(href)) {
        nextLink = href;
      }
    }
    for (const child of node.childNodes) {
      walk(child, nextBold, nextLink);
    }
  };

  for (const child of root.childNodes) {
    walk(child, false, null);
  }

  return { entityRanges, inlineStyleRanges, text };
};

const plainTextOfHtml = (html: string): string => {
  const parsed = new DOMParser().parseFromString(
    `<div>${html}</div>`,
    "text/html"
  );
  const root = parsed.body.firstElementChild;
  if (!root) {
    return "";
  }
  return (root.textContent ?? "").replaceAll("\u00A0", " ");
};

const strippedLengthOfHtml = (html: string): number =>
  plainTextOfHtml(html).replaceAll(/\s+/gu, "").length;

const serializeToDraftRaw = (
  doc: ReviewComposeDocument
): DraftRawContentState => {
  const blocks: DraftRawBlock[] = [];
  const entityMap: Record<string, DraftRawEntity> = {};
  const usedKeys = new Set<string>();
  let nextEntityKey = 0;

  const addEntity = (entity: DraftRawEntity): number => {
    const key = nextEntityKey;
    nextEntityKey += 1;
    entityMap[String(key)] = entity;
    return key;
  };

  for (const [index, block] of doc.blocks.entries()) {
    const key = blockKeyFromId(block.id, index, usedKeys);
    if (isTextBlock(block)) {
      const parsed = parseInlineHtml(block.html, (url) =>
        addEntity({ data: { url }, mutability: "MUTABLE", type: "LINK" })
      );
      blocks.push({
        data: {},
        depth: 0,
        entityRanges: parsed.entityRanges,
        inlineStyleRanges: block.type === "p" ? parsed.inlineStyleRanges : [],
        key,
        text: parsed.text,
        type: DRAFT_BLOCK_TYPES[block.type],
      });
      continue;
    }

    let entityKey: number;
    if (block.type === "image") {
      entityKey = addEntity({
        data: {
          caption: block.caption,
          float: block.layout === "full" ? "center" : "left",
          ...(block.photoId ? { id: block.photoId } : {}),
          src: block.src,
        },
        mutability: "IMMUTABLE",
        type: "IMAGE",
      });
    } else if (block.type === "video") {
      entityKey = addEntity({
        data: {
          caption: block.caption,
          cover: block.cover,
          flash_html: block.flashHtml,
          html5_video_url: block.html5VideoUrl,
          mp4_video_url: block.mp4VideoUrl,
          poster: block.poster,
          site_name_cn: block.siteNameCn,
          support_https: block.supportHttps,
          title: block.title,
          url: block.url,
        },
        mutability: "IMMUTABLE",
        type: "VIDEO",
      });
    } else if (block.type === "subject") {
      entityKey = addEntity({
        data: {
          cover: block.cover,
          ...(block.digestType ? { digestType: block.digestType } : {}),
          id: block.subjectId,
          rating:
            block.ratingValue === null
              ? null
              : { reason: block.ratingReason, value: block.ratingValue },
          summary: block.summary,
          title: block.title,
          type: block.subjectType,
          url: block.url,
        },
        mutability: "IMMUTABLE",
        type: "SUBJECT",
      });
    } else {
      entityKey = addEntity({
        data: {},
        mutability: "IMMUTABLE",
        type: "SEPARATOR",
      });
    }

    blocks.push({
      data: {},
      depth: 0,
      entityRanges: [{ key: entityKey, length: 1, offset: 0 }],
      inlineStyleRanges: [],
      key,
      text: " ",
      type: "atomic",
    });
  }

  if (blocks.length === 0) {
    blocks.push({
      data: {},
      depth: 0,
      entityRanges: [],
      inlineStyleRanges: [],
      key: "empty0",
      text: "",
      type: "unstyled",
    });
  }

  return { blocks, entityMap };
};

const computeReviewCharCount = (doc: ReviewComposeDocument): number => {
  let count = 0;
  for (const block of doc.blocks) {
    if (isTextBlock(block)) {
      count += strippedLengthOfHtml(block.html);
    } else if (block.type === "image") {
      count += block.caption.length;
    } else if (block.type === "video" && block.supportHttps) {
      count += block.caption.length;
    }
  }
  return count;
};

const isReviewDocumentBlank = (doc: ReviewComposeDocument): boolean => {
  let textCount = 0;
  let atomicCount = 0;
  for (const block of doc.blocks) {
    if (isTextBlock(block)) {
      textCount += strippedLengthOfHtml(block.html);
    } else {
      atomicCount += 1;
    }
  }
  return textCount === 0 && atomicCount === 0;
};

const REVIEW_MIN_CHARS = 140;

const validateReviewDocument = (
  doc: ReviewComposeDocument,
  options: { captchaInput: string; requireCaptcha: boolean }
): string => {
  if (
    doc.blocks.some(
      (block) => block.type === "image" && block.status === "uploading"
    )
  ) {
    return "还有图片没传完";
  }
  if (!doc.title.trim()) {
    return "请填写标题";
  }
  if (isReviewDocumentBlank(doc)) {
    return "还没写正文";
  }
  if (computeReviewCharCount(doc) < REVIEW_MIN_CHARS) {
    return `正文字数不能少于${REVIEW_MIN_CHARS}字`;
  }
  if (options.requireCaptcha && !options.captchaInput.trim()) {
    return "请输入安全验证码";
  }
  return "";
};

const HTTP_URL_PATTERN =
  /^(?:https?:\/\/)(?:[^\s/?#]+\.)+[^\s/?#]{2,}(?:[/?#].*)?$/iu;
const IQIYI_PATTERN = /(?:http|https):\/\/(?:www\.)?iqiyi\.com\/v_/iu;

const validateVideoPageUrl = (rawUrl: string): string => {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return "请填写链接";
  }
  if (!HTTP_URL_PATTERN.test(trimmed)) {
    return "请填写完整且有效的链接";
  }
  if (IQIYI_PATTERN.test(trimmed)) {
    return "不支持的视频网站";
  }
  return "";
};

type InlineLink = {
  href: string;
  subject: string | undefined;
  title: string | undefined;
};
type InlineRun = (
  | {
      type: "text";
      value: string;
      bold: boolean;
      href?: string;
      mark: boolean;
      strike: boolean;
    }
  | { type: "br" }
) & { link?: InlineLink | undefined };

const parseInlineRuns = (html: string): InlineRun[] => {
  const parsed = new DOMParser().parseFromString(
    `<div>${html}</div>`,
    "text/html"
  );
  const root = parsed.body.firstElementChild;
  if (!root) {
    return [];
  }
  const runs: InlineRun[] = [];
  const walk = (
    node: Node,
    bold: boolean,
    link?: InlineLink,
    mark = false,
    strike = false
  ): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.textContent ?? "";
      if (value) {
        runs.push({
          bold,
          ...(link ? { href: link.href, link } : {}),
          mark,
          strike,
          type: "text",
          value,
        });
      }
      return;
    }
    if (!(node instanceof HTMLElement)) {
      return;
    }
    const tag = node.tagName.toLowerCase();
    if (tag === "br") {
      runs.push({ type: "br", link });
      return;
    }
    const nextBold = bold || tag === "strong" || tag === "b";
    let nextLink = link;
    if (tag === "a") {
      const raw = node.getAttribute("href")?.trim();
      if (raw && /^(?:https?:\/\/|\/)/iu.test(raw)) {
        nextLink = {
          href: raw,
          subject: node.dataset.subject ?? undefined,
          title: node.dataset.linkTitle ?? undefined,
        };
      }
    }
    for (const child of node.childNodes) {
      walk(
        child,
        nextBold,
        nextLink,
        mark || tag === "mark",
        strike || ["s", "strike", "del"].includes(tag)
      );
    }
  };
  for (const child of root.childNodes) {
    walk(child, false);
  }
  return runs;
};

const renderElementInlineRuns = (
  target: HTMLElement,
  html: string,
  discussionFormatting = false
): void => {
  const owner = target.ownerDocument;
  const fragment = owner.createDocumentFragment();
  let previousLink: InlineLink | undefined;
  let container: DocumentFragment | HTMLAnchorElement = fragment;
  for (const run of parseInlineRuns(html)) {
    if (run.link !== previousLink) {
      previousLink = run.link;
      container = fragment;
      if (run.link) {
        const anchor = owner.createElement("a");
        anchor.href = run.link.href;
        anchor.rel = "noopener noreferrer";
        anchor.target = "_blank";
        if (discussionFormatting && run.link.subject) {
          anchor.dataset.subject = run.link.subject;
        }
        if (discussionFormatting && run.link.title) {
          anchor.dataset.linkTitle = run.link.title;
        }
        fragment.append(anchor);
        container = anchor;
      }
    }
    if (run.type === "br") {
      container.append(owner.createElement("br"));
      continue;
    }
    let node: Node = owner.createTextNode(run.value);
    if (run.bold) {
      const strong = owner.createElement("strong");
      strong.append(node);
      node = strong;
    }
    if (discussionFormatting && run.strike) {
      const strike = owner.createElement("s");
      strike.append(node);
      node = strike;
    }
    if (discussionFormatting && run.mark) {
      const mark = owner.createElement("mark");
      mark.append(node);
      node = mark;
    }
    container.append(node);
  }
  target.replaceChildren(fragment);
};

export {
  computeReviewCharCount,
  isReviewDocumentBlank,
  isTextBlock,
  parseInlineRuns,
  plainTextOfHtml,
  renderElementInlineRuns,
  REVIEW_MIN_CHARS,
  serializeToDraftRaw,
  strippedLengthOfHtml,
  validateReviewDocument,
  validateVideoPageUrl,
};
export type { DraftRawContentState, InlineRun };
