import { $$, safeText } from "@/shared/utils/dom";

import type {
  SubjectPhotoGroup,
  SubjectPhotoPreview,
  SubjectAllPhotosPageData,
} from "../domain";

const titleFromHeading = (heading: string): string =>
  heading.replace(/\s*的?全部图片\s*$/u, "").trim();

const labelFromHeading = (heading: string): string =>
  heading
    .replace(/\s*\(?\s*共\s*[\d,]+\s*张\s*\)?\s*$/u, "")
    .split("·", 1)[0]
    ?.trim() ?? "";

const countFromHeading = (heading: string): number | null => {
  const count = heading.match(/共\s*(?<count>[\d,]+)\s*张/u)?.groups?.count;
  if (!count) {
    return null;
  }

  const parsed = Number(count.replaceAll(",", ""));
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : null;
};

const absoluteUrl = (value: string | null, pageHref: string): string => {
  if (!value) {
    return "";
  }
  try {
    return new URL(value, pageHref).href;
  } catch {
    return "";
  }
};

const photoPreviewsFromGroup = (
  group: Element,
  pageHref: string
): SubjectPhotoPreview[] =>
  $$<HTMLAnchorElement>(
    "ul.pic-col5 > li:not(.more-pics) > a[href]",
    group
  ).flatMap((link) => {
    const image = link.querySelector<HTMLImageElement>("img[src]");
    const href = absoluteUrl(link.getAttribute("href"), pageHref);
    const src = absoluteUrl(
      image?.currentSrc || image?.getAttribute("src") || null,
      pageHref
    );
    return href && src ? [{ href, src }] : [];
  });

const extractGroup = (
  group: Element,
  pageHref: string
): SubjectPhotoGroup | null => {
  const heading = group.querySelector("h2");
  const allHref = absoluteUrl(
    heading?.querySelector("a[href]")?.getAttribute("href") ?? null,
    pageHref
  );
  if (!heading || !allHref) {
    return null;
  }

  const headingText = safeText(heading);
  const label = labelFromHeading(headingText);
  const count = countFromHeading(headingText);
  const photos = photoPreviewsFromGroup(group, pageHref);
  if (!label || count === null || photos.length === 0) {
    return null;
  }

  return { allHref, count, label, photos };
};

const isSubjectHomeHref = (href: string): boolean => {
  try {
    return new URL(href).pathname.match(/^\/subject\/\d+\/?$/u) !== null;
  } catch {
    return false;
  }
};

const extractSubjectAllPhotosPage = (
  doc: Document,
  pageHref = doc.baseURI
): SubjectAllPhotosPageData | null => {
  const title = titleFromHeading(safeText(doc.querySelector("#content h1")));
  const asideLinks = $$<HTMLAnchorElement>(".aside a[href]", doc);
  const subjectHref = asideLinks
    .map((link) => absoluteUrl(link.getAttribute("href"), pageHref))
    .find(isSubjectHomeHref);
  const uploadLink = asideLinks.find((link) =>
    /上传(?:剧照|海报|壁纸)/u.test(safeText(link))
  );
  const uploadHref = absoluteUrl(
    uploadLink?.getAttribute("href") ?? null,
    pageHref
  );
  const groups = $$<HTMLElement>(".article > .mod", doc).flatMap((group) => {
    const extracted = extractGroup(group, pageHref);
    return extracted ? [extracted] : [];
  });

  if (!title || !subjectHref || groups.length === 0) {
    return null;
  }

  return { groups, subjectHref, title, uploadHref: uploadHref || null };
};

export { extractSubjectAllPhotosPage };
