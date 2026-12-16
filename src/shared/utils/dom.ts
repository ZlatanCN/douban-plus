/* ── DOM Query Helpers ────────────────────────────────── */

/** No-op default for optional callbacks. */
const noop = (): undefined => undefined;

const $ = <T extends Element = Element>(
  selector: string,
  ctx?: ParentNode
): T | null => (ctx ?? document).querySelector<T>(selector);

const $$ = <T extends Element = Element>(
  selector: string,
  ctx?: ParentNode
): T[] => [...(ctx ?? document).querySelectorAll<T>(selector)];

const safeText = (el?: Node | null): string =>
  el ? (el.textContent ?? "").trim() : "";

const parseHtml = (html: string): Document =>
  new DOMParser().parseFromString(html, "text/html");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isDoubanLoginUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (
      url.origin === "https://accounts.douban.com" &&
      /^\/passport\/login\/?$/u.test(url.pathname)
    );
  } catch {
    return false;
  }
};

const hasDoubanLoginForm = (doc: Document, base: string): boolean =>
  [...doc.forms].some((form) => {
    const action = form.getAttribute("action");
    if (!action) {
      return false;
    }
    try {
      return isDoubanLoginUrl(new URL(action, base).href);
    } catch {
      return false;
    }
  });

/* ── Exports ─────────────────────────────────────────── */

export {
  $,
  $$,
  hasDoubanLoginForm,
  isDoubanLoginUrl,
  isRecord,
  noop,
  parseHtml,
  safeText,
};
