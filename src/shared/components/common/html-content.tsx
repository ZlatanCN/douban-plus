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
import { useMemo } from "preact/hooks";

import { retryDoubanImage } from "../../utils/douban-image-url";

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
  "iframe",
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
  "video-player-iframe",
  "video-title",
  "video-wrapper",
]);

const allowedImgAttrs = new Set(["src", "alt", "width", "height"]);
const allowedTableCellAttrs = new Set(["colspan", "rowspan", "scope"]);
const doubanMovieOrigin = "https://movie.douban.com";
const webUrlPrefix = /^(?:https?:\/\/|\/)/iu;
const bilibiliEmbedPaths = new Map<string, string>([
  ["www.bilibili.com", "/blackboard/html5mobileplayer.html"],
  ["player.bilibili.com", "/player.html"],
]);
const bilibiliBvid = /^BV[0-9A-Za-z]+$/u;
const bilibiliDigits = /^\d+$/u;
const bilibiliEmbedParams = [
  "bvid",
  "aid",
  "cid",
  "p",
  "page",
  "t",
  "danmaku",
  "high_quality",
  "as_wide",
] as const;
const videoIframeSandbox =
  "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation";

const normalizeVideoEmbedUrl = (value: string): string | null => {
  const trimmed = value.trim();
  if (!webUrlPrefix.test(trimmed)) {
    return null;
  }
  try {
    const url = new URL(trimmed, doubanMovieOrigin);
    if (
      (url.protocol !== "https:" && url.protocol !== "http:") ||
      url.port ||
      url.username ||
      url.password
    ) {
      return null;
    }
    const embedPath = bilibiliEmbedPaths.get(url.hostname);
    if (!embedPath || url.pathname !== embedPath) {
      return null;
    }
    const bvid = url.searchParams.get("bvid");
    const aid = url.searchParams.get("aid");
    const hasVideoId =
      (bvid !== null && bilibiliBvid.test(bvid)) ||
      (aid !== null && bilibiliDigits.test(aid));
    if (!hasVideoId) {
      return null;
    }
    const normalized = new URL(`https://${url.hostname}${embedPath}`);
    for (const key of bilibiliEmbedParams) {
      const param = url.searchParams.get(key);
      if (param === null || param === "") {
        continue;
      }
      const valid =
        key === "bvid" ? bilibiliBvid.test(param) : bilibiliDigits.test(param);
      if (valid) {
        normalized.searchParams.set(key, param);
      }
    }
    // player.bilibili.com autoplays unless autoplay=0 is set, whereas
    // html5mobileplayer.html treats any autoplay query param (even "0") as truthy.
    if (url.hostname === "player.bilibili.com") {
      normalized.searchParams.set("autoplay", "0");
    }
    return normalized.href;
  } catch {
    return null;
  }
};

const isReviewImageUrl = (value: string): boolean => {
  const trimmed = value.trim();
  if (!webUrlPrefix.test(trimmed)) {
    return false;
  }
  try {
    const url = new URL(trimmed, doubanMovieOrigin);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.port &&
      !url.username &&
      !url.password &&
      (url.origin === doubanMovieOrigin ||
        url.hostname.endsWith(".doubanio.com") ||
        /^img\d*\.douban\.com$/u.test(url.hostname))
    );
  } catch {
    return false;
  }
};

let cachedPurifier: ReturnType<typeof createDOMPurify> | null = null;

const getPurifier = (): ReturnType<typeof createDOMPurify> => {
  if (cachedPurifier) {
    return cachedPurifier;
  }
  const purifier = createDOMPurify(window);
  purifier.addHook("uponSanitizeElement", (node, data) => {
    if (data.tagName !== "iframe" || !("getAttribute" in node)) {
      return;
    }
    const frame = node as Element;
    if (!normalizeVideoEmbedUrl(frame.getAttribute("src") ?? "")) {
      frame.remove();
      return;
    }
    frame.textContent = "";
  });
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
    } else if (tag === "iframe" && attrName === "src") {
      const embedUrl = normalizeVideoEmbedUrl(attrValue);
      if (embedUrl) {
        attribute.attrValue = embedUrl;
        attribute.keepAttr = true;
      } else {
        attribute.keepAttr = false;
      }
    } else {
      attribute.keepAttr =
        (tag === "td" || tag === "th") && allowedTableCellAttrs.has(attrName);
    }
  });
  purifier.addHook("afterSanitizeAttributes", (node) => {
    if (node.localName !== "iframe") {
      return;
    }
    const embedUrl = normalizeVideoEmbedUrl(node.getAttribute("src") ?? "");
    if (!embedUrl) {
      node.remove();
      return;
    }
    node.setAttribute("src", embedUrl);
    node.setAttribute("sandbox", videoIframeSandbox);
    node.setAttribute("allow", "fullscreen");
    node.setAttribute("allowfullscreen", "");
    node.setAttribute("loading", "lazy");
    node.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    node.setAttribute("title", "哔哩哔哩视频播放器");
  });
  cachedPurifier = purifier;
  return purifier;
};

const sanitizeHtml = (html: string) => {
  const purifier = getPurifier();
  return purifier.isSupported
    ? purifier.sanitize(html, {
        ADD_FORBID_CONTENTS: [
          "embed",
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
};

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
  onErrorCapture,
  ...rest
}: HTMLAttributes<HTMLDivElement> & {
  contentRef?: Ref<HTMLDivElement>;
  html?: string;
  children?: ComponentChildren;
}) => {
  const sanitized = useMemo(
    () => (html ? (sanitizeHtml(html) as string) : null),
    [html]
  );

  return (
    <div
      class={className}
      {...(contentRef ? { ref: contentRef } : {})}
      // Preact passes this value directly to innerHTML, which accepts TrustedHTML
      // even though Preact types the prop as a string.
      // oxlint-disable-next-line react/no-danger
      {...(sanitized === null
        ? {}
        : { dangerouslySetInnerHTML: { __html: sanitized } })}
      {...rest}
      onErrorCapture={(event) => {
        if (html && event.target instanceof HTMLImageElement) {
          retryDoubanImage(event.target);
        }
        onErrorCapture?.(event);
      }}
    >
      {html ? null : children}
    </div>
  );
};

export { HtmlContent, isReviewImageUrl, normalizeVideoEmbedUrl };
