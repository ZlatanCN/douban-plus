/* ── Image URL Upgrade Helpers ────────────────────────── */

/**
 * Idempotently URI-encode a URL without double-encoding existing %XX escapes.
 */
const safeEncodeUri = (raw: string): string =>
  raw.replaceAll(/(?<esc>%[0-9A-Fa-f]{2})|[^%]+|%/gu, (segment, esc) =>
    esc ? segment : encodeURI(segment)
  );

/**
 * Upgrade poster CDN URL from standard to HD.
 * Replaces "s_ratio_poster" with "l_ratio_poster".
 */
const upgradePoster = (url?: string | null): string | null => {
  if (!url) {
    return null;
  }
  return safeEncodeUri(
    url
      .replace("/s_ratio_poster/", "/l_ratio_poster/")
      .replace("s_ratio_poster", "l_ratio_poster")
  );
};

/**
 * Upgrade photo CDN URL from standard to HD.
 * Replaces "/sqxs/" → "/large/" and "/m/" → "/l/".
 */
const upgradePhoto = (url?: string | null): string | null => {
  if (!url) {
    return null;
  }
  return safeEncodeUri(url.replace("/sqxs/", "/large/").replace("/m/", "/l/"));
};

/**
 * Replace Douban's square crop with a proportion-preserving rail thumbnail.
 */
const thumbnailPhoto = (url?: string | null): string | null => {
  if (!url) {
    return null;
  }

  return safeEncodeUri(url.replace("/sqxs/", "/photo/"));
};

/* ── Exports ─────────────────────────────────────────── */

export { thumbnailPhoto, upgradePhoto, upgradePoster };
