import { gmGetResponse } from "@/shared/utils/request";

type AccountProfile = { href: string; name: string; avatarUrl: string | null };

const MINE = "https://www.douban.com/mine/";
const peopleHref = (value: string): string | null => {
  const url = URL.parse(value, MINE);
  if (
    url?.origin !== "https://www.douban.com" ||
    !/^\/people\/[^/]+\/?$/u.test(url.pathname)
  ) {
    return null;
  }
  return `${url.origin}${url.pathname.replace(/\/$/u, "")}/`;
};

const navigationId = (doc: Document) =>
  [...doc.scripts]
    .find((script) => script.textContent.includes("_GLOBAL_NAV"))
    ?.textContent.match(
      /_GLOBAL_NAV\s*=\s*\{[^}]*?\bUSER_ID\s*:\s*["'](?<id>[1-9]\d*)["']/u
    )?.groups?.id;

const readAccountProfile = (doc: Document): AccountProfile | null => {
  const account = doc.querySelector("#db-global-nav .nav-user-account");
  if (!account) {
    return null;
  }
  const name =
    account
      .querySelector(":scope > .bn-more")
      ?.textContent.trim()
      .replace(/的[帐账]号$/u, "")
      .trim() ?? "";
  const id = navigationId(doc);
  const href =
    peopleHref(
      account.querySelector('a[href*="/people/"]')?.getAttribute("href") ?? ""
    ) ?? (id ? `https://www.douban.com/people/${id}/` : MINE);
  return { avatarUrl: null, href, name };
};

const readHeader = (doc: Document, profile: AccountProfile): AccountProfile => {
  const src =
    doc.querySelector("#profile img.userface")?.getAttribute("src") ||
    doc.querySelector("#db-usr-profile .pic img")?.getAttribute("src");
  const image = src ? URL.parse(src, profile.href) : null;
  const heading = doc
    .querySelector("#db-usr-profile .info h1")
    ?.cloneNode(true);
  if (heading instanceof Element) {
    for (const noise of heading.querySelectorAll(
      "#edit_signature,.signature_display,#display,#edi,form,#error,#remarkMod"
    )) {
      noise.remove();
    }
  }
  return {
    ...profile,
    name: profile.name || heading?.textContent?.trim() || "",
    avatarUrl:
      image && ["https:", "http:"].includes(image.protocol) ? image.href : null,
  };
};

type CachedProfile = AccountProfile & { cachedAt: number; sourceHref: string };
type StorageApi = {
  getValue: (key: string, fallback: null) => Promise<unknown>;
  setValue: (key: string, value: CachedProfile | null) => Promise<void>;
};
const storage = () =>
  (globalThis as typeof globalThis & { GM?: StorageApi }).GM;
const cacheKey = (href: string) => `douban-plus:account-avatar:${href}`;
const TTL = 24 * 60 * 60 * 1000;

const memory = new Map<string, CachedProfile>();
const writeCache = async (href: string, value: CachedProfile | null) => {
  if (value) {
    memory.set(href, value);
  } else {
    memory.delete(href);
  }
  try {
    await storage()?.setValue(cacheKey(href), value);
  } catch {
    // Userscript storage may be unavailable for this page.
  }
};

const invalidateAccountAvatar = (profile: AccountProfile): void => {
  for (const [key, entry] of memory) {
    if (entry.href === profile.href && entry.avatarUrl === profile.avatarUrl) {
      void writeCache(key, null);
    }
  }
};

const cachedAvatar = async (href: string) => {
  let entry: Partial<CachedProfile> | null | undefined;
  try {
    entry = storage()
      ? ((await storage()?.getValue(
          cacheKey(href),
          null
        )) as Partial<CachedProfile> | null)
      : memory.get(href);
  } catch {
    entry = memory.get(href);
  }
  if (
    entry?.sourceHref !== href ||
    !entry.href ||
    peopleHref(entry.href) !== entry.href ||
    typeof entry.cachedAt !== "number" ||
    Date.now() - entry.cachedAt >= TTL ||
    typeof entry.avatarUrl !== "string"
  ) {
    return null;
  }
  const result = {
    href: entry.href,
    avatarUrl: entry.avatarUrl,
    name: entry.name ?? "",
  };
  memory.set(href, { ...result, sourceHref: href, cachedAt: entry.cachedAt });
  return result;
};

const remember = async (profile: AccountProfile, source: string) => {
  if (profile.avatarUrl) {
    const sourceHref = source === MINE ? profile.href : source;
    await writeCache(sourceHref, {
      ...profile,
      sourceHref,
      cachedAt: Date.now(),
    });
  }
  return profile;
};

const hasOwnerControls = (doc: Document) =>
  Boolean(
    doc.querySelector(
      '#db-usr-profile a[href*="/settings/"], #db-usr-profile form[action*="edit_signature"]'
    ) ||
    (doc.querySelector('#profile form[action*="edit_intro"]') &&
      doc.querySelector(
        '#profile #intro_disp_act, #profile #intro_display a[href="#"]'
      ))
  );

const resolveAccountProfile = async (
  doc: Document,
  profile: AccountProfile
): Promise<AccountProfile> => {
  try {
    const current = peopleHref(doc.defaultView?.location.pathname ?? "");
    if (current && (current === profile.href || hasOwnerControls(doc))) {
      const own = readHeader(doc, { ...profile, href: current });
      if (own.avatarUrl) {
        return remember(own, profile.href);
      }
    }
    if (profile.href !== MINE) {
      const cached = await cachedAvatar(profile.href);
      if (cached) {
        return { ...cached, name: profile.name || cached.name };
      }
    }
    const response = await gmGetResponse(profile.href);
    const href = peopleHref(response.finalUrl);
    if (!href || response.status !== 200) {
      return profile;
    }
    const page = new DOMParser().parseFromString(
      response.responseText,
      "text/html"
    );
    const expectedId = profile.href === MINE ? undefined : navigationId(doc);
    const responseId = navigationId(page);
    if (expectedId && responseId && expectedId !== responseId) {
      return profile;
    }
    return remember(readHeader(page, { ...profile, href }), profile.href);
  } catch {
    return profile;
  }
};

export { invalidateAccountAvatar, readAccountProfile, resolveAccountProfile };
export type { AccountProfile };
