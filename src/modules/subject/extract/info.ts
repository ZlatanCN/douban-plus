/* ── extractInfo() — the #info block ───────────────────── */
/* Directors, writers, cast, genres, country, language,     */
/* dates, runtime, episodes, seasons, aliases, IMDb.        */

import {
  RE_COLON_WS,
  RE_SLASH_SEP,
  RE_WS_GLOBAL,
} from "@/modules/subject/constants";
import type { InfoBlock } from "@/modules/subject/domain";
import { $, $$ } from "@/shared/utils/dom";

type Person = InfoBlock["director"][number];

const findLabel = (root: HTMLElement, label: string): HTMLElement | null => {
  const labels = $$<HTMLSpanElement>("span.pl", root);
  for (const candidate of labels) {
    const text = (candidate.textContent || "").replace(RE_COLON_WS, "");
    if (text === label) {
      return candidate;
    }
  }
  return null;
};

const adjacentSiblings = (label: HTMLElement): ChildNode[] => {
  const siblings: ChildNode[] = [];
  let current: ChildNode | null = label.nextSibling;
  while (current) {
    if (
      current.nodeType === 1 &&
      ((current as HTMLElement).classList?.contains("pl") ||
        (current as HTMLElement).tagName === "BR")
    ) {
      break;
    }
    siblings.push(current);
    current = current.nextSibling;
  }
  return siblings;
};

const collectInfoTextAfter = (root: HTMLElement, label: string): string => {
  const labelElement = findLabel(root, label);
  if (!labelElement) {
    return "";
  }
  return adjacentSiblings(labelElement)
    .map((sibling) => {
      if (sibling.nodeType === 3) {
        return sibling.nodeValue || "";
      }
      return sibling.nodeType === 1 ? sibling.textContent || "" : "";
    })
    .join("")
    .replace(RE_SLASH_SEP, " / ")
    .replace(RE_WS_GLOBAL, " ")
    .trim();
};

const collectLinksAfter = (root: HTMLElement, label: string): Person[] => {
  const labelElement = findLabel(root, label);
  if (!labelElement) {
    return [];
  }
  return adjacentSiblings(labelElement).flatMap((sibling) => {
    if (sibling.nodeType !== 1) {
      return [];
    }
    const element = sibling as HTMLElement;
    const anchors: HTMLAnchorElement[] =
      element.tagName === "A"
        ? [element as HTMLAnchorElement]
        : $$<HTMLAnchorElement>("a", element);
    return anchors.flatMap((anchor) => {
      if (anchor.classList.contains("more-attrs")) {
        return [];
      }
      const text = (anchor.textContent || "").trim();
      return text ? [{ href: anchor.href || "", text }] : [];
    });
  });
};

const imdbTitleIdsInText = (value: string): string[] =>
  [...value.matchAll(/\btt\d{7,}\b/gu)].map(([id]) => id);

const imdbTitleIdFromHref = (href: string): string | null => {
  try {
    const url = new URL(href, "https://www.imdb.com");
    if (url.hostname !== "imdb.com" && !url.hostname.endsWith(".imdb.com")) {
      return null;
    }
    return (
      url.pathname.match(/(?:^|\/)title\/(?<id>tt\d{7,})(?:\/|$)/u)?.groups
        ?.id ?? null
    );
  } catch {
    return null;
  }
};

const imdbTitleIdsAfter = (label: HTMLElement): string[] => {
  const ids: string[] = [];
  for (const sibling of adjacentSiblings(label)) {
    if (sibling.nodeType === 3) {
      ids.push(...imdbTitleIdsInText(sibling.nodeValue ?? ""));
      continue;
    }
    if (sibling.nodeType !== 1) {
      continue;
    }
    const element = sibling as HTMLElement;
    const anchors: HTMLAnchorElement[] =
      element.tagName === "A"
        ? [element as HTMLAnchorElement]
        : $$<HTMLAnchorElement>("a", element);
    if (anchors.length === 0) {
      ids.push(...imdbTitleIdsInText(element.textContent ?? ""));
      continue;
    }
    for (const anchor of anchors) {
      const hrefId = imdbTitleIdFromHref(anchor.getAttribute("href") ?? "");
      if (!hrefId) {
        continue;
      }
      ids.push(hrefId, ...imdbTitleIdsInText(anchor.textContent ?? ""));
    }
  }
  return [...new Set(ids)];
};

/**
 * Extract all metadata fields from the #info block.
 * Handles both movie and TV detail pages.
 */
const extractInfo = (doc: Document): InfoBlock => {
  const info = $<HTMLElement>("#info", doc);
  const out: InfoBlock = {
    aliases: "",
    cast: [],
    country: "",
    director: [],
    episodeRuntime: "",
    episodes: "",
    firstAired: "",
    genres: [],
    imdb: "",
    language: "",
    releaseDate: "",
    runtime: "",
    seasons: "",
    selectedSeason: null,
    writers: [],
  };
  if (!info) {
    return out;
  }

  /* ---- Director / Writers ---- */
  out.director = collectLinksAfter(info, "导演");
  out.writers = collectLinksAfter(info, "编剧");

  /* ---- Cast (v:starring or label fallback) ---- */
  const starringEls = $$<HTMLAnchorElement>('a[rel="v:starring"]', info);
  out.cast = starringEls.length
    ? starringEls
        .map((a) => ({
          href: a.href || "",
          text: (a.textContent || "").trim(),
        }))
        .filter((x) => x.text)
    : collectLinksAfter(info, "主演");

  /* ---- Genres ---- */
  const genreEls = $$('span[property="v:genre"]', info);
  out.genres = genreEls
    .map((e) => (e.textContent || "").trim())
    .filter(Boolean);

  /* ---- Country / Language ---- */
  out.country = collectInfoTextAfter(info, "制片国家/地区");
  out.language = collectInfoTextAfter(info, "语言");

  /* ---- Release date ---- */
  const relEls = $$('span[property="v:initialReleaseDate"]', info);
  if (relEls.length) {
    out.releaseDate = relEls
      .map((e) => (e.textContent || "").trim())
      .filter(Boolean)
      .join(" / ");
  }

  /* ---- First aired (TV) ---- */
  out.firstAired = collectInfoTextAfter(info, "首播");

  /* ---- Runtime ---- */
  const runEls = $$('span[property="v:runtime"]', info);
  out.runtime = runEls.length
    ? runEls
        .map((e) => (e.textContent || "").trim())
        .filter(Boolean)
        .join(" / ")
    : collectInfoTextAfter(info, "片长");

  /* ---- Episodes (TV) ---- */
  out.episodes = collectInfoTextAfter(info, "集数");

  /* ---- Seasons (TV, with <select> handling) ---- */
  const seasonL = findLabel(info, "季数");
  if (seasonL) {
    const sel = $<HTMLSelectElement>("#season", info);
    if (sel) {
      const opt = sel.options[sel.selectedIndex];
      out.selectedSeason = opt ? (opt.textContent || "").trim() : null;
      out.seasons = opt
        ? (opt.textContent || "").trim()
        : collectInfoTextAfter(info, "季数");
    } else {
      out.seasons = collectInfoTextAfter(info, "季数");
    }
  }

  /* ---- Episode runtime (TV) ---- */
  out.episodeRuntime = collectInfoTextAfter(info, "单集片长");

  /* ---- Aliases ---- */
  out.aliases = collectInfoTextAfter(info, "又名");

  /* ---- IMDb ---- */
  const imdbL = findLabel(info, "IMDb");
  if (imdbL) {
    const ids = imdbTitleIdsAfter(imdbL);
    out.imdb = ids.length === 1 ? (ids[0] ?? "") : "";
  }

  return out;
};

/* ── Exports ──────────────────────────────────────────── */

export { extractInfo };
