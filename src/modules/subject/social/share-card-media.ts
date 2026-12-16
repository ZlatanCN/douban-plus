import { gmGetBlob } from "@/shared/utils/request";

import type { PosterDimensionSource } from "./share-card-renderer";

type LoadedPosterSource = {
  dispose: () => void;
  source: PosterDimensionSource;
};

const SHARE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;1,400&family=DM+Serif+Display:ital@0;1&family=Noto+Serif+SC:wght@400;500;700&display=swap";
const FONT_LOAD_TIMEOUT_MS = 1200;

/** Upgrade Douban poster URLs to `l_ratio_poster` for sharp Retina export. */
const upgradePosterUrl = (rawUrl: string): string =>
  rawUrl.replace(
    /\/view\/photo\/(?:s_ratio_poster|m|sqxs)\/public\//u,
    "/view/photo/l_ratio_poster/public/"
  );

const decodeImageBlob = (
  blob: Blob,
  signal?: AbortSignal
): Promise<LoadedPosterSource> => {
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Aborted", "AbortError"));
  }
  const objectUrl = URL.createObjectURL(blob);
  let settled = false;
  // oxlint-disable-next-line promise/avoid-new
  return new Promise((resolve, reject) => {
    const img = new Image();
    const cleanup = (): void => {
      signal?.removeEventListener("abort", onAbort);
    };
    const onAbort = (): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      URL.revokeObjectURL(objectUrl);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    img.addEventListener(
      "load",
      () => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        resolve({
          dispose: () => URL.revokeObjectURL(objectUrl),
          source: img,
        });
      },
      { once: true }
    );
    img.addEventListener(
      "error",
      () => {
        if (settled) {
          return;
        }
        settled = true;
        cleanup();
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Poster decode failed"));
      },
      { once: true }
    );
    img.src = objectUrl;
  });
};

const fetchPosterBlob = (url: string, signal?: AbortSignal): Promise<Blob> =>
  gmGetBlob(url, "https://movie.douban.com/", signal ? { signal } : {});

/** Fetch a remote poster into a local ObjectURL Image so Canvas remains untainted for PNG export. */
const loadPosterSource = async (
  rawUrl: string | null | undefined,
  signal?: AbortSignal
): Promise<LoadedPosterSource | null> => {
  if (!rawUrl) {
    return null;
  }
  const primaryUrl = upgradePosterUrl(rawUrl);
  try {
    const blob = await fetchPosterBlob(primaryUrl, signal);
    return await decodeImageBlob(blob, signal);
  } catch {
    if (signal?.aborted || primaryUrl === rawUrl) {
      return null;
    }
    try {
      const fallbackBlob = await fetchPosterBlob(rawUrl, signal);
      return await decodeImageBlob(fallbackBlob, signal);
    } catch {
      return null;
    }
  }
};

/** Decode a user-uploaded local poster File into a drawable Image source. */
const loadPosterFile = (
  file: File,
  signal?: AbortSignal
): Promise<LoadedPosterSource> => decodeImageBlob(file, signal);

/** Idempotently request Google Fonts for editorial typography, bounded cleanly so CSP/offline never stalls. */
const ensureShareCardFonts = async (doc: Document): Promise<void> => {
  try {
    if (!doc.querySelector('link[data-atv-share-fonts="true"]')) {
      const link = doc.createElement("link");
      link.dataset.atvShareFonts = "true";
      link.href = SHARE_FONTS_HREF;
      link.rel = "stylesheet";
      doc.head?.append(link);
    }
    if (doc.fonts?.ready) {
      // oxlint-disable-next-line promise/avoid-new
      const timer = new Promise<void>((resolve) => {
        window.setTimeout(resolve, FONT_LOAD_TIMEOUT_MS);
      });
      await Promise.race([doc.fonts.ready, timer]);
    }
  } catch {
    // Graceful fallback to system editorial serif stack (`Songti SC` / `Didot` / `Georgia`).
  }
};

const canvasToPngBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  // oxlint-disable-next-line promise/avoid-new
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
        return;
      }
      reject(new Error("生成 PNG 图片失败，请重试"));
    }, "image/png");
  });

const copyShareCardImage = async (canvas: HTMLCanvasElement): Promise<void> => {
  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error("当前浏览器环境不支持复制图片，请直接点击「保存图片」");
  }
  const blob = await canvasToPngBlob(canvas);
  await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
};

const saveShareCardImage = async (
  canvas: HTMLCanvasElement,
  filename: string
): Promise<void> => {
  const blob = await canvasToPngBlob(canvas);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.download = filename;
  anchor.href = url;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
};

export {
  canvasToPngBlob,
  copyShareCardImage,
  ensureShareCardFonts,
  loadPosterFile,
  loadPosterSource,
  saveShareCardImage,
  upgradePosterUrl,
};
export type { LoadedPosterSource };
