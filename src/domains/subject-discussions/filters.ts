import { safeText } from "@/shared/utils/dom";

import type { DiscussionFilterOption, DiscussionGroupFilters } from "./domain";
import { linkUrl } from "./metadata";
import { classifyDiscussions, readNumericParam } from "./navigation";
import type { DiscussionSource } from "./navigation";

const fullEpisodes = ".tags-episode-group-full .tags-episode-item a";
const shortEpisodes = ".tags-episode-group-short .tags-episode-item a";

const extractOptions = (
  links: Iterable<Element>,
  url: URL,
  source: DiscussionSource,
  param: "tab" | "episode"
): DiscussionFilterOption[] => {
  const options = new Map<string, DiscussionFilterOption>();
  const defaultLabel = param === "tab" ? "全部" : "整部剧";
  for (const link of links) {
    const target = linkUrl(link, url);
    const label = safeText(link);
    if (
      !target ||
      !label ||
      classifyDiscussions(target.href)?.href !== source.href
    ) {
      continue;
    }
    const value = readNumericParam(target, param);
    if (
      value !== null &&
      (value || label === defaultLabel) &&
      !options.has(value)
    ) {
      options.set(value, { label, value });
    }
  }
  return [...options.values()];
};

const extractGroupFilters = (
  doc: Document,
  url: URL,
  source: DiscussionSource
): DiscussionGroupFilters | undefined => {
  const categories = extractOptions(
    doc.querySelectorAll(".group-custom-tabs a"),
    url,
    source,
    "tab"
  );
  const groups = new Map<Element, Element[]>();
  for (const link of doc.querySelectorAll(
    `${fullEpisodes}, ${shortEpisodes}`
  )) {
    const group = link.closest("li");
    if (!group) {
      continue;
    }
    const links = groups.get(group);
    if (links) {
      links.push(link);
    } else {
      groups.set(group, [link]);
    }
  }
  const episodes: DiscussionGroupFilters["episodes"] = [];
  for (const links of groups.values()) {
    const full = extractOptions(
      links.filter((link) => link.matches(fullEpisodes)),
      url,
      source,
      "episode"
    );
    const options = full.length
      ? full
      : extractOptions(links, url, source, "episode");
    const [first] = options;
    if (first) {
      episodes.push({
        label: options.length === 1 && first.value === "" ? "" : first.label,
        options,
      });
    }
  }
  return categories.length || episodes.length
    ? { categories, episodes }
    : undefined;
};

export { extractGroupFilters };
