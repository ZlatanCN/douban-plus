import type {
  MovieHomeRecentHotItem,
  MovieHomeRecentHotSection,
  MovieHomeRecentHotTag,
} from "@/modules/movie-home/domain";

import { hrefOf, hrefValueOf, imageOf, linkOf, textOf } from "./native";

type RecentHotTags = MovieHomeRecentHotSection["tags"];

const movieTags: RecentHotTags = [
  { category: "热门", label: "热门", type: "全部" },
  { category: "最新", label: "最新", type: "全部" },
  { category: "豆瓣高分", label: "豆瓣高分", type: "全部" },
  { category: "冷门佳片", label: "冷门佳片", type: "全部" },
  { category: "热门", label: "华语", type: "华语" },
  { category: "热门", label: "欧美", type: "欧美" },
  { category: "热门", label: "韩国", type: "韩国" },
  { category: "热门", label: "日本", type: "日本" },
];

const tvTags: RecentHotTags = [
  { category: "tv", label: "综合", type: "tv" },
  { category: "tv", label: "国产剧", type: "tv_domestic" },
  { category: "show", label: "综艺", type: "show" },
  { category: "tv", label: "欧美剧", type: "tv_american" },
  { category: "tv", label: "日剧", type: "tv_japanese" },
  { category: "tv", label: "韩剧", type: "tv_korean" },
  { category: "tv", label: "动画", type: "tv_animation" },
  { category: "tv", label: "纪录片", type: "tv_documentary" },
];

const moreHrefFor = (
  kind: MovieHomeRecentHotSection["kind"],
  tag: MovieHomeRecentHotTag
): string => {
  const url = new URL(
    kind === "movie" ? "/explore" : "/tv",
    "https://movie.douban.com"
  );
  url.searchParams.set("support_type", kind);
  url.searchParams.set("is_all", "false");
  url.searchParams.set("category", tag.category);
  url.searchParams.set("type", tag.type);
  return hrefValueOf(url.href, "movie") ?? url.href;
};

const subjectHrefOf = (href: string | null): string | null => {
  if (!href) {
    return null;
  }

  const uri = new URL(href).searchParams.get("uri");
  const id = uri?.match(/^\/(?:movie|tv)\/(?<subjectId>\d+)\/?$/u)?.groups
    ?.subjectId;
  return id
    ? hrefValueOf(`https://movie.douban.com/subject/${id}/`, "movie-subject")
    : null;
};

const extractRecentHotItem = (item: Element): MovieHomeRecentHotItem | null => {
  const anchor = item.querySelector("a.subject-card-item");
  const title =
    textOf(item.querySelector(".subject-card-item-title-text")) ||
    textOf(item.querySelector("img[alt]"));
  const href = subjectHrefOf(hrefOf(anchor, "douban"));
  if (!href || !title) {
    return null;
  }

  const ratingText = textOf(
    item.querySelector(".subject-card-item-rating-score")
  );
  const rating = /^\d+(?:\.\d+)?$/u.test(ratingText) ? ratingText : null;
  const episodesInfo = textOf(
    item.querySelector(".subject-card-item-episodes-info")
  );

  return {
    episodesInfo: episodesInfo || null,
    href,
    isNew: Boolean(item.querySelector(".subject-card-item-new")),
    poster: imageOf(item),
    rating,
    title,
  };
};

const uniqueItems = (
  items: MovieHomeRecentHotItem[]
): MovieHomeRecentHotItem[] => {
  const seenSubjects = new Set<string>();
  return items.filter((item) => {
    const subjectPath = new URL(item.href).pathname;
    if (seenSubjects.has(subjectPath)) {
      return false;
    }
    seenSubjects.add(subjectPath);
    return true;
  });
};

const extractRecentHotSection = (
  item: Element | null,
  kind: MovieHomeRecentHotSection["kind"],
  tags: RecentHotTags
): MovieHomeRecentHotSection | null => {
  const selectedTag = item
    ? textOf(item.querySelector(".recent-hot-item-tag.tag-selected"))
    : "";
  const initialTag = tags.find((tag) => tag.label === selectedTag) ?? tags[0];
  if (!initialTag) {
    return null;
  }
  const slides = item
    ? [...item.querySelectorAll(".swiper-slide:not(.swiper-slide-duplicate)")]
    : [];
  const items = uniqueItems(
    slides
      .flatMap((slide) =>
        [...slide.querySelectorAll(".subject-card")].map(extractRecentHotItem)
      )
      .filter((recentItem): recentItem is MovieHomeRecentHotItem =>
        Boolean(recentItem)
      )
  );
  const title =
    textOf(item?.querySelector(".recent-hot-item-title") ?? null) ||
    (kind === "movie" ? "最近热门电影" : "最近热门电视剧");
  const more = linkOf(
    item?.querySelector(".recent-hot-item-more a") ?? null,
    "movie"
  ) ?? { href: moreHrefFor(kind, initialTag), label: "更多»" };

  return {
    initialTag: initialTag.label,
    items,
    kind,
    more,
    tags,
    title,
  };
};

const extractRecentHot = (
  doc: Document
): {
  movies: MovieHomeRecentHotSection | null;
  tv: MovieHomeRecentHotSection | null;
} => {
  const root = doc.querySelector("#recent-hot");
  if (!root && doc.defaultView?.location.hostname !== "movie.douban.com") {
    return { movies: null, tv: null };
  }
  return {
    movies: extractRecentHotSection(
      root?.querySelector(".recent-hot-movie .recent-hot-item") ?? null,
      "movie",
      movieTags
    ),
    tv: extractRecentHotSection(
      root?.querySelector(".recent-hot-tv .recent-hot-item") ?? null,
      "tv",
      tvTags
    ),
  };
};

export { extractRecentHot, extractRecentHotSection, movieTags, tvTags };
