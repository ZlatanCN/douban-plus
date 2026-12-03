import { $$, safeText } from "@/shared/utils/dom";

import type {
  PeopleBioPart,
  PeopleCreateEntry,
  PeopleFollowGroup,
  PeopleIdentity,
  PeoplePerspective,
} from "../domain";
import {
  buildBioLinesFromText,
  isDoubanDefaultCover,
  toSafeHttpUrl,
  unwrapDoubanLink2,
} from "../domain";

const PLACEHOLDER_SIGNATURE_PATTERN = /\(\s*添加签名档\s*\)|添加签名档/gu;
const EDIT_LINK_PARENS_PATTERN = /\(\s*$/u;
const CLOSING_PAREN_PATTERN = /^\s*\)/u;
const SELF_INTRO_PLACEHOLDER_LABELS = new Set(["添加自我介绍", "编辑"]);

const textWithLineBreaks = (el: Element | null | undefined): string => {
  if (!el) {
    return "";
  }
  const parts: string[] = [];
  const walk = (node: Node): void => {
    if (node.nodeType === 3) {
      parts.push(node.textContent ?? "");
      return;
    }
    if (node.nodeType !== 1) {
      return;
    }
    const childEl = node as Element;
    if (childEl.localName === "br") {
      parts.push("\n");
      return;
    }
    const isBlock = childEl.localName === "p" || childEl.localName === "div";
    if (isBlock) {
      parts.push("\n");
    }
    for (const child of childEl.childNodes) {
      walk(child);
    }
    if (isBlock) {
      parts.push("\n");
    }
  };
  walk(el);
  return parts.join("").trim();
};

const normalizeAvatar = (
  src: string | null | undefined,
  baseHref: string
): string | null => {
  const safeSrc = toSafeHttpUrl(src, baseHref);
  if (!safeSrc || isDoubanDefaultCover(safeSrc)) {
    return null;
  }
  return safeSrc;
};

const extractDisplayName = (headerEl: Element): string => {
  const heading = headerEl.querySelector(".info h1");
  if (!heading) {
    return "";
  }
  const clone = heading.cloneNode(true) as Element;
  for (const noise of clone.querySelectorAll(
    "#edit_signature, .signature_display, #display, #edi, form, #error, #remarkMod"
  )) {
    noise.remove();
  }
  return safeText(clone).replaceAll(/\s+/gu, " ").trim();
};

const extractSignature = (headerEl: Element): string | null => {
  const raw = safeText(
    headerEl.querySelector(".info h1 #display") ??
      headerEl.querySelector(".info h1 .signature_display")
  );
  const cleaned = raw.replaceAll(PLACEHOLDER_SIGNATURE_PATTERN, "").trim();
  return cleaned || null;
};

const extractFormOrLinkId = (doc: Document, profileEl: Element): string => {
  const formAction = doc
    .querySelector<HTMLFormElement>(
      'form[action*="/people/"], form[action*="/j/people/"]'
    )
    ?.getAttribute("action");
  const fromForm = formAction?.match(/\/people\/(?<id>\d+)\//u)?.groups?.id;
  if (fromForm) {
    return fromForm;
  }

  const doumailHref = profileEl
    .querySelector<HTMLAnchorElement>('a[href*="doumail/write?to="]')
    ?.getAttribute("href");
  return doumailHref?.match(/to=(?<id>\d+)/u)?.groups?.id ?? "";
};

const extractIdAndSlug = (
  doc: Document,
  profileEl: Element
): { id: string; slug: string | null } => {
  const infoText = textWithLineBreaks(
    profileEl.querySelector(".user-info .pl")
  );
  const idWithSlugMatch = infoText.match(
    /(?<id>\d+)\s*\((?<slug>[A-Za-z0-9_.-]+)\)/u
  );
  if (idWithSlugMatch?.groups?.id) {
    return {
      id: idWithSlugMatch.groups.id,
      slug: idWithSlugMatch.groups.slug ?? null,
    };
  }

  const pathSegment =
    doc.defaultView?.location.pathname.match(/^\/people\/(?<seg>[^/]+)\/?$/u)
      ?.groups?.seg ?? "";
  const numericId =
    infoText.match(/(?:^|\s)(?<id>\d{4,})(?:\s|$)/mu)?.groups?.id ??
    extractFormOrLinkId(doc, profileEl);
  const resolvedId =
    numericId || (/^\d+$/u.test(pathSegment) ? pathSegment : "");

  const isCustomSlug =
    Boolean(pathSegment) &&
    !/^\d+$/u.test(pathSegment) &&
    pathSegment !== resolvedId;

  return {
    id: resolvedId || pathSegment,
    slug: isCustomSlug ? pathSegment : null,
  };
};

const isSelfEditAnchor = (el: Element): boolean => {
  if (el.localName !== "a") {
    return false;
  }
  const label = safeText(el);
  if (!SELF_INTRO_PLACEHOLDER_LABELS.has(label)) {
    return false;
  }
  const href = el.getAttribute("href")?.trim() ?? "";
  return !href || href.startsWith("#") || toSafeHttpUrl(href) === null;
};

const pushBioText = (line: PeopleBioPart[], text: string): void => {
  if (!text) {
    return;
  }
  const previous = line.at(-1);
  if (previous?.type === "text") {
    previous.text += text;
  } else {
    line.push({ text, type: "text" });
  }
};

const trimBioLine = (line: PeopleBioPart[]): PeopleBioPart[] => {
  const normalized = [...line];
  const [first] = normalized;
  if (first?.type === "text") {
    first.text = first.text.trimStart();
    if (!first.text) {
      normalized.shift();
    }
  }
  const last = normalized.at(-1);
  if (last?.type === "text") {
    last.text = last.text.trimEnd();
    if (!last.text) {
      normalized.pop();
    }
  }
  return normalized;
};

const collectBioLines = (root: Node, baseHref: string): PeopleBioPart[][] => {
  const lines: PeopleBioPart[][] = [[]];
  let skipNextClosingParen = false;

  const currentLine = (): PeopleBioPart[] => {
    let last = lines.at(-1);
    if (!last) {
      last = [];
      lines.push(last);
    }
    return last;
  };

  const pushTextChunk = (raw: string): void => {
    const segments = raw.split(/\r?\n/u);
    for (let index = 0; index < segments.length; index += 1) {
      if (index > 0) {
        lines.push([]);
      }
      pushBioText(currentLine(), segments[index] ?? "");
    }
  };

  const walk = (node: Node): void => {
    if (node.nodeType === 3) {
      let text = node.textContent ?? "";
      if (skipNextClosingParen) {
        text = text.replace(CLOSING_PAREN_PATTERN, "");
        skipNextClosingParen = false;
      }
      pushTextChunk(text);
      return;
    }

    if (node.nodeType !== 1) {
      return;
    }

    const el = node as Element;
    if (el.localName === "br") {
      lines.push([]);
      return;
    }

    if (isSelfEditAnchor(el)) {
      const last = currentLine().at(-1);
      if (last?.type === "text") {
        last.text = last.text.replace(EDIT_LINK_PARENS_PATTERN, "");
      }
      skipNextClosingParen = true;
      return;
    }

    if (el.localName === "a") {
      const label = safeText(el);
      const href = unwrapDoubanLink2(el.getAttribute("href") ?? "", baseHref);
      if (href && label) {
        currentLine().push({ href, text: label, type: "link" });
      } else {
        pushTextChunk(label);
      }
      return;
    }

    const isBlock = el.localName === "p" || el.localName === "div";
    if (isBlock && currentLine().length > 0) {
      lines.push([]);
    }
    for (const child of el.childNodes) {
      walk(child);
    }
    if (isBlock && currentLine().length > 0) {
      lines.push([]);
    }
  };

  for (const child of root.childNodes) {
    walk(child);
  }

  return lines.map(trimBioLine).filter((line) => line.length > 0);
};

const extractBio = (
  doc: Document,
  profileEl: Element
): { bioParagraphs: PeopleBioPart[][]; bioText: string } => {
  const display = profileEl.querySelector("#intro_display");
  if (display) {
    const bioParagraphs = collectBioLines(display, doc.baseURI);
    const bioText = bioParagraphs
      .map((line) => line.map((part) => part.text).join(""))
      .join("\n");
    if (bioText) {
      return { bioParagraphs, bioText };
    }
  }

  const textarea = profileEl.querySelector<HTMLTextAreaElement>(
    'form[action*="edit_intro"] textarea[name="intro"]'
  );
  const raw = textarea?.value.trim() ?? "";
  if (!raw) {
    return { bioParagraphs: [], bioText: "" };
  }
  const bioParagraphs = buildBioLinesFromText(raw);
  return {
    bioParagraphs,
    bioText: bioParagraphs
      .map((line) => line.map((part) => part.text).join(""))
      .join("\n"),
  };
};

const isDoubanLocationHref = (
  rawHref: string | null | undefined,
  baseHref: string
): string | null => {
  const safeHref = toSafeHttpUrl(rawHref, baseHref);
  if (!safeHref) {
    return null;
  }
  const { hostname } = new URL(safeHref);
  return hostname === "douban.com" || hostname.endsWith(".douban.com")
    ? safeHref
    : null;
};

const extractMetadataLines = (profileEl: Element, baseHref: string) => {
  const userInfo = profileEl.querySelector(".user-info");
  const plText = textWithLineBreaks(userInfo?.querySelector(".pl"));
  const joinMatch = plText.match(/(?<date>\d{4}-\d{2}-\d{2})\s*加入/u);
  const ipMatch = plText.match(/IP属地[：:]\s*(?<ip>[^\s\n]+)/u);

  let locationLink: HTMLAnchorElement | null = null;
  let locationHref: string | null = null;
  for (const anchor of $$<HTMLAnchorElement>(
    "a[href]",
    userInfo ?? undefined
  )) {
    const resolved = isDoubanLocationHref(
      anchor.getAttribute("href"),
      baseHref
    );
    if (resolved) {
      locationLink = anchor;
      locationHref = resolved;
      break;
    }
  }
  const rawUserInfoText = textWithLineBreaks(userInfo);
  const locationMatch = rawUserInfoText.match(/常居[：:]\s*(?<loc>[^\s\n]+)/u);

  return {
    ipLocation: ipMatch?.groups?.ip?.trim() ?? null,
    joinDate: joinMatch?.groups?.date ?? null,
    location:
      (locationLink ? safeText(locationLink) : null) ||
      locationMatch?.groups?.loc?.trim() ||
      null,
    locationHref,
  };
};

const extractCreateEntries = (doc: Document): PeopleCreateEntry[] => {
  const candidates: {
    fallbackHref: string;
    label: string;
    selector: string;
  }[] = [
    {
      fallbackHref: "https://www.douban.com/note/create",
      label: "写日记",
      selector: '#note a[href*="/note/create"]',
    },
    {
      fallbackHref: "https://www.douban.com/photos/album/add",
      label: "发照片 / 相册",
      selector:
        '#photo a[href*="/photos/album/upload"], #photo a[href*="/photos/album/add"]',
    },
    {
      fallbackHref: "https://www.douban.com/doulist/new",
      label: "创建豆列",
      selector: '#doulist a[href*="/doulist/new"]',
    },
  ];
  return candidates.map(({ fallbackHref, label, selector }) => {
    const link = doc.querySelector<HTMLAnchorElement>(selector);
    const href =
      toSafeHttpUrl(link?.getAttribute("href"), doc.baseURI) ?? fallbackHref;
    return { href, label };
  });
};

const parseLinkCount = (
  link: HTMLAnchorElement | null,
  baseHref: string
): { count: number | null; href: string | null } => {
  const numText = safeText(link).match(/(?<num>[\d,]+)/u)?.groups?.num;
  const parsed = numText ? Number(numText.replaceAll(",", "")) : Number.NaN;
  return {
    count: Number.isFinite(parsed) ? parsed : null,
    href: toSafeHttpUrl(link?.getAttribute("href"), baseHref),
  };
};

const extractFollowStats = (doc: Document) => {
  const followers = parseLinkCount(
    doc.querySelector<HTMLAnchorElement>('a[href*="rev_contacts"]'),
    doc.baseURI
  );
  const following = parseLinkCount(
    doc.querySelector<HTMLAnchorElement>('#friend a[href*="contacts"]'),
    doc.baseURI
  );

  return {
    followersCount: followers.count,
    followersHref: followers.href,
    followingCount: following.count,
    followingHref: following.href,
  };
};

const parseFollowGroups = (root: ParentNode | null): PeopleFollowGroup[] => {
  if (!root) {
    return [];
  }
  const groups: PeopleFollowGroup[] = [];
  for (const item of root.querySelectorAll(".set-group-list li")) {
    if (
      item.classList.contains("last") ||
      item.classList.contains("create-new")
    ) {
      continue;
    }
    const checkbox = item.querySelector<HTMLInputElement>(
      'input[type="checkbox"]'
    );
    if (!checkbox) {
      continue;
    }
    const id = checkbox.value.trim();
    const label = item.querySelector("label");
    const name = safeText(label ?? item);
    if (!id || !name) {
      continue;
    }
    groups.push({
      checked: checkbox.checked,
      id,
      name,
    });
  }
  return groups;
};

const extractActionFlags = (profileEl: Element, baseHref: string) => {
  const userOpt = profileEl.querySelector(".user-opt");
  const followOptText = safeText(userOpt);
  return {
    doumailHref: toSafeHttpUrl(
      profileEl
        .querySelector<HTMLAnchorElement>('a[href*="/doumail/write"]')
        ?.getAttribute("href"),
      baseHref
    ),
    followGroups: parseFollowGroups(userOpt),
    isBlocked:
      followOptText.includes("已拉黑") ||
      followOptText.includes("移出黑名单") ||
      Boolean(profileEl.querySelector(".a_unban")),
    isFollowing:
      followOptText.includes("已关注") ||
      Boolean(profileEl.querySelector(".a_remove_contact")),
    unbanHref: toSafeHttpUrl(
      profileEl
        .querySelector<HTMLAnchorElement>(".user-opt a.a_unban[href]")
        ?.getAttribute("href"),
      baseHref
    ),
  };
};

const buildReportHref = (
  doc: Document,
  id: string,
  slug: string | null
): string => {
  const segment = slug || id;
  const canonicalProfileUrl = segment
    ? `https://www.douban.com/people/${encodeURIComponent(segment)}/`
    : (toSafeHttpUrl(
        doc.defaultView?.location.href,
        "https://www.douban.com/"
      ) ?? "https://www.douban.com/");
  return `https://www.douban.com/misc/audit_report?url=${encodeURIComponent(canonicalProfileUrl)}&type=account`;
};

const extractIdentity = (
  doc: Document,
  headerEl: Element,
  profileEl: Element
): PeopleIdentity | null => {
  const name = extractDisplayName(headerEl);
  if (!name) {
    return null;
  }

  const { id, slug } = extractIdAndSlug(doc, profileEl);
  const signatureForm = headerEl.querySelector<HTMLFormElement>(
    'form[action*="edit_signature"]'
  );
  const introForm = profileEl.querySelector<HTMLFormElement>(
    'form[action*="edit_intro"]'
  );
  const introEditTrigger = profileEl.querySelector(
    '#intro_disp_act, #intro_display a[href="#"]'
  );
  const settingsLink = headerEl.querySelector<HTMLAnchorElement>(
    'a[href*="/settings/"]'
  );
  // Douban renders a hidden form[action*="edit_intro"] even on visitor pages;
  // require explicit self navigation or edit controls instead of the hidden form alone.
  const perspective: PeoplePerspective =
    signatureForm || settingsLink || (introForm && introEditTrigger)
      ? "self"
      : "stranger";

  const avatarImg =
    profileEl.querySelector<HTMLImageElement>("img.userface") ??
    headerEl.querySelector<HTMLImageElement>(".pic img");
  const { bioParagraphs, bioText } = extractBio(doc, profileEl);

  return {
    avatar: normalizeAvatar(avatarImg?.getAttribute("src"), doc.baseURI),
    bioEditAction:
      perspective === "self"
        ? (introForm?.getAttribute("action") ?? null)
        : null,
    bioParagraphs,
    bioText,
    ck:
      doc.querySelector<HTMLInputElement>('input[name="ck"]')?.value.trim() ||
      null,
    createEntries: perspective === "self" ? extractCreateEntries(doc) : [],
    ...extractActionFlags(profileEl, doc.baseURI),
    ...extractFollowStats(doc),
    id,
    ...extractMetadataLines(profileEl, doc.baseURI),
    name,
    perspective,
    reportHref: buildReportHref(doc, id, slug),
    settingsHref: toSafeHttpUrl(
      settingsLink?.getAttribute("href"),
      doc.baseURI
    ),
    signature: extractSignature(headerEl),
    signatureEditAction: signatureForm?.getAttribute("action") ?? null,
    slug,
  };
};

export { extractIdentity, parseFollowGroups };
