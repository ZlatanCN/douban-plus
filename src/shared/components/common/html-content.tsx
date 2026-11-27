/* ── Controlled HTML render seam ─────────────────────────────────
 * The single owner of raw external HTML entering the Preact tree.
 *
 * Every string rendered through `HtmlContent` is passed through
 * `sanitizeHtml` first, so callers never need to pre-sanitize and a
 * forgotten sanitize can never reach the DOM. This is the choke point
 * the project's XSS surface funnels through (see ADR-0002: external
 * rich HTML is sanitized before controlled Preact HTML rendering).
 */

import createDOMPurify from "dompurify";
import type { ComponentChildren, HTMLAttributes, Ref } from "preact";

const allowedTags = [
  "a",
  "b",
  "blockquote",
  "br",
  "cite",
  "code",
  "del",
  "div",
  "em",
  "footer",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "img",
  "li",
  "ol",
  "p",
  "pre",
  "q",
  "s",
  "small",
  "span",
  "strong",
  "sub",
  "sup",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tr",
  "u",
  "ul",
];

// Formatting classes recognized by the Douban review renderer.
const reviewClasses = new Set([
  "image-caption",
  "image-caption-wrapper",
  "image-container",
  "image-float-left",
  "image-float-right",
  "image-wrapper",
  "rating-score",
  "rating-star0",
  "rating-star1",
  "rating-star2",
  "spoiler-tip",
  "subject-caption",
  "subject-caption-wrapper",
  "subject-container",
  "subject-cover",
  "subject-info",
  "subject-rating",
  "subject-summary",
  "subject-title",
  "subject-wrapper",
  "title-tail",
]);

const allowedImgAttrs = new Set(["src", "alt", "width", "height"]);
const allowedTableCellAttrs = new Set(["colspan", "rowspan", "scope"]);
const doubanMovieOrigin = "https://movie.douban.com";
const webUrlPrefix = /^(?:https?:\/\/|\/)/iu;

const isReviewImageUrl = (value: string): boolean => {
  if (!webUrlPrefix.test(value)) {
    return false;
  }
  try {
    const url = new URL(value, doubanMovieOrigin);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      (url.origin === doubanMovieOrigin ||
        url.hostname.endsWith(".doubanio.com") ||
        /^img\d*\.douban\.com$/u.test(url.hostname))
    );
  } catch {
    return false;
  }
};

const purifier = createDOMPurify(window);
purifier.addHook("uponSanitizeAttribute", (node, attribute) => {
  const { attrName, attrValue } = attribute;
  const tag = node.localName;
  if (attrName === "class") {
    const classes = attrValue
      .split(/\s+/u)
      .filter((name) => reviewClasses.has(name));
    attribute.attrValue = classes.join(" ");
    attribute.keepAttr = classes.length > 0;
  } else if (tag === "a" && attrName === "href") {
    attribute.keepAttr =
      webUrlPrefix.test(attrValue) || attrValue.startsWith("#");
  } else if (tag === "img" && allowedImgAttrs.has(attrName)) {
    attribute.keepAttr = attrName !== "src" || isReviewImageUrl(attrValue);
  } else {
    attribute.keepAttr =
      (tag === "td" || tag === "th") && allowedTableCellAttrs.has(attrName);
  }
});

const sanitizeHtml = (html: string) =>
  purifier.isSupported
    ? purifier.sanitize(html, {
        ADD_FORBID_CONTENTS: [
          "embed",
          "iframe",
          "link",
          "meta",
          "object",
          "script",
          "style",
        ],
        ALLOWED_ATTR: [
          "class",
          "href",
          ...allowedImgAttrs,
          ...allowedTableCellAttrs,
        ],
        ALLOWED_NAMESPACES: ["http://www.w3.org/1999/xhtml"],
        ALLOWED_TAGS: allowedTags,
        ALLOW_ARIA_ATTR: false,
        ALLOW_DATA_ATTR: false,
        RETURN_TRUSTED_TYPE: true,
      })
    : "";

/**
 * Render boundary for external rich HTML. The `html` prop is always sanitized
 * before injection, so passing raw scraped content is safe. When `html` is
 * absent, `children` render instead (used for trusted, already-built nodes).
 *
 * The raw `dangerouslySetInnerHTML` prop is intentionally dropped from the
 * spread so a caller can never bypass the sanitizer and push unsanitized HTML
 * straight to the DOM through this seam.
 */
const HtmlContent = ({
  children,
  className,
  html,
  dangerouslySetInnerHTML: _dangerouslySetInnerHTML,
  contentRef,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  contentRef?: Ref<HTMLDivElement>;
  html?: string;
  children?: ComponentChildren;
}) => (
  <div
    class={className}
    {...(contentRef ? { ref: contentRef } : {})}
    // Preact passes this value directly to innerHTML, which accepts TrustedHTML
    // even though Preact types the prop as a string.
    // oxlint-disable-next-line react/no-danger
    {...(html
      ? { dangerouslySetInnerHTML: { __html: sanitizeHtml(html) as string } }
      : {})}
    {...rest}
  >
    {html ? null : children}
  </div>
);

export { HtmlContent };
