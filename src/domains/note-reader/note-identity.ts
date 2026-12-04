const DOUBAN_MAIN_ORIGIN = "https://www.douban.com";
const NOTE_PATH_RE = /^\/note\/(?<id>\d+)\/?$/u;

const extractNoteId = (href: string, baseHref?: string): string | null => {
  const url = URL.parse(href, baseHref ?? `${DOUBAN_MAIN_ORIGIN}/`);
  if (!url || url.origin !== DOUBAN_MAIN_ORIGIN) {
    return null;
  }
  return url.pathname.match(NOTE_PATH_RE)?.groups?.id ?? null;
};

const canonicalNoteUrl = (id: string): string =>
  `${DOUBAN_MAIN_ORIGIN}/note/${id}/`;

const isPlainPrimaryClick = (event: MouseEvent): boolean =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey;

export { canonicalNoteUrl, extractNoteId, isPlainPrimaryClick };
