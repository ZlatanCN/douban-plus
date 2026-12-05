import { photoPageUrl } from "@/domains/photo-reader";
import type { Trailer } from "@/modules/subject/domain";
import { fetchNativePage } from "@/shared/runtime/native-navigation";
import { readImageAspectRatio } from "@/shared/utils/image-aspect-ratio";

import { trailerChoices } from "./trailer-data";

const MEDIA_TABS = [
  { kind: "S", label: "剧照" },
  { kind: "R", label: "海报" },
  { kind: "W", label: "壁纸" },
  { kind: "video", label: "预告片" },
] as const;

type MediaKind = (typeof MEDIA_TABS)[number]["kind"];
type PhotoKind = Exclude<MediaKind, "video">;

type MediaPhoto = { aspectRatio: number; href: string; src: string };

type MediaPage =
  | {
      count: number | null;
      kind: PhotoKind;
      next: string | null;
      photos: MediaPhoto[];
    }
  | { count: number; kind: "video"; next: null; trailers: Trailer[] };

const origin = "https://movie.douban.com";
const imageConcurrency = 12;
const imageTimeout = 1800;

const isPhotoKind = (value: string | null): value is PhotoKind =>
  value === "S" || value === "R" || value === "W";

const mediaPageHref = (subjectId: string, kind: MediaKind): string =>
  kind === "video"
    ? `${origin}/subject/${subjectId}/trailer`
    : `${origin}/subject/${subjectId}/photos?type=${kind}`;

const photoCursor = (url: URL): number =>
  Number(url.searchParams.get("start") ?? 0);

const imageRatio = (image: Element): number => {
  const width = Number(image.getAttribute("width"));
  const height = Number(image.getAttribute("height"));
  return Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0
    ? width / height
    : 0;
};

const readPhotoItems = (article: Element, href: string): MediaPhoto[] => {
  const photos = new Map<string, MediaPhoto>();
  for (const link of article.querySelectorAll("li[data-id] .cover a[href]")) {
    const photoUrl = photoPageUrl(link.getAttribute("href") ?? "", href);
    const image = link.querySelector("img[src]");
    const src = URL.parse(image?.getAttribute("src") ?? "", href);
    if (photoUrl && image && src?.protocol === "https:") {
      photoUrl.hash = "";
      photos.set(photoUrl.href, {
        aspectRatio: imageRatio(image),
        href: photoUrl.href,
        src: src.href,
      });
    }
  }
  return [...photos.values()];
};

const readPhotoPage = (
  doc: Document,
  href: string,
  kind: PhotoKind
): MediaPage | null => {
  const article = doc.querySelector("#content .article");
  if (!article || !doc.querySelector("#content h1")) {
    return null;
  }
  const photos = readPhotoItems(article, href);
  const page = new URL(href);
  const nextLink = article.querySelector(".paginator .next a[href]");
  const next = nextLink
    ? URL.parse(nextLink.getAttribute("href") ?? "", href)
    : null;
  if (
    nextLink &&
    (!next ||
      next.origin !== origin ||
      next.pathname !== page.pathname ||
      next.searchParams.get("type") !== kind ||
      !Number.isSafeInteger(photoCursor(next)) ||
      photoCursor(next) <= photoCursor(page))
  ) {
    return null;
  }
  if (
    !photos.length &&
    (next ||
      photoCursor(page) > 0 ||
      article.querySelector("li[data-id] .cover") ||
      !article.querySelector(".poster-col3, .poster-col4, .photo-list"))
  ) {
    return null;
  }
  return {
    count: next ? null : photos.length,
    kind,
    next: next?.href ?? null,
    photos,
  };
};

const resolvePhotoRatios = async (
  photos: MediaPhoto[],
  signal: AbortSignal
): Promise<MediaPhoto[]> => {
  const resolved = [...photos];
  const probeSignal = AbortSignal.any([
    signal,
    AbortSignal.timeout(imageTimeout),
  ]);
  for (let start = 0; start < photos.length; start += imageConcurrency) {
    signal.throwIfAborted();
    // oxlint-disable-next-line eslint/no-await-in-loop -- Bound the number of simultaneous image requests.
    const batch = await Promise.all(
      photos.slice(start, start + imageConcurrency).map(async (photo) => ({
        ...photo,
        aspectRatio:
          photo.aspectRatio ||
          (await readImageAspectRatio(
            window,
            photo.src,
            imageTimeout,
            probeSignal
          )) ||
          0,
      }))
    );
    resolved.splice(start, batch.length, ...batch);
  }
  signal.throwIfAborted();
  return resolved;
};

const readVideoPage = (
  doc: Document,
  responseHref: string
): MediaPage | null => {
  const article = doc.querySelector("#content .article");
  if (!(article && doc.querySelector("#content h1"))) {
    return null;
  }
  let trailers = trailerChoices(article, responseHref);
  if (
    !trailers &&
    article.matches(".grid-16-8 > .article") &&
    !article.childElementCount &&
    !article.textContent.trim()
  ) {
    // Douban leaves the video article blank when this subject has no videos.
    const subjectHref = new URL("./", responseHref.replace(/\/$/u, "")).href;
    const hasSubjectLink = [
      ...(article.parentElement?.querySelectorAll(":scope > .aside a[href]") ??
        []),
    ].some(
      (link) =>
        URL.parse(link.getAttribute("href") ?? "", responseHref)?.href ===
        subjectHref
    );
    if (hasSubjectLink) {
      trailers = [];
    }
  }
  return trailers
    ? { count: trailers.length, kind: "video", next: null, trailers }
    : null;
};

const fetchMediaPage = async (
  href: string,
  signal: AbortSignal
): Promise<MediaPage> => {
  const requested = new URL(href);
  const type = requested.searchParams.get("type");
  const video = /^\/subject\/\d+\/trailer\/?$/u.test(requested.pathname);
  if (!video && !isPhotoKind(type)) {
    throw new Error("影像分类无效");
  }
  const kind = video ? "video" : type;
  const { data } = await fetchNativePage<MediaPage>({
    extract: (doc, responseHref) => {
      if (kind !== "video") {
        return isPhotoKind(kind)
          ? readPhotoPage(doc, responseHref, kind)
          : null;
      }
      return readVideoPage(doc, responseHref);
    },
    href,
    incompleteMessage: "影像页面内容不完整",
    invalidResponseMessage: "影像页面已变更",
    invalidTargetMessage: "影像地址无效",
    isValidUrl: (url) =>
      url.origin === origin &&
      (video
        ? url.pathname.replace(/\/$/u, "") ===
          requested.pathname.replace(/\/$/u, "")
        : /^\/subject\/\d+\/photos\/?$/u.test(url.pathname) &&
          url.searchParams.get("type") === kind &&
          Number.isSafeInteger(photoCursor(url)) &&
          photoCursor(url) >= 0 &&
          photoCursor(url) === photoCursor(requested)),
    origin,
    requestErrorMessage: (status) => `无法获取影像（${status}）`,
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  });
  if (data.kind === "video") {
    return data;
  }
  return { ...data, photos: await resolvePhotoRatios(data.photos, signal) };
};

const fetchMediaCounts = async (
  subjectId: string,
  signal: AbortSignal
): Promise<Partial<Record<MediaKind, number>>> => {
  const pathname = `/subject/${subjectId}/all_photos`;
  const { data } = await fetchNativePage<Partial<Record<MediaKind, number>>>({
    extract: (doc, href) => {
      const article = doc.querySelector("#content .article");
      if (!article) {
        return null;
      }
      const counts: Partial<Record<MediaKind, number>> = {};
      for (const link of article.querySelectorAll(".mod h2 a[href]")) {
        const url = URL.parse(link.getAttribute("href") ?? "", href);
        const kind = url?.searchParams.get("type") ?? null;
        const count = link.textContent.match(/共\s*(?<count>[\d,]+)\s*张/u)
          ?.groups?.count;
        if (
          url?.origin === origin &&
          url.pathname === `/subject/${subjectId}/photos` &&
          isPhotoKind(kind) &&
          count
        ) {
          counts[kind] = Number(count.replaceAll(",", ""));
        }
      }
      return counts;
    },
    href: `${origin}${pathname}`,
    incompleteMessage: "图集总览内容不完整",
    invalidResponseMessage: "图集总览地址已变更",
    invalidTargetMessage: "图集总览地址无效",
    isValidUrl: (url) =>
      url.origin === origin && url.pathname.replace(/\/$/u, "") === pathname,
    origin,
    requestErrorMessage: (status) => `无法获取图集数量（${status}）`,
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  });
  return data;
};

export { fetchMediaCounts, fetchMediaPage, MEDIA_TABS, mediaPageHref };
export type { MediaKind, MediaPage, MediaPhoto };
