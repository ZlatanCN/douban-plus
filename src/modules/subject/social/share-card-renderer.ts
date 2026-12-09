import { encodeQrMatrix } from "@/shared/utils/qr-matrix";

import type { ShareCardPalette, ShareCardWork } from "./share-card-data";

type ShareCardStyle = "gallery" | "noir" | "ticket";

type PosterDimensionSource = CanvasImageSource & {
  height: number;
  naturalHeight?: number;
  naturalWidth?: number;
  width: number;
};

type ShareCardRenderOptions = {
  customQuote: string | null;
  palette: ShareCardPalette;
  posterSource: PosterDimensionSource | null;
  showExternal: boolean;
  showPersonal: boolean;
  showQr: boolean;
  style: ShareCardStyle;
  work: ShareCardWork;
};

const FONT_SERIF_CN =
  '"Noto Serif SC", "Songti SC", "STSong", "Source Han Serif SC", Georgia, serif';
const FONT_NUMERAL = '"DM Serif Display", Georgia, "Times New Roman", serif';
const FONT_ITALIC_EN =
  '"Cormorant Garamond", "Baskerville", Georgia, "Times New Roman", serif';
const FONT_SANS =
  '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Helvetica Neue", sans-serif';
const FONT_MONO = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace';

const CARD_WIDTH = 1080;
const CARD_HEIGHT_POSTER = 1620;
const CARD_HEIGHT_TICKET = 1560;

const CJK_TRAILING_PUNCT = new Set(["。", "，", "、", "！", "？", "；", "："]);
const CJK_CLOSING_QUOTE = new Set(["”", "’", "」", "』", "》", "）"]);

const shareCardDimensions = (
  style: ShareCardStyle
): { height: number; width: number } => ({
  height: style === "ticket" ? CARD_HEIGHT_TICKET : CARD_HEIGHT_POSTER,
  width: CARD_WIDTH,
});

const roundRectPath = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void => {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
};

const drawCoverImage = (
  ctx: CanvasRenderingContext2D,
  img: PosterDimensionSource,
  x: number,
  y: number,
  w: number,
  h: number,
  focusY = 0.3
): void => {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) {
    return;
  }
  const targetRatio = w / h;
  const sourceRatio = iw / ih;
  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (sourceRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / targetRatio;
    sy = (ih - sh) * focusY;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
};

/** Compute optical advance width with CJK Mojikumi punctuation compression. */
const opticalStep = (
  ctx: CanvasRenderingContext2D,
  ch: string,
  nextCh: string | undefined,
  tracking: number
): number => {
  const w = ctx.measureText(ch).width;
  if (!nextCh) {
    return w;
  }
  if (CJK_TRAILING_PUNCT.has(ch)) {
    const compress = CJK_CLOSING_QUOTE.has(nextCh) ? 0.52 : 0.28;
    return w * (1 - compress) + tracking * 0.4;
  }
  return w + tracking;
};

const measureTrackedText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  tracking = 0
): number => {
  const chars = [...text];
  if (!chars.length) {
    return 0;
  }
  let width = 0;
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (ch) {
      width += opticalStep(ctx, ch, chars[i + 1], tracking);
    }
  }
  return width;
};

const resolveAlignedStart = (
  x: number,
  totalW: number,
  align: "center" | "left" | "right"
): number => {
  if (align === "center") {
    return x - totalW / 2;
  }
  if (align === "right") {
    return x - totalW;
  }
  return x;
};

const drawTrackedText = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking = 0,
  align: "center" | "left" | "right" = "left"
): number => {
  const chars = [...text];
  if (!chars.length) {
    return 0;
  }
  const totalW = measureTrackedText(ctx, text, tracking);
  let cursor = resolveAlignedStart(x, totalW, align);

  ctx.save();
  ctx.textAlign = "left";
  for (let i = 0; i < chars.length; i += 1) {
    const ch = chars[i];
    if (ch) {
      ctx.fillText(ch, cursor, y);
      cursor += opticalStep(ctx, ch, chars[i + 1], tracking);
    }
  }
  ctx.restore();
  return totalW;
};

const drawSegmentedLine = (
  ctx: CanvasRenderingContext2D,
  parts: readonly string[],
  x: number,
  y: number,
  options: {
    align?: "center" | "left" | "right";
    gap?: number;
    sepColor: string;
    textColor: string;
    tracking?: number;
  }
): number => {
  const {
    align = "left",
    gap = 14,
    sepColor,
    textColor,
    tracking = 1.4,
  } = options;
  const clean = parts.filter(Boolean);
  if (!clean.length) {
    return 0;
  }
  const sepW = ctx.measureText("/").width;
  const widths = clean.map((part) => measureTrackedText(ctx, part, tracking));
  const totalW =
    widths.reduce((sum, w) => sum + w, 0) +
    Math.max(0, clean.length - 1) * (gap * 2 + sepW);

  let cursor = resolveAlignedStart(x, totalW, align);
  ctx.save();
  ctx.textAlign = "left";
  for (const [idx, part] of clean.entries()) {
    ctx.fillStyle = textColor;
    drawTrackedText(ctx, part, cursor, y, tracking, "left");
    cursor += widths[idx] ?? 0;
    if (idx < clean.length - 1) {
      cursor += gap;
      ctx.fillStyle = sepColor;
      ctx.fillText("/", cursor, y);
      cursor += sepW + gap;
    }
  }
  ctx.restore();
  return totalW;
};

const packLines = (
  ctx: CanvasRenderingContext2D,
  raw: string,
  maxWidth: number,
  maxLines: number,
  tracking: number
): string[] => {
  const chars = [...raw];
  const lines: string[] = [];
  let line = "";
  for (const ch of chars) {
    const candidate = `${line}${ch}`;
    if (measureTrackedText(ctx, candidate, tracking) > maxWidth && line) {
      lines.push(line.trimEnd());
      if (lines.length === maxLines) {
        let last = lines[maxLines - 1] ?? "";
        while (
          last.length > 1 &&
          measureTrackedText(ctx, `${last}…`, tracking) > maxWidth
        ) {
          last = last.slice(0, -1);
        }
        lines[maxLines - 1] = `${last}…`;
        return lines;
      }
      line = ch === " " ? "" : ch;
    } else {
      line = candidate;
    }
  }
  if (line.trim()) {
    lines.push(line.trim());
  }
  return lines;
};

/** Wrap lines cleanly while rebalancing short 1-5 char orphan tails on 2-line quotes. */
const wrapBalancedLines = (
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
  tracking = 0
): string[] => {
  const raw = text.replaceAll(/\s+/gu, " ").trim();
  if (!raw) {
    return [];
  }
  const initial = packLines(ctx, raw, maxWidth, maxLines, tracking);
  const [, tail] = initial;
  if (initial.length === 2 && tail && [...tail].length <= 5) {
    const balanced = packLines(ctx, raw, maxWidth * 0.78, maxLines, tracking);
    const [, balancedTail] = balanced;
    if (
      balanced.length === 2 &&
      balancedTail &&
      [...balancedTail].length > [...tail].length
    ) {
      return balanced;
    }
  }
  return initial;
};

const drawEditorialScore = (
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: "center" | "left" | "right" = "left"
): number => {
  const hasPct = value.endsWith("%");
  const numPart = hasPct ? value.slice(0, -1) : value;
  const pctSize = Math.round(size * 0.56);

  ctx.save();
  ctx.fillStyle = color;
  ctx.textBaseline = "alphabetic";
  ctx.font = `400 ${size}px ${FONT_NUMERAL}`;
  const numW = measureTrackedText(ctx, numPart, 0.4);
  let pctW = 0;
  if (hasPct) {
    ctx.font = `400 ${pctSize}px ${FONT_NUMERAL}`;
    pctW = ctx.measureText("%").width + 2;
  }
  const totalW = numW + pctW;
  const startX = resolveAlignedStart(x, totalW, align);

  ctx.font = `400 ${size}px ${FONT_NUMERAL}`;
  drawTrackedText(ctx, numPart, startX, y, 0.4, "left");
  if (hasPct) {
    ctx.font = `400 ${pctSize}px ${FONT_NUMERAL}`;
    ctx.fillText("%", startX + numW + 2, y - Math.round(size * 0.14));
  }
  ctx.restore();
  return totalW;
};

const OPENING_HANGING_QUOTES: Record<
  string,
  { closing: string; isLatin: boolean; xOffsetRatio: number }
> = {
  "《": { closing: "》", isLatin: false, xOffsetRatio: 0.96 },
  "「": { closing: "」", isLatin: false, xOffsetRatio: 0.96 },
  "『": { closing: "』", isLatin: false, xOffsetRatio: 0.96 },
  "“": { closing: "”", isLatin: true, xOffsetRatio: 0.62 },
};

const resolveHangingQuoteMarks = (
  text: string
): {
  body: string;
  closingMark: string;
  isLatin: boolean;
  openingMark: string;
  xOffsetRatio: number;
} => {
  const trimmed = text.trim();
  const first = trimmed[0] ?? "";
  const spec = first ? OPENING_HANGING_QUOTES[first] : undefined;
  if (spec) {
    const body = trimmed.slice(first.length).trimStart();
    const hasTrailingClosing = body.endsWith(spec.closing);
    return {
      body,
      closingMark: hasTrailingClosing ? "" : spec.closing,
      isLatin: spec.isLatin,
      openingMark: first,
      xOffsetRatio: spec.xOffsetRatio,
    };
  }
  const hasTrailingDouble = trimmed.endsWith("”");
  return {
    body: trimmed,
    closingMark: hasTrailingDouble ? "" : "”",
    isLatin: true,
    openingMark: "“",
    xOffsetRatio: 0.62,
  };
};

const drawEditorialQuote = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  maxLines: number,
  options: {
    fontSize?: number;
    lineHeight?: number;
    quoteColor: string;
    textColor: string;
    tracking?: number;
  }
): number => {
  const {
    fontSize = 28,
    lineHeight = 48,
    quoteColor,
    textColor,
    tracking = 1.6,
  } = options;
  const quoteMarks = resolveHangingQuoteMarks(text);
  ctx.save();
  ctx.font = `400 ${fontSize}px ${FONT_SERIF_CN}`;
  const lines = wrapBalancedLines(
    ctx,
    quoteMarks.body,
    maxWidth,
    maxLines,
    tracking
  );
  if (!lines.length) {
    ctx.restore();
    return 0;
  }

  ctx.textBaseline = "top";
  ctx.font = quoteMarks.isLatin
    ? `400 ${Math.round(fontSize * 1.42)}px ${FONT_ITALIC_EN}`
    : `400 ${Math.round(fontSize * 1.08)}px ${FONT_SERIF_CN}`;
  ctx.fillStyle = quoteColor;
  ctx.fillText(
    quoteMarks.openingMark,
    x - Math.round(fontSize * quoteMarks.xOffsetRatio),
    y - Math.round(fontSize * (quoteMarks.isLatin ? 0.22 : 0.04))
  );

  ctx.font = `400 ${fontSize}px ${FONT_SERIF_CN}`;
  ctx.fillStyle = textColor;
  for (const [idx, line] of lines.entries()) {
    const suffix = idx === lines.length - 1 ? quoteMarks.closingMark : "";
    drawTrackedText(
      ctx,
      `${line}${suffix}`,
      x,
      y + idx * lineHeight,
      tracking,
      "left"
    );
  }
  ctx.restore();
  return lines.length * lineHeight;
};

const drawStarGlyph = (
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  color: string
): void => {
  const innerR = outerR * 0.42;
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) {
      ctx.moveTo(px, py);
    } else {
      ctx.lineTo(px, py);
    }
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
};

const drawRefinedStars = (
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rating5: number,
  size: number,
  activeColor: string,
  emptyColor: string
): number => {
  const gap = size * 0.34;
  for (let i = 0; i < 5; i += 1) {
    const fill = Math.max(0, Math.min(1, rating5 - i));
    const cx = x + i * (size + gap) + size / 2;
    drawStarGlyph(ctx, cx, y, size / 2, emptyColor);
    if (fill > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(cx - size / 2, y - size / 2, size * fill, size);
      ctx.clip();
      drawStarGlyph(ctx, cx, y, size / 2, activeColor);
      ctx.restore();
    }
  }
  return 5 * size + 4 * gap;
};

const drawQrStamp = (
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  options: {
    bg: string | null;
    border?: string | null;
    fg: string;
    quiet?: number;
    radius?: number;
  }
): void => {
  const { bg, border = null, fg, quiet = 8, radius = 10 } = options;
  let matrix: boolean[][];
  try {
    matrix = encodeQrMatrix(value);
  } catch {
    return;
  }
  ctx.save();
  if (bg) {
    roundRectPath(ctx, x, y, size, size, radius);
    ctx.fillStyle = bg;
    ctx.fill();
  }
  if (border) {
    roundRectPath(ctx, x + 0.5, y + 0.5, size - 1, size - 1, radius);
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const n = matrix.length;
  const cell = (size - quiet * 2) / n;
  ctx.fillStyle = fg;
  for (let r = 0; r < n; r += 1) {
    const row = matrix[r];
    if (!row) {
      continue;
    }
    for (let c = 0; c < n; c += 1) {
      if (row[c]) {
        const rx = x + quiet + c * cell;
        const ry = y + quiet + r * cell;
        ctx.fillRect(
          Math.floor(rx),
          Math.floor(ry),
          Math.ceil(cell),
          Math.ceil(cell)
        );
      }
    }
  }
  ctx.restore();
};

const drawFilmGrain = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opacity = 0.024
): void => {
  ctx.save();
  ctx.globalAlpha = opacity;
  for (let y = 0; y < h; y += 8) {
    for (let x = 0; x < w; x += 8) {
      const hash = (x * 73 + y * 139 + ((x * y) % 97)) % 256;
      if (hash > 198) {
        ctx.fillStyle = hash > 228 ? "#ffffff" : "#000000";
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }
  ctx.restore();
};

const drawTypographicCover = (
  ctx: CanvasRenderingContext2D,
  work: ShareCardWork,
  palette: ShareCardPalette,
  bounds: { h: number; w: number; x: number; y: number },
  lightMode = false
): void => {
  const { h, w, x, y } = bounds;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  const grad = ctx.createLinearGradient(x, y, x + w * 0.6, y + h);
  if (lightMode) {
    grad.addColorStop(0, "#eff1f4");
    grad.addColorStop(0.55, "#e3e7ee");
    grad.addColorStop(1, "#d8dee7");
  } else {
    grad.addColorStop(0, palette.mid);
    grad.addColorStop(0.6, palette.deep);
    grad.addColorStop(1, "#08080a");
  }
  ctx.fillStyle = grad;
  ctx.fillRect(x, y, w, h);

  const orb = ctx.createRadialGradient(
    x + w * 0.52,
    y + h * 0.42,
    18,
    x + w * 0.52,
    y + h * 0.42,
    w * 0.54
  );
  orb.addColorStop(
    0,
    lightMode ? `${palette.paperAccent}1c` : `${palette.glow}38`
  );
  orb.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = orb;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = lightMode
    ? "rgba(18, 20, 24, 0.08)"
    : "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x + w * 0.5, y + h * 0.44, w * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w * 0.5, y + h * 0.44, w * 0.19, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = lightMode
    ? "rgba(18, 20, 24, 0.09)"
    : "rgba(255, 255, 255, 0.08)";
  ctx.font = `700 ${Math.round(w * 0.34)}px ${FONT_SERIF_CN}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(work.title.slice(0, 1) || "影", x + w * 0.5, y + h * 0.45);

  const subMark = [work.year, work.originalTitle.toUpperCase()]
    .filter(Boolean)
    .join("   ·   ");
  if (subMark) {
    ctx.fillStyle = lightMode
      ? "rgba(18, 20, 24, 0.42)"
      : "rgba(255, 255, 255, 0.46)";
    ctx.font = `400 22px ${FONT_ITALIC_EN}`;
    ctx.textBaseline = "alphabetic";
    drawTrackedText(
      ctx,
      subMark,
      x + w * 0.5,
      y + h * 0.44 + w * 0.25,
      4.2,
      "center"
    );
  }

  ctx.restore();
};

const runtimeCompact = (runtime: string): string =>
  runtime.replace("分钟", " MIN").replace("单集", "").replace("集", " EP");

const titleMetrics = (
  title: string,
  baseSize = 86
): { size: number; tracking: number } => {
  const len = [...title].length;
  if (len <= 2) {
    return { size: baseSize + 6, tracking: 14 };
  }
  if (len <= 4) {
    return { size: baseSize, tracking: 6 };
  }
  if (len <= 6) {
    return { size: Math.round(baseSize * 0.86), tracking: 3.5 };
  }
  return { size: Math.round(baseSize * 0.72), tracking: 1.5 };
};

const resolveQuoteContext = (
  options: ShareCardRenderOptions
): { quoteText: string; usePersonal: boolean } => {
  const usePersonal = options.showPersonal && options.work.interest !== null;
  if (options.customQuote !== null) {
    return { quoteText: options.customQuote.trim(), usePersonal };
  }
  if (usePersonal && options.work.interest?.comment) {
    return { quoteText: options.work.interest.comment, usePersonal };
  }
  return { quoteText: options.work.tagline, usePersonal };
};

const drawArtworkSurface = (
  ctx: CanvasRenderingContext2D,
  options: Pick<ShareCardRenderOptions, "palette" | "posterSource" | "work">,
  rect: { h: number; w: number; x: number; y: number },
  surface: { lightBg: boolean; vignetteAlpha: number }
): void => {
  if (options.posterSource) {
    drawCoverImage(
      ctx,
      options.posterSource,
      rect.x,
      rect.y,
      rect.w,
      rect.h,
      surface.vignetteAlpha
    );
    return;
  }
  drawTypographicCover(
    ctx,
    options.work,
    options.palette,
    rect,
    surface.lightBg
  );
};

const drawInterestLine = (
  ctx: CanvasRenderingContext2D,
  work: ShareCardWork,
  x: number,
  y: number,
  theme: {
    dashColor?: string;
    dateColor: string;
    emptyStarColor: string;
    labelColor: string;
    labelTracking?: number;
    labelWeight?: number;
    starColor: string;
  }
): void => {
  if (!work.interest) {
    return;
  }
  ctx.save();
  const hasDash = Boolean(theme.dashColor);
  if (theme.dashColor) {
    ctx.fillStyle = theme.dashColor;
    ctx.fillRect(x, y - 0.5, 20, 1.4);
  }
  const textX = hasDash ? x + 32 : x;
  ctx.textBaseline = "middle";
  ctx.font = `${theme.labelWeight ?? 400} 19px ${FONT_SANS}`;
  ctx.fillStyle = theme.labelColor;
  const labelW = drawTrackedText(
    ctx,
    work.interest.statusLabel,
    textX,
    y,
    theme.labelTracking ?? 2.2,
    "left"
  );
  const starStartX = textX + labelW + 16;
  const starW =
    work.interest.stars > 0
      ? drawRefinedStars(
          ctx,
          starStartX,
          y - 1,
          work.interest.stars,
          14,
          theme.starColor,
          theme.emptyStarColor
        )
      : 0;
  if (work.interest.date) {
    ctx.fillStyle = theme.dateColor;
    ctx.font = `400 18px ${FONT_MONO}`;
    const offset = starW > 0 ? starStartX + starW + 18 : starStartX;
    drawTrackedText(
      ctx,
      work.interest.date.replaceAll("-", "."),
      offset,
      y,
      1.2,
      "left"
    );
  }
  ctx.restore();
};

const drawWorkScoreHeader = (
  ctx: CanvasRenderingContext2D,
  work: ShareCardWork,
  rightX: number,
  titleY: number,
  subY: number,
  showExternal: boolean,
  theme: {
    countPrefix: string;
    emptyColor: string;
    emptySize: number;
    extGap: number;
    extSepColor: string;
    extTextColor: string;
    scoreColor: string;
    scoreSize: number;
    voteCountColor: string;
  }
): void => {
  if (work.douban) {
    drawEditorialScore(
      ctx,
      work.douban.score,
      rightX,
      titleY,
      theme.scoreSize,
      theme.scoreColor,
      "right"
    );
  } else {
    ctx.font = `400 ${theme.emptySize}px ${FONT_SERIF_CN}`;
    ctx.fillStyle = theme.emptyColor;
    drawTrackedText(ctx, "暂无评分", rightX, titleY - 6, 1.8, "right");
  }

  const extList = showExternal ? work.external : [];
  ctx.font = `400 18px ${FONT_SANS}`;
  if (extList.length > 0) {
    drawSegmentedLine(
      ctx,
      ["豆瓣", ...extList.map((e) => `${e.label} ${e.score}`)],
      rightX,
      subY,
      {
        align: "right",
        gap: theme.extGap,
        sepColor: theme.extSepColor,
        textColor: theme.extTextColor,
        tracking: 1.2,
      }
    );
  } else if (work.douban) {
    ctx.fillStyle = theme.voteCountColor;
    drawTrackedText(
      ctx,
      `${theme.countPrefix} · ${work.douban.count} 人`,
      rightX,
      subY,
      1.2,
      "right"
    );
  }
};

const renderEditorialCinema = (
  ctx: CanvasRenderingContext2D,
  options: ShareCardRenderOptions
): void => {
  const W = CARD_WIDTH;
  const H = CARD_HEIGHT_POSTER;
  const { palette, showExternal, showQr, work } = options;
  const padX = 88;
  const contentW = W - padX * 2;

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, palette.deep);
  bg.addColorStop(1, "#080707");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const posterH = 1160;
  drawArtworkSurface(
    ctx,
    options,
    { h: posterH, w: W, x: 0, y: 0 },
    { lightBg: false, vignetteAlpha: 0.26 }
  );

  const scrim = ctx.createLinearGradient(0, 560, 0, 1180);
  scrim.addColorStop(0, "rgba(0,0,0,0)");
  scrim.addColorStop(0.28, `${palette.deep}24`);
  scrim.addColorStop(0.56, `${palette.deep}9c`);
  scrim.addColorStop(0.8, `${palette.deep}eb`);
  scrim.addColorStop(1, palette.deep);
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 560, W, 640);

  const topScrim = ctx.createLinearGradient(0, 0, 0, 180);
  topScrim.addColorStop(0, "rgba(6, 5, 5, 0.54)");
  topScrim.addColorStop(1, "rgba(6, 5, 5, 0)");
  ctx.fillStyle = topScrim;
  ctx.fillRect(0, 0, W, 180);

  ctx.textBaseline = "alphabetic";
  if (work.director) {
    ctx.font = `400 20px ${FONT_SANS}`;
    ctx.fillStyle = "rgba(255, 255, 255, 0.64)";
    drawTrackedText(ctx, `${work.director} 作品`, padX, 78, 2.6, "left");
  }
  if (work.rankLabel) {
    ctx.font = `400 20px ${FONT_SANS}`;
    ctx.fillStyle = "rgba(238, 212, 152, 0.88)";
    drawTrackedText(ctx, work.rankLabel, W - padX, 78, 1.8, "right");
  }

  const { size: titleSize, tracking: titleTrack } = titleMetrics(
    work.title,
    86
  );
  const titleY = 980;
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 6;
  ctx.font = `700 ${titleSize}px ${FONT_SERIF_CN}`;
  ctx.fillStyle = "#faf8f5";
  drawTrackedText(ctx, work.title, padX, titleY, titleTrack, "left");
  ctx.restore();

  const origY = titleY + 50;
  if (work.originalTitle) {
    ctx.font = `italic 400 33px ${FONT_ITALIC_EN}`;
    ctx.fillStyle = "rgba(250, 248, 245, 0.68)";
    drawTrackedText(ctx, work.originalTitle, padX, origY, 1.2, "left");
  }

  const metaY = origY + 48;
  ctx.font = `400 21px ${FONT_SANS}`;
  drawSegmentedLine(
    ctx,
    [work.year, work.runtime, work.country, work.genres.join(" · ")],
    padX,
    metaY,
    {
      align: "left",
      gap: 16,
      sepColor: "rgba(250, 248, 245, 0.22)",
      textColor: "rgba(250, 248, 245, 0.58)",
      tracking: 1.4,
    }
  );

  const scoreY = metaY + 94;
  if (work.douban) {
    const doubanW = drawEditorialScore(
      ctx,
      work.douban.score,
      padX,
      scoreY,
      64,
      palette.accent,
      "left"
    );
    ctx.font = `400 20px ${FONT_SANS}`;
    ctx.fillStyle = "rgba(250, 248, 245, 0.6)";
    drawTrackedText(
      ctx,
      "豆瓣评分",
      padX + doubanW + 20,
      scoreY - 24,
      2.2,
      "left"
    );
    ctx.font = `400 17px ${FONT_SANS}`;
    ctx.fillStyle = "rgba(250, 248, 245, 0.36)";
    drawTrackedText(
      ctx,
      `${work.douban.count} 人`,
      padX + doubanW + 20,
      scoreY - 1,
      0.8,
      "left"
    );

    const extList = showExternal ? work.external : [];
    if (extList.length > 0) {
      const sepX = padX + doubanW + 178;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sepX, scoreY - 46);
      ctx.lineTo(sepX, scoreY + 2);
      ctx.stroke();

      let exX = sepX + 40;
      for (const item of extList) {
        const valW = drawEditorialScore(
          ctx,
          item.score,
          exX,
          scoreY - 16,
          36,
          "rgba(250, 248, 245, 0.9)",
          "left"
        );
        ctx.font = `400 16px ${FONT_SANS}`;
        ctx.fillStyle = "rgba(250, 248, 245, 0.42)";
        const lblW = drawTrackedText(
          ctx,
          item.label,
          exX,
          scoreY + 10,
          1.4,
          "left"
        );
        exX += Math.max(valW, lblW) + 52;
      }
    }
  } else {
    ctx.font = `400 26px ${FONT_SERIF_CN}`;
    ctx.fillStyle = "rgba(250, 248, 245, 0.56)";
    drawTrackedText(ctx, "暂无评分", padX, scoreY - 10, 2.2, "left");
  }

  const ruleY = scoreY + 42;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, ruleY);
  ctx.lineTo(W - padX, ruleY);
  ctx.stroke();

  const { quoteText, usePersonal } = resolveQuoteContext(options);
  const quoteTop = ruleY + 42;
  let epigraphY = quoteTop + 8;

  if (quoteText) {
    const quoteH = drawEditorialQuote(
      ctx,
      quoteText,
      padX,
      quoteTop,
      contentW - 120,
      2,
      {
        fontSize: 30,
        lineHeight: 50,
        quoteColor: palette.accent,
        textColor: "rgba(250, 248, 245, 0.9)",
        tracking: 1.6,
      }
    );
    epigraphY = quoteTop + quoteH + 18;
  }

  if (usePersonal) {
    drawInterestLine(ctx, work, padX, epigraphY, {
      dashColor: "rgba(250, 248, 245, 0.34)",
      dateColor: "rgba(250, 248, 245, 0.36)",
      emptyStarColor: "rgba(255, 255, 255, 0.18)",
      labelColor: "rgba(250, 248, 245, 0.52)",
      starColor: palette.accent,
    });
  }

  const footBottom = H - 62;
  ctx.textBaseline = "alphabetic";
  const displayUrl = work.url.replace(/^https?:\/\//u, "");
  if (showQr) {
    const qrSize = 104;
    drawQrStamp(
      ctx,
      work.url,
      W - padX - qrSize,
      footBottom - qrSize + 8,
      qrSize,
      { bg: "#f2efe9", fg: "#131211", quiet: 9, radius: 10 }
    );
    ctx.font = `400 18px ${FONT_SANS}`;
    ctx.fillStyle = "rgba(250, 248, 245, 0.44)";
    drawTrackedText(
      ctx,
      `扫码查看${work.kindLabel}详情`,
      padX,
      footBottom - 24,
      2.2,
      "left"
    );
    ctx.font = `400 17px ${FONT_MONO}`;
    ctx.fillStyle = "rgba(250, 248, 245, 0.28)";
    drawTrackedText(ctx, displayUrl, padX, footBottom + 4, 0.6, "left");
  } else {
    ctx.font = `400 17px ${FONT_MONO}`;
    ctx.fillStyle = "rgba(250, 248, 245, 0.34)";
    drawTrackedText(ctx, displayUrl, padX, footBottom, 0.8, "left");
    ctx.font = `italic 400 22px ${FONT_ITALIC_EN}`;
    ctx.fillStyle = "rgba(250, 248, 245, 0.32)";
    drawTrackedText(ctx, "Douban Archive", W - padX, footBottom, 1.5, "right");
  }

  drawFilmGrain(ctx, W, H, 0.026);
};

const renderCriterionMonograph = (
  ctx: CanvasRenderingContext2D,
  options: ShareCardRenderOptions
): void => {
  const W = CARD_WIDTH;
  const H = CARD_HEIGHT_POSTER;
  const { palette, showExternal, showQr, work } = options;
  const margin = 84;
  const innerW = W - margin * 2;

  ctx.fillStyle = "#f7f7f5";
  ctx.fillRect(0, 0, W, H);

  const artY = 82;
  const artH = 936;
  ctx.save();
  ctx.shadowColor = "rgba(12, 14, 18, 0.1)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  roundRectPath(ctx, margin, artY, innerW, artH, 4);
  ctx.fillStyle = "#161618";
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRectPath(ctx, margin, artY, innerW, artH, 4);
  ctx.clip();
  drawArtworkSurface(
    ctx,
    options,
    { h: artH, w: innerW, x: margin, y: artY },
    { lightBg: true, vignetteAlpha: 0.3 }
  );
  ctx.restore();

  roundRectPath(ctx, margin + 0.5, artY + 0.5, innerW - 1, artH - 1, 4);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.1)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const titleY = artY + artH + 86;
  const { size: titleSize, tracking: titleTrack } = titleMetrics(
    work.title,
    64
  );

  ctx.textBaseline = "alphabetic";
  ctx.font = `700 ${titleSize}px ${FONT_SERIF_CN}`;
  ctx.fillStyle = "#141518";
  drawTrackedText(ctx, work.title, margin, titleY, titleTrack * 0.72, "left");

  const subY = titleY + 50;
  if (work.originalTitle) {
    ctx.font = `italic 400 29px ${FONT_ITALIC_EN}`;
    ctx.fillStyle = "#5c6068";
    drawTrackedText(ctx, work.originalTitle, margin, subY, 1, "left");
  }

  drawWorkScoreHeader(ctx, work, W - margin, titleY, subY - 4, showExternal, {
    countPrefix: "豆瓣评分",
    emptyColor: "#6e737c",
    emptySize: 24,
    extGap: 12,
    extSepColor: "rgba(20, 21, 24, 0.22)",
    extTextColor: "#636872",
    scoreColor: "#141518",
    scoreSize: 72,
    voteCountColor: "#6e737c",
  });

  const specY = subY + 46;
  ctx.font = `400 19px ${FONT_SANS}`;
  drawSegmentedLine(
    ctx,
    [work.director, work.year, work.runtime, work.country],
    margin,
    specY,
    {
      align: "left",
      gap: 14,
      sepColor: "rgba(20, 21, 24, 0.2)",
      textColor: "#757a84",
      tracking: 1.4,
    }
  );

  if (work.rankLabel) {
    ctx.font = `500 18px ${FONT_SERIF_CN}`;
    ctx.fillStyle = palette.paperAccent;
    drawTrackedText(ctx, work.rankLabel, W - margin, specY, 1.4, "right");
  }

  const ruleY = specY + 38;
  ctx.strokeStyle = "rgba(20, 21, 24, 0.13)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(margin, ruleY);
  ctx.lineTo(W - margin, ruleY);
  ctx.stroke();

  const qrSize = 108;
  const textMaxW = showQr ? innerW - qrSize - 68 : innerW;
  const { quoteText, usePersonal } = resolveQuoteContext(options);
  const qTop = ruleY + 44;
  let epigraphY = qTop + 8;

  if (quoteText) {
    const qH = drawEditorialQuote(ctx, quoteText, margin, qTop, textMaxW, 3, {
      fontSize: 27,
      lineHeight: 46,
      quoteColor: "rgba(20, 21, 24, 0.34)",
      textColor: "#222429",
      tracking: 1.4,
    });
    epigraphY = qTop + qH + 20;
  }

  if (usePersonal) {
    drawInterestLine(ctx, work, margin, epigraphY, {
      dashColor: "rgba(20, 21, 24, 0.24)",
      dateColor: "#8a8f98",
      emptyStarColor: "rgba(20, 21, 24, 0.16)",
      labelColor: "#565a62",
      starColor: "#1f2228",
    });
  }

  ctx.textBaseline = "alphabetic";
  ctx.font = `400 17px ${FONT_MONO}`;
  ctx.fillStyle = "#8f949d";
  drawTrackedText(
    ctx,
    `NO. ${work.subjectId}   ·   ${work.url.replace(/^https?:\/\//u, "")}`,
    margin,
    H - 58,
    0.8,
    "left"
  );

  if (showQr) {
    drawQrStamp(ctx, work.url, W - margin - qrSize, H - 56 - qrSize, qrSize, {
      bg: null,
      fg: "#18191c",
      quiet: 2,
      radius: 0,
    });
  } else {
    ctx.font = `italic 400 20px ${FONT_ITALIC_EN}`;
    ctx.fillStyle = "#8c919a";
    drawTrackedText(ctx, "Gallery Monograph", W - margin, H - 58, 1.2, "right");
  }

  drawFilmGrain(ctx, W, H, 0.015);
};

const traceTicketOutline = (
  ctx: CanvasRenderingContext2D,
  bounds: {
    notchR: number;
    notchY: number;
    rad: number;
    th: number;
    tw: number;
    tx: number;
    ty: number;
  }
): void => {
  const { notchR, notchY, rad, th, tw, tx, ty } = bounds;
  ctx.beginPath();
  ctx.moveTo(tx + rad, ty);
  ctx.lineTo(tx + tw - rad, ty);
  ctx.arcTo(tx + tw, ty, tx + tw, ty + rad, rad);
  ctx.lineTo(tx + tw, notchY - notchR);
  ctx.arc(tx + tw, notchY, notchR, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(tx + tw, ty + th - rad);
  ctx.arcTo(tx + tw, ty + th, tx + tw - rad, ty + th, rad);
  ctx.lineTo(tx + rad, ty + th);
  ctx.arcTo(tx, ty + th, tx, ty + th - rad, rad);
  ctx.lineTo(tx, notchY + notchR);
  ctx.arc(tx, notchY, notchR, Math.PI / 2, -Math.PI / 2, true);
  ctx.lineTo(tx, ty + rad);
  ctx.arcTo(tx, ty, tx + rad, ty, rad);
  ctx.closePath();
};

const renderPremiereStub = (
  ctx: CanvasRenderingContext2D,
  options: ShareCardRenderOptions
): void => {
  const W = CARD_WIDTH;
  const H = CARD_HEIGHT_TICKET;
  const { palette, showExternal, showQr, work } = options;

  const mat = ctx.createRadialGradient(
    W * 0.5,
    H * 0.28,
    60,
    W * 0.5,
    H * 0.5,
    W * 0.9
  );
  mat.addColorStop(0, palette.mid);
  mat.addColorStop(0.55, "#0d0d10");
  mat.addColorStop(1, "#050507");
  ctx.fillStyle = mat;
  ctx.fillRect(0, 0, W, H);

  const backGlow = ctx.createRadialGradient(
    W * 0.5,
    H * 0.42,
    40,
    W * 0.5,
    H * 0.42,
    540
  );
  backGlow.addColorStop(0, `${palette.glow}2e`);
  backGlow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = backGlow;
  ctx.fillRect(0, 0, W, H);

  const tx = 86;
  const ty = 78;
  const tw = W - tx * 2;
  const th = H - ty * 2;
  const notchY = 1086;
  const notchR = 24;
  const outline = { notchR, notchY, rad: 24, th, tw, tx, ty };

  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.72)";
  ctx.shadowBlur = 64;
  ctx.shadowOffsetY = 26;
  traceTicketOutline(ctx, outline);
  ctx.fillStyle = "#16161b";
  ctx.fill();
  ctx.restore();

  ctx.save();
  traceTicketOutline(ctx, outline);
  const bodyFill = ctx.createLinearGradient(tx, ty, tx, ty + th);
  bodyFill.addColorStop(0, "#1d1d22");
  bodyFill.addColorStop(0.65, "#15151a");
  bodyFill.addColorStop(1, "#121216");
  ctx.fillStyle = bodyFill;
  ctx.fill();
  ctx.clip();

  const pad = 54;
  const innerX = tx + pad;
  const innerW = tw - pad * 2;
  const headY = ty + 56;

  ctx.textBaseline = "alphabetic";
  ctx.font = `500 18px ${FONT_MONO}`;
  ctx.fillStyle = palette.accent;
  drawTrackedText(
    ctx,
    `PREMIERE  ·  NO. ${work.subjectId}`,
    innerX,
    headY,
    2.8,
    "left"
  );

  const headRight = [work.year, runtimeCompact(work.runtime)]
    .filter(Boolean)
    .join("  /  ");
  if (headRight) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.46)";
    drawTrackedText(ctx, headRight, innerX + innerW, headY, 2.2, "right");
  }

  const frameY = headY + 28;
  const frameH = 688;
  ctx.save();
  roundRectPath(ctx, innerX, frameY, innerW, frameH, 12);
  ctx.clip();
  drawArtworkSurface(
    ctx,
    options,
    { h: frameH, w: innerW, x: innerX, y: frameY },
    { lightBg: false, vignetteAlpha: 0.28 }
  );
  ctx.restore();

  roundRectPath(ctx, innerX + 0.5, frameY + 0.5, innerW - 1, frameH - 1, 12);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1;
  ctx.stroke();

  const titleY = frameY + frameH + 80;
  const { size: titleSize, tracking: titleTrack } = titleMetrics(
    work.title,
    64
  );

  ctx.font = `700 ${titleSize}px ${FONT_SERIF_CN}`;
  ctx.fillStyle = "#faf8f5";
  drawTrackedText(ctx, work.title, innerX, titleY, titleTrack * 0.72, "left");

  const origY = titleY + 48;
  if (work.originalTitle) {
    ctx.font = `italic 400 28px ${FONT_ITALIC_EN}`;
    ctx.fillStyle = "rgba(250, 248, 245, 0.64)";
    drawTrackedText(ctx, work.originalTitle, innerX, origY, 1.2, "left");
  }

  drawWorkScoreHeader(
    ctx,
    work,
    innerX + innerW,
    titleY,
    origY - 4,
    showExternal,
    {
      countPrefix: "豆瓣",
      emptyColor: "rgba(250, 248, 245, 0.56)",
      emptySize: 22,
      extGap: 11,
      extSepColor: "rgba(250, 248, 245, 0.2)",
      extTextColor: "rgba(250, 248, 245, 0.5)",
      scoreColor: palette.accent,
      scoreSize: 68,
      voteCountColor: "rgba(250, 248, 245, 0.44)",
    }
  );

  const dirY = origY + 44;
  ctx.font = `400 19px ${FONT_SANS}`;
  drawSegmentedLine(
    ctx,
    [work.director, work.country, work.genres.join(" · ")],
    innerX,
    dirY,
    {
      align: "left",
      gap: 14,
      sepColor: "rgba(250, 248, 245, 0.18)",
      textColor: "rgba(250, 248, 245, 0.46)",
      tracking: 1.4,
    }
  );

  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 9]);
  ctx.beginPath();
  ctx.moveTo(tx + notchR + 18, notchY);
  ctx.lineTo(tx + tw - notchR - 18, notchY);
  ctx.stroke();
  ctx.restore();

  const stubTop = notchY + 56;
  const qrSize = 112;
  const stubW = showQr ? innerW - qrSize - 56 : innerW;
  const { quoteText, usePersonal } = resolveQuoteContext(options);

  let curY = stubTop;
  if (usePersonal && work.interest) {
    drawInterestLine(ctx, work, innerX, curY + 8, {
      dateColor: "rgba(250, 248, 245, 0.4)",
      emptyStarColor: "rgba(255, 255, 255, 0.18)",
      labelColor: palette.accent,
      labelTracking: 2.4,
      labelWeight: 500,
      starColor: palette.accent,
    });
    curY += 50;
  } else if (work.rankLabel) {
    ctx.textBaseline = "alphabetic";
    ctx.font = `500 19px ${FONT_SERIF_CN}`;
    ctx.fillStyle = palette.accent;
    drawTrackedText(ctx, work.rankLabel, innerX, curY + 14, 1.8, "left");
    curY += 46;
  }

  if (quoteText) {
    drawEditorialQuote(ctx, quoteText, innerX, curY, stubW, 3, {
      fontSize: 26,
      lineHeight: 45,
      quoteColor: palette.accent,
      textColor: "rgba(250, 248, 245, 0.88)",
      tracking: 1.5,
    });
  }

  ctx.textBaseline = "alphabetic";
  ctx.font = `400 17px ${FONT_MONO}`;
  ctx.fillStyle = "rgba(250, 248, 245, 0.3)";
  drawTrackedText(
    ctx,
    work.url.replace(/^https?:\/\//u, ""),
    innerX,
    ty + th - 46,
    0.8,
    "left"
  );

  if (showQr) {
    const qx = innerX + innerW - qrSize;
    const qy = notchY + 56;
    drawQrStamp(ctx, work.url, qx, qy, qrSize, {
      bg: "#f2efe9",
      fg: "#131211",
      quiet: 9,
      radius: 10,
    });
    ctx.font = `400 16px ${FONT_SANS}`;
    ctx.fillStyle = "rgba(250, 248, 245, 0.38)";
    drawTrackedText(
      ctx,
      "扫码看详情",
      qx + qrSize / 2,
      qy + qrSize + 28,
      1.8,
      "center"
    );
  }

  ctx.restore();

  traceTicketOutline(ctx, outline);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  drawFilmGrain(ctx, W, H, 0.025);
};

/** Render one of 3 publishing-grade film share cards onto a target canvas. */
const renderShareCard = (
  canvas: HTMLCanvasElement,
  options: ShareCardRenderOptions
): void => {
  const { height, width } = shareCardDimensions(options.style);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return;
  }
  ctx.clearRect(0, 0, width, height);

  if (options.style === "gallery") {
    renderCriterionMonograph(ctx, options);
    return;
  }
  if (options.style === "ticket") {
    renderPremiereStub(ctx, options);
    return;
  }
  renderEditorialCinema(ctx, options);
};

export { renderShareCard, shareCardDimensions };
export type { PosterDimensionSource, ShareCardRenderOptions, ShareCardStyle };
