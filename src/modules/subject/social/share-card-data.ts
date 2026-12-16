import { displayTitle } from "@/modules/subject/display-title";
import type { DoubanData, InterestState } from "@/modules/subject/domain";
import { INTEREST_LABELS } from "@/modules/subject/domain";
import { formatHeroRuntime } from "@/modules/subject/hero";
import type { RatingResultMap } from "@/modules/subject/resolve/types";

type ShareCardPalette = {
  accent: string;
  deep: string;
  glow: string;
  mid: string;
  paperAccent: string;
};

type ShareCardExternalScore = {
  label: string;
  score: string;
};

type ShareCardInterest = {
  comment: string;
  date: string;
  stars: number;
  statusLabel: string;
};

type ShareCardWork = {
  country: string;
  director: string;
  douban: {
    count: string;
    score: string;
  } | null;
  external: ShareCardExternalScore[];
  genres: string[];
  interest: ShareCardInterest | null;
  kindLabel: string;
  originalTitle: string;
  rankLabel: string;
  runtime: string;
  subjectId: string;
  tagline: string;
  title: string;
  url: string;
  year: string;
};

const DEFAULT_SHARE_PALETTE: ShareCardPalette = {
  accent: "#d8b478",
  deep: "#12100d",
  glow: "#b8844c",
  mid: "#261f18",
  paperAccent: "#6c5234",
};

const toHexByte = (value: number): string =>
  Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, "0");

const rgbHex = (red: number, green: number, blue: number): string =>
  `#${toHexByte(red)}${toHexByte(green)}${toHexByte(blue)}`;

/** Derive balanced dark cinema backdrop & ink accent colors from sampled poster RGBA pixels. */
const extractAmbientPaletteFromPixels = (
  pixels: Uint8ClampedArray,
  fallback: ShareCardPalette = DEFAULT_SHARE_PALETTE
): ShareCardPalette => {
  if (pixels.length < 4) {
    return fallback;
  }

  let redSum = 0;
  let greenSum = 0;
  let blueSum = 0;
  let weightSum = 0;

  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const red = pixels[i] ?? 0;
    const green = pixels[i + 1] ?? 0;
    const blue = pixels[i + 2] ?? 0;
    const alpha = pixels[i + 3] ?? 255;
    if (alpha < 32) {
      continue;
    }
    const maxChannel = Math.max(red, green, blue);
    const minChannel = Math.min(red, green, blue);
    const saturation =
      maxChannel === 0 ? 0 : (maxChannel - minChannel) / maxChannel;
    const luminance = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
    const midToneBoost = luminance > 0.15 && luminance < 0.85 ? 0.5 : 0;
    const weight = 0.25 + saturation * 1.6 + midToneBoost;
    redSum += red * weight;
    greenSum += green * weight;
    blueSum += blue * weight;
    weightSum += weight;
  }

  if (weightSum <= 0) {
    return fallback;
  }

  const r = redSum / weightSum;
  const g = greenSum / weightSum;
  const b = blueSum / weightSum;

  return {
    accent: rgbHex(r * 0.56 + 108, g * 0.56 + 102, b * 0.56 + 96),
    deep: rgbHex(r * 0.1 + 7, g * 0.1 + 7, b * 0.1 + 8),
    glow: rgbHex(r * 0.86 + 20, g * 0.86 + 20, b * 0.86 + 20),
    mid: rgbHex(r * 0.23 + 11, g * 0.23 + 11, b * 0.23 + 13),
    paperAccent: rgbHex(r * 0.48 + 26, g * 0.48 + 26, b * 0.48 + 26),
  };
};

/** Sample dominant colors from any loaded image/canvas source onto a tiny probe canvas. */
const samplePosterPalette = (
  source: CanvasImageSource | null,
  fallback: ShareCardPalette = DEFAULT_SHARE_PALETTE
): ShareCardPalette => {
  if (!source) {
    return fallback;
  }
  try {
    const probe = document.createElement("canvas");
    probe.width = 24;
    probe.height = 36;
    const ctx = probe.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      return fallback;
    }
    ctx.drawImage(source, 0, 0, 24, 36);
    const { data } = ctx.getImageData(0, 0, 24, 36);
    return extractAmbientPaletteFromPixels(data, fallback);
  } catch {
    return fallback;
  }
};

const collectExternalScores = (
  externalRatings: RatingResultMap | null
): ShareCardExternalScore[] => {
  if (!externalRatings) {
    return [];
  }
  const scores: ShareCardExternalScore[] = [];
  const imdb = externalRatings.imdb.rating?.rating;
  if (imdb) {
    scores.push({ label: "IMDb", score: imdb.score.toFixed(1) });
  }
  const rt = externalRatings.rt.rating;
  if (rt && rt.criticsScore !== null) {
    scores.push({ label: "烂番茄", score: `${rt.criticsScore}%` });
  }
  const mc = externalRatings.mc.rating;
  if (mc && mc.critics !== null) {
    scores.push({ label: "MC", score: String(mc.critics.score) });
  }
  return scores;
};

const buildInterestSummary = (
  interest: InterestState
): ShareCardInterest | null => {
  if (!interest.loggedIn || !interest.marked || interest.status === "none") {
    return null;
  }
  return {
    comment: interest.comment.trim(),
    date: interest.date.trim(),
    stars: Math.max(0, Math.min(5, interest.rating)),
    statusLabel: INTEREST_LABELS[interest.status],
  };
};

const buildTagline = (summary: string | null): string => {
  if (!summary) {
    return "";
  }
  const normalized = summary.replaceAll(/\s+/gu, " ").trim();
  if (!normalized) {
    return "";
  }
  const firstSentence = normalized.split(/(?<=[。！？!?])/u)[0]?.trim() ?? "";
  return firstSentence || normalized;
};

/** Normalize subject runtime data into the share-card renderer's clean domain model. */
const buildShareCardWork = ({
  data,
  externalRatings,
  interest,
  shareUrl,
  summaryOverride,
}: {
  data: DoubanData;
  externalRatings: RatingResultMap | null;
  interest: InterestState;
  shareUrl: string;
  summaryOverride?: string | null;
}): ShareCardWork => {
  const runtimeLabel = formatHeroRuntime(data.info, data.isTV).label;
  const director = data.info.director[0]?.text.trim() ?? "";
  const rankLabel = data.rankLabel
    ? `${data.rankLabel.position} ${data.rankLabel.title}`.trim()
    : "";
  const douban =
    data.rating && data.rating.score > 0
      ? {
          count: data.rating.count.toLocaleString("en-US"),
          score: data.rating.score.toFixed(1),
        }
      : null;

  return {
    country: data.info.country.trim(),
    director,
    douban,
    external: collectExternalScores(externalRatings),
    genres: data.info.genres.slice(0, 3),
    interest: buildInterestSummary(interest),
    kindLabel: data.isTV ? "剧集" : "电影",
    originalTitle: data.title.original.trim(),
    rankLabel,
    runtime: runtimeLabel,
    subjectId: data.subjectId,
    tagline: buildTagline(summaryOverride ?? data.summary),
    title: displayTitle(data.title),
    url: shareUrl,
    year: data.year.trim(),
  };
};

const defaultShareCardQuote = (
  work: ShareCardWork,
  usePersonal: boolean
): string => {
  if (usePersonal && work.interest?.comment) {
    return work.interest.comment;
  }
  return work.tagline;
};

export {
  buildShareCardWork,
  DEFAULT_SHARE_PALETTE,
  defaultShareCardQuote,
  extractAmbientPaletteFromPixels,
  samplePosterPalette,
};
export type {
  ShareCardExternalScore,
  ShareCardInterest,
  ShareCardPalette,
  ShareCardWork,
};
