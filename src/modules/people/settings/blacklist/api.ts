import {
  fetchDoubanText,
  requirePeopleCk,
} from "@/modules/people/api/hero-actions";

const DOUBAN_ORIGIN = "https://www.douban.com";
const BLACKLIST_PATH = "/contacts/blacklist";
const BLACKLIST_URL = `${DOUBAN_ORIGIN}${BLACKLIST_PATH}`;
const EMPTY_BLACKLIST_TEXT = "你还没有将任何豆瓣成员列入黑名单。";
const REMOVE_LINK = 'a[href*="remove="]';
const MEMBER_ID = /^[\w-]+$/u;
const PROFILE_PATH = /^\/people\/(?<handle>[\w-]+)\/?$/u;

type BlacklistMember = {
  avatarUrl: string | null;
  handle: string;
  id: string;
  name: string;
};

const blacklistLink = (link: Element): URL | null => {
  const url = URL.parse(link.getAttribute("href") ?? "", BLACKLIST_URL);
  return url?.origin === DOUBAN_ORIGIN && url.pathname === BLACKLIST_PATH
    ? url
    : null;
};

const readMemberLink = (
  link: HTMLAnchorElement,
  id: string
): BlacklistMember | null => {
  const profile = URL.parse(link.getAttribute("href") ?? "", BLACKLIST_URL);
  if (profile?.origin !== DOUBAN_ORIGIN) {
    return null;
  }
  const handle = PROFILE_PATH.exec(profile.pathname)?.groups?.handle;
  if (!handle) {
    return null;
  }
  const image = link.querySelector("img");
  const src = image?.getAttribute("src");
  const avatar = src ? URL.parse(src, BLACKLIST_URL) : null;
  return {
    avatarUrl: avatar?.protocol === "https:" ? avatar.href : null,
    handle,
    id,
    name: link.textContent.trim() || image?.alt.trim() || link.title.trim(),
  };
};

const readMember = (
  removeLink: HTMLAnchorElement,
  article: Element,
  id: string
): BlacklistMember | null => {
  let member: BlacklistMember | null = null;
  for (
    let row = removeLink.parentElement;
    row && row !== article;
    row = row.parentElement
  ) {
    if (row.querySelectorAll(REMOVE_LINK).length > 1) {
      break;
    }
    for (const link of row.querySelectorAll<HTMLAnchorElement>("a[href]")) {
      const candidate = readMemberLink(link, id);
      if (!candidate) {
        continue;
      }
      if (member) {
        if (candidate.handle !== member.handle) {
          return member.name ? member : null;
        }
        candidate.avatarUrl ??= member.avatarUrl;
        candidate.name =
          link.textContent.trim() || member.name || candidate.name;
      }
      member = candidate;
    }
  }
  return member?.name ? member : null;
};

const parseBlacklistPage = (html: string) => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const article = doc.querySelector("#content .article");
  if (
    !article ||
    doc.querySelector("#content h1")?.textContent.trim() !== "黑名单管理"
  ) {
    throw new Error("无法读取豆瓣黑名单，请重试");
  }

  const members: BlacklistMember[] = [];
  for (const link of article.querySelectorAll<HTMLAnchorElement>(REMOVE_LINK)) {
    const id = blacklistLink(link)?.searchParams.get("remove");
    if (id && MEMBER_ID.test(id)) {
      const member = readMember(link, article, id);
      if (!member) {
        throw new Error("无法读取豆瓣黑名单成员，请重试");
      }
      members.push(member);
    }
  }
  if (!members.length && !article.textContent.includes(EMPTY_BLACKLIST_TEXT)) {
    throw new Error("无法读取豆瓣黑名单成员，请重试");
  }

  const pageStarts = [...article.querySelectorAll(".paginator a[href]")]
    .map((link) => blacklistLink(link)?.searchParams.get("start"))
    .filter((start): start is string =>
      Boolean(start && /^[1-9]\d*$/u.test(start))
    );
  return { members, pageStarts };
};

const getBlacklistPage = (url: string, signal?: AbortSignal) =>
  fetchDoubanText(
    url,
    {
      cache: "no-store",
      credentials: "include",
      method: "GET",
      signal: signal ?? null,
    },
    "读取黑名单失败，请重试"
  );

const readBlacklistPages = async (html: string, signal?: AbortSignal) => {
  const members = new Map<string, BlacklistMember>();
  const pageStarts = new Set<string>();
  const collectPage = (text: string) => {
    const page = parseBlacklistPage(text);
    for (const member of page.members) {
      members.set(member.id, member);
    }
    for (const start of page.pageStarts) {
      pageStarts.add(start);
    }
  };

  collectPage(html);
  for (const start of pageStarts) {
    // Native pagination can reveal additional page links as each page is read.
    // oxlint-disable-next-line no-await-in-loop
    const page = await getBlacklistPage(
      `${BLACKLIST_URL}?start=${start}`,
      signal
    );
    collectPage(page);
  }
  return [...members.values()];
};

const loadBlacklist = async (signal?: AbortSignal) =>
  readBlacklistPages(await getBlacklistPage(BLACKLIST_URL, signal), signal);

const removeBlacklistMember = async (id: string) => {
  const url = new URL(BLACKLIST_URL);
  url.search = new URLSearchParams({
    ck: requirePeopleCk(),
    remove: id,
  }).toString();
  const html = await fetchDoubanText(
    url.href,
    { cache: "no-store", credentials: "include", method: "GET" },
    "移出黑名单失败，请重试"
  );
  const members = await readBlacklistPages(html);
  if (members.some((member) => member.id === id)) {
    throw new Error("移出黑名单失败，请重试");
  }
  return members;
};

export { loadBlacklist, removeBlacklistMember };
export type { BlacklistMember };
