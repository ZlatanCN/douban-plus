import type {
  MovieHomeRecentHotItem,
  MovieHomeRecentHotSection,
  MovieHomeRecentHotTag,
} from "@/modules/movie-home/domain";
import { hrefValueOf, imageValueOf } from "@/modules/movie-home/extract/native";

type RecentHotApiItem = {
  episodes_info?: unknown;
  id?: unknown;
  is_new?: unknown;
  pic?: unknown;
  rating?: unknown;
  title?: unknown;
};

type RecentHotApiResponse = {
  items?: unknown;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const parseRecentHotItem = (value: unknown): MovieHomeRecentHotItem | null => {
  if (!isRecord(value)) {
    return null;
  }

  const item = value as RecentHotApiItem;
  const id = String(item.id ?? "");
  const title = typeof item.title === "string" ? item.title.trim() : "";
  const href = /^\d+$/u.test(id)
    ? hrefValueOf(`https://movie.douban.com/subject/${id}/`, "movie-subject")
    : null;
  const picture = isRecord(item.pic) ? item.pic : null;
  let poster: string | null = null;
  if (picture) {
    let pictureUrl: string | null = null;
    if (typeof picture.normal === "string") {
      pictureUrl = picture.normal;
    } else if (typeof picture.large === "string") {
      pictureUrl = picture.large;
    }
    poster = imageValueOf(pictureUrl);
  }
  const ratingData = isRecord(item.rating) ? item.rating : null;
  const ratingValue = ratingData?.value;
  const ratingNumber =
    typeof ratingValue === "number" ? ratingValue : Number(ratingValue);
  const episodesInfo =
    typeof item.episodes_info === "string" ? item.episodes_info.trim() : "";

  if (!href || !title) {
    return null;
  }

  return {
    episodesInfo: episodesInfo || null,
    href,
    isNew: item.is_new === true,
    poster,
    rating:
      Number.isFinite(ratingNumber) && ratingNumber > 0
        ? String(ratingNumber)
        : null,
    title,
  };
};

const fetchRecentHotItems = async (
  kind: MovieHomeRecentHotSection["kind"],
  tag: MovieHomeRecentHotTag,
  signal?: AbortSignal
): Promise<MovieHomeRecentHotItem[]> => {
  const url = new URL(
    `/rexxar/api/v2/subject/recent_hot/${kind}`,
    "https://m.douban.com"
  );
  url.searchParams.set("limit", "50");
  url.searchParams.set("category", tag.category);
  url.searchParams.set("type", tag.type);

  const response = await fetch(url.href, {
    credentials: "include",
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) {
    throw new Error(`最近热门分类请求失败（${response.status}）`);
  }

  const payload: unknown = await response.json();
  const items = isRecord(payload)
    ? (payload as RecentHotApiResponse).items
    : null;
  if (!Array.isArray(items)) {
    throw new TypeError("最近热门分类返回格式无效");
  }

  const seen = new Set<string>();
  return items
    .map(parseRecentHotItem)
    .filter((item): item is MovieHomeRecentHotItem => item !== null)
    .filter((item) => {
      const subjectPath = new URL(item.href).pathname;
      if (seen.has(subjectPath)) {
        return false;
      }
      seen.add(subjectPath);
      return true;
    });
};

export { fetchRecentHotItems };
