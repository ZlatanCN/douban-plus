import type {
  ReviewComposeBlock,
  ReviewTextBlock,
  ReviewTextBlockType,
} from "../review-compose/domain";

type DiscussionTextBlock = ReviewTextBlock & {
  alignment?: "center";
  format?: "ordered" | "unordered" | "highlight";
};
type DiscussionMediaBlock = Extract<
  ReviewComposeBlock,
  { type: "image" | "subject" | "video" }
> & { nativeData?: Readonly<Record<string, unknown>> };
type DiscussionComposeBlock =
  | DiscussionTextBlock
  | DiscussionMediaBlock
  | Extract<ReviewComposeBlock, { type: "separator" }>;

type EntityData = Record<string, unknown>;
type DraftEntity = { data: EntityData; mutability: string; type: string };
type Range = { length: number; offset: number };
type Style = "BOLD" | "STRIKETHROUGH" | "MARK";
type StyleRange = Range & { style: Style };
type EntityRange = Range & { key: number };

const textTypes = {
  h2: "header-two",
  h3: "header-three",
  h4: "header-four",
  p: "unstyled",
  quote: "blockquote",
} satisfies Record<ReviewTextBlockType, string>;
const formats = {
  highlight: "highlight-block",
  ordered: "ordered-list-item",
  unordered: "unordered-list-item",
} satisfies Record<NonNullable<DiscussionTextBlock["format"]>, string>;
const tagsByStyle: Record<Style, string> = {
  BOLD: "strong",
  MARK: "mark",
  STRIKETHROUGH: "s",
};
const stylesByTag = new Map<string, Style>([
  ["B", "BOLD"],
  ["STRONG", "BOLD"],
  ["S", "STRIKETHROUGH"],
  ["STRIKE", "STRIKETHROUGH"],
  ["DEL", "STRIKETHROUGH"],
  ["MARK", "MARK"],
]);

const isLink = (url: string): boolean => /^(?:https?:\/\/|\/)/iu.test(url);

const encodeLink = (
  link: HTMLElement,
  url: string,
  label: string
): DraftEntity => {
  const subject = parseRawContent(link.dataset.subject);
  if (subject && isInlineSubject(subject)) {
    return {
      data: {
        ...subject,
        display: "inline",
        subject_type: subject.type ?? subject.subject_type,
        url,
      },
      mutability: "IMMUTABLE",
      type: "SUBJECT",
    };
  }
  return {
    data: { display: "inline", title: link.dataset.linkTitle ?? label, url },
    mutability: "IMMUTABLE",
    type: "LINK",
  };
};

const encodeInline = (
  html: string,
  addEntity: (entity: DraftEntity) => number
) => {
  const root = new DOMParser().parseFromString(
    `<body>${html}`,
    "text/html"
  ).body;
  const inlineStyleRanges: StyleRange[] = [];
  const entityRanges: EntityRange[] = [];
  let text = "";
  let fullSubject = false;
  let previous: StyleRange[] = [];

  const appendText = (chunk: string, styles: readonly Style[]) => {
    if (chunk.length === 0) {
      return;
    }
    if (
      previous.length === styles.length &&
      previous.every((range, index) => range.style === styles[index])
    ) {
      for (const range of previous) {
        range.length += chunk.length;
      }
    } else {
      previous = styles.map((style) => ({
        length: chunk.length,
        offset: text.length,
        style,
      }));
      inlineStyleRanges.push(...previous);
    }
    text += chunk;
  };

  const walk = (node: Node, styles: readonly Style[]): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      appendText(node.textContent ?? "", styles);
      return;
    }
    if (!(node instanceof HTMLElement)) {
      return;
    }
    if (node.tagName === "BR") {
      appendText("\n", styles);
      return;
    }
    const style = stylesByTag.get(node.tagName);
    const nextStyles = style
      ? [...new Set([...styles, style])].toSorted()
      : styles;
    const href =
      node.tagName === "A" ? node.getAttribute("href")?.trim() : null;
    const offset = text.length;
    const linked = href && isLink(href);
    if (linked) {
      previous = [];
    }
    for (const child of node.childNodes) {
      walk(child, nextStyles);
    }
    const length = text.length - offset;
    if (linked && length > 0) {
      const entity = encodeLink(node, href, text.slice(offset));
      const key = addEntity(entity);
      fullSubject = entity.type === "SUBJECT" && offset === 0;
      entityRanges.push({ key, length, offset });
      previous = [];
    }
  };

  for (const child of root.childNodes) {
    walk(child, []);
  }
  // The native editor adds a space to distinguish a standalone inline subject from a card.
  if (fullSubject && entityRanges[0]?.length === text.length) {
    text += " ";
  }
  return { entityRanges, inlineStyleRanges, text };
};

const atomicEntity = (
  block: Exclude<DiscussionComposeBlock, DiscussionTextBlock>,
  key: number
): Omit<DraftEntity, "mutability"> => {
  if (block.type === "separator") {
    return { data: { entityKey: key }, type: "SEPARATOR" };
  }
  const data = block.nativeData;
  if (block.type === "image") {
    return {
      data: {
        ...data,
        caption: block.caption,
        ...(block.photoId
          ? {
              id:
                idString(data?.id) === block.photoId ? data?.id : block.photoId,
            }
          : {}),
        src: block.src,
      },
      type: "IMAGE",
    };
  }
  if (block.type === "subject") {
    return {
      data: {
        ...data,
        cover: block.cover,
        display: "atomic",
        id: block.subjectId,
        rating:
          block.ratingValue === null
            ? null
            : {
                ...record(data?.rating),
                reason: block.ratingReason,
                value: block.ratingValue,
              },
        summary: block.summary,
        title: block.title,
        type: block.subjectType,
        url: block.url,
        ...(block.digestType ? { digestType: block.digestType } : {}),
      },
      type: "SUBJECT",
    };
  }
  const src =
    data?.video_url ?? data?.src ?? block.mp4VideoUrl ?? block.html5VideoUrl;
  return {
    data: {
      ...data,
      caption: block.caption,
      cover: block.cover,
      cover_url: data?.cover_url ?? (block.poster || block.cover),
      flash_html: block.flashHtml,
      html5_video_url: block.html5VideoUrl,
      mp4_video_url: block.mp4VideoUrl,
      site_name_cn: block.siteNameCn,
      src,
      support_https: block.supportHttps,
      title: block.title,
      url: block.url,
      video_url: src,
    },
    type: "VIDEO",
  };
};

const serializeDiscussionBlocks = (
  blocks: readonly DiscussionComposeBlock[]
): object => {
  const entityMap: Record<number, DraftEntity> = {};
  const usedKeys = new Set<string>();
  let nextEntityKey = 1;
  let nextBlockKey = 0;
  const addEntity = (entity: DraftEntity) => {
    const key = nextEntityKey;
    nextEntityKey += 1;
    entityMap[key] = entity;
    return key;
  };
  const rawBlocks = blocks.map((block) => {
    let key = block.id;
    while (
      !/^[0-9a-v]{1,5}$/u.test(key) ||
      !Number.isNaN(Number(key)) ||
      usedKeys.has(key)
    ) {
      key = `b${nextBlockKey.toString(32)}`;
      nextBlockKey += 1;
    }
    usedKeys.add(key);
    if ("html" in block) {
      return {
        ...encodeInline(block.html, addEntity),
        data: { align: block.alignment ?? "" },
        depth: 0,
        key,
        type: block.format ? formats[block.format] : textTypes[block.type],
      };
    }
    const entityKey = addEntity({
      ...atomicEntity(block, nextEntityKey),
      mutability: "IMMUTABLE",
    });
    return {
      data: {},
      depth: 0,
      entityRanges: [{ key: entityKey, length: 1, offset: 0 }],
      inlineStyleRanges: [],
      key,
      text: " ",
      type: "atomic",
    };
  });
  return { blocks: rawBlocks, entityMap };
};

const record = (value: unknown): EntityData | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as EntityData)
    : null;
const string = (value: unknown): string =>
  typeof value === "string" ? value : "";
const idString = (value: unknown): string =>
  typeof value === "number" && Number.isSafeInteger(value)
    ? String(value)
    : string(value);
const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const knownRange = (
  value: unknown,
  text: string
): (EntityData & Range) | null => {
  const range = record(value);
  const { length, offset } = range ?? {};
  if (
    !range ||
    typeof offset !== "number" ||
    typeof length !== "number" ||
    !Number.isSafeInteger(offset) ||
    !Number.isSafeInteger(length) ||
    offset < 0 ||
    length < 1 ||
    offset + length > text.length
  ) {
    return null;
  }
  return { ...range, length, offset };
};

const isInlineSubject = (data: EntityData): boolean =>
  Boolean(
    idString(data.id) &&
    string(data.title) &&
    (string(data.type) || string(data.subject_type)) &&
    isLink(string(data.url))
  );

const readInlineEntity = (
  entity: DraftEntity | undefined,
  label: string,
  isFullBlock: boolean
): string | null => {
  if (
    entity?.type === "SUBJECT" &&
    entity.data.display === "inline" &&
    isInlineSubject(entity.data)
  ) {
    const annotation = escapeHtml(JSON.stringify(entity.data));
    return `<a href="${escapeHtml(string(entity.data.url))}" data-subject="${annotation}">`;
  }
  return readLink(entity, label, isFullBlock);
};

const readLink = (
  entity: DraftEntity | undefined,
  label: string,
  isFullBlock: boolean
): string | null => {
  if (entity?.type !== "LINK") {
    return null;
  }
  const { display, title, url } = entity.data;
  if (
    typeof url !== "string" ||
    !isLink(url) ||
    (display !== "inline" && (display !== undefined || isFullBlock)) ||
    (title !== undefined && typeof title !== "string") ||
    Object.keys(entity.data).some(
      (key) => !["display", "title", "url"].includes(key)
    )
  ) {
    return null;
  }
  const annotation =
    title && title !== label ? ` data-link-title="${escapeHtml(title)}"` : "";
  return `<a href="${escapeHtml(url)}"${annotation}>`;
};

const readInline = (
  text: string,
  rawStyles: unknown[],
  rawEntities: unknown[],
  entities: Map<number, DraftEntity>
): string | null => {
  const styles: StyleRange[] = [];
  const boundaries = new Set([0, text.length]);
  for (const value of rawStyles) {
    const range = knownRange(value, text);
    const style =
      range?.style === "LINE_THROUGH" ? "STRIKETHROUGH" : range?.style;
    if (
      !range ||
      (style !== "BOLD" && style !== "STRIKETHROUGH" && style !== "MARK")
    ) {
      return null;
    }
    styles.push({ length: range.length, offset: range.offset, style });
    boundaries.add(range.offset).add(range.offset + range.length);
  }

  const links = new Map<number, { end: number; open: string }>();
  let previousEnd = 0;
  for (const value of rawEntities) {
    const range = knownRange(value, text);
    if (!range || typeof range.key !== "number" || range.offset < previousEnd) {
      return null;
    }
    const label = text.slice(range.offset, range.offset + range.length);
    const open = readInlineEntity(
      entities.get(range.key),
      label,
      range.length === text.length
    );
    if (!open) {
      return null;
    }
    previousEnd = range.offset + range.length;
    boundaries.add(range.offset).add(previousEnd);
    links.set(range.offset, { end: previousEnd, open });
  }

  const offsets = [...boundaries].toSorted((a, b) => a - b);
  let html = "";
  let linkEnd = -1;
  for (const [index, offset] of offsets.entries()) {
    if (linkEnd === offset) {
      html += "</a>";
    }
    const link = links.get(offset);
    if (link) {
      html += link.open;
      linkEnd = link.end;
    }
    const end = offsets[index + 1];
    if (end === undefined) {
      break;
    }
    let segment = escapeHtml(text.slice(offset, end)).replaceAll("\n", "<br>");
    const activeStyles = new Set(
      styles
        .filter(
          (range) =>
            range.offset <= offset && range.offset + range.length >= end
        )
        .map((range) => range.style)
    );
    for (const style of Object.keys(tagsByStyle) as Style[]) {
      if (activeStyles.has(style)) {
        const tag = tagsByStyle[style];
        segment = `<${tag}>${segment}</${tag}>`;
      }
    }
    html += segment;
  }
  return html;
};

const readImage = (
  id: string,
  data: EntityData
): DiscussionMediaBlock | null => {
  const photoId = idString(data.id);
  if (
    !isLink(string(data.src)) ||
    data.position !== undefined ||
    (data.id !== undefined && data.id !== null && !photoId) ||
    (data.caption !== undefined &&
      data.caption !== null &&
      typeof data.caption !== "string") ||
    (data.status !== undefined && data.status !== "fullfilled")
  ) {
    return null;
  }
  return {
    caption: string(data.caption),
    id,
    layout: "standard",
    nativeData: data,
    ...(photoId ? { photoId } : {}),
    progress: 100,
    src: string(data.src),
    status: "done",
    type: "image",
  };
};

const readSubject = (
  id: string,
  data: EntityData
): DiscussionMediaBlock | null => {
  if (data.display !== undefined && data.display !== "atomic") {
    return null;
  }
  const subjectId = idString(data.id);
  const rating = record(data.rating);
  if (
    !subjectId ||
    !string(data.title) ||
    !isLink(string(data.url)) ||
    (data.rating !== null &&
      data.rating !== undefined &&
      typeof rating?.value !== "number")
  ) {
    return null;
  }
  return {
    cover: string(data.cover),
    ...(typeof data.digestType === "string"
      ? { digestType: data.digestType }
      : {}),
    id,
    nativeData: data,
    ratingReason: string(rating?.reason),
    ratingValue: typeof rating?.value === "number" ? rating.value : null,
    subjectId,
    subjectType: string(data.type) || string(data.subject_type),
    summary: string(data.summary),
    title: string(data.title),
    type: "subject",
    url: string(data.url),
  };
};

const readVideo = (
  id: string,
  data: EntityData
): DiscussionMediaBlock | null => {
  if (!isLink(string(data.url))) {
    return null;
  }
  const html5VideoUrl = string(data.html5_video_url) || null;
  const mp4VideoUrl = string(data.mp4_video_url) || null;
  return {
    caption: string(data.caption),
    cover: string(data.cover) || string(data.cover_url),
    flashHtml: string(data.flash_html) || null,
    html5VideoUrl,
    id,
    mp4VideoUrl,
    nativeData: data,
    poster: string(data.cover_url) || string(data.poster),
    siteNameCn: string(data.site_name_cn),
    supportHttps:
      typeof data.support_https === "boolean"
        ? data.support_https
        : Boolean(html5VideoUrl || mp4VideoUrl),
    title:
      string(data.title) || string(data.site_name_cn) || string(data.site_name),
    type: "video",
    url: string(data.url),
  };
};

const readAtomic = (
  id: string,
  entity: DraftEntity,
  key: number
): DiscussionComposeBlock | null => {
  const { data, type } = entity;
  switch (type) {
    case "IMAGE": {
      return readImage(id, data);
    }
    case "SUBJECT": {
      return readSubject(id, data);
    }
    case "VIDEO": {
      return readVideo(id, data);
    }
    case "SEPARATOR": {
      return Object.keys(data).every((name) => name === "entityKey") &&
        (data.entityKey === undefined ||
          idString(data.entityKey) === String(key))
        ? { id, type: "separator" }
        : null;
    }
    default: {
      return null;
    }
  }
};

const textEntries = Object.entries(textTypes) as [
  ReviewTextBlockType,
  string,
][];
const formatEntries = Object.entries(formats) as [
  NonNullable<DiscussionTextBlock["format"]>,
  string,
][];

const readRawBlock = (value: unknown) => {
  const block = record(value);
  const data = block?.data === undefined ? {} : record(block.data);
  if (
    !block ||
    typeof block.key !== "string" ||
    !block.key ||
    typeof block.text !== "string" ||
    block.depth !== 0 ||
    !data ||
    !Array.isArray(block.inlineStyleRanges) ||
    !Array.isArray(block.entityRanges)
  ) {
    return null;
  }
  const { key: id, text, type, entityRanges, inlineStyleRanges } = block;
  return { data, entityRanges, id, inlineStyleRanges, text, type };
};

const readAtomicBlock = (
  block: NonNullable<ReturnType<typeof readRawBlock>>,
  entities: Map<number, DraftEntity>,
  usedEntities: Set<number>
): DiscussionComposeBlock | null => {
  const { data, entityRanges, id, inlineStyleRanges, text } = block;
  const range = knownRange(entityRanges[0], text);
  if (
    text !== " " ||
    Object.keys(data).length > 0 ||
    inlineStyleRanges.length > 0 ||
    entityRanges.length !== 1 ||
    typeof range?.key !== "number"
  ) {
    return null;
  }
  const entity = entities.get(range.key);
  usedEntities.add(range.key);
  return entity?.mutability === "IMMUTABLE"
    ? readAtomic(id, entity, range.key)
    : null;
};

const readBlock = (
  value: unknown,
  entities: Map<number, DraftEntity>,
  usedEntities: Set<number>
): DiscussionComposeBlock | null => {
  const block = readRawBlock(value);
  if (!block) {
    return null;
  }
  const { data, entityRanges, id, inlineStyleRanges, text, type } = block;
  if (type === "atomic") {
    return readAtomicBlock(block, entities, usedEntities);
  }

  const format = formatEntries.find(([, native]) => native === type)?.[0];
  const textType = format
    ? "p"
    : textEntries.find(([, native]) => native === type)?.[0];
  if (
    !textType ||
    Object.keys(data).some((key) => key !== "align") ||
    (data.align !== undefined &&
      data.align !== "" &&
      data.align !== "left" &&
      data.align !== "center")
  ) {
    return null;
  }
  const html = readInline(text, inlineStyleRanges, entityRanges, entities);
  if (html === null) {
    return null;
  }
  for (const range of entityRanges) {
    const key = record(range)?.key;
    if (typeof key === "number") {
      usedEntities.add(key);
    }
  }
  return {
    ...(data.align === "center" ? { alignment: "center" } : {}),
    ...(format ? { format } : {}),
    html,
    id,
    type: textType,
  };
};

const parseRawContent = (content: unknown): EntityData | null => {
  if (typeof content !== "string") {
    return record(content);
  }
  try {
    return record(JSON.parse(content));
  } catch {
    return null;
  }
};

const readDiscussionBlocks = (
  content: unknown
): DiscussionComposeBlock[] | null => {
  const raw = parseRawContent(content);
  const entityMap = record(raw?.entityMap);
  if (
    !Array.isArray(raw?.blocks) ||
    !entityMap ||
    Object.keys(raw).some((key) => key !== "blocks" && key !== "entityMap")
  ) {
    return null;
  }
  const entities = new Map<number, DraftEntity>();
  for (const [key, value] of Object.entries(entityMap)) {
    const entity = record(value);
    const data = record(entity?.data);
    const numericKey = Number(key);
    if (
      !entity ||
      !data ||
      !Number.isSafeInteger(numericKey) ||
      numericKey < 0 ||
      String(numericKey) !== key ||
      typeof entity.type !== "string" ||
      (entity.mutability !== "IMMUTABLE" && entity.mutability !== "MUTABLE")
    ) {
      return null;
    }
    entities.set(numericKey, {
      data,
      mutability: entity.mutability,
      type: entity.type,
    });
  }
  const usedKeys = new Set<string>();
  const usedEntities = new Set<number>();
  const blocks: DiscussionComposeBlock[] = [];
  for (const value of raw.blocks) {
    const block = readBlock(value, entities, usedEntities);
    if (!block || usedKeys.has(block.id)) {
      return null;
    }
    usedKeys.add(block.id);
    blocks.push(block);
  }
  // The native horizontal gallery stores photos outside the block list.
  return usedEntities.size === entities.size ? blocks : null;
};

export { readDiscussionBlocks, serializeDiscussionBlocks };
export type { DiscussionComposeBlock };
