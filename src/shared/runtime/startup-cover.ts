const STARTUP_COVER_ID = "atv-page-startup";

// The userscript generator embeds this function before the application entry.
const installStartupCover = (doc: Document, css: string, id: string): void => {
  const style = doc.createElement("style");
  style.id = id;
  style.append(css);

  const observer = new MutationObserver(() => attach());
  const attach = (): void => {
    if (doc.documentElement) {
      (doc.head ?? doc.documentElement).append(style);
      observer.disconnect();
    }
  };
  observer.observe(doc, { childList: true });
  attach();

  // Recover if the browser never reaches the application entry.
  setTimeout(() => {
    observer.disconnect();
    style.remove();
  }, 4000);
};

export { installStartupCover, STARTUP_COVER_ID };
