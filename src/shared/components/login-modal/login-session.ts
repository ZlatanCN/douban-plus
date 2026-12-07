import { getCk } from "@/shared/utils/request";

const POLL_INTERVAL_MS = 1000;

const readDocumentCk = (doc: Document): string => {
  const raw =
    doc === document
      ? getCk()
      : (doc.cookie.match(/(?:^|;\s*)ck=(?<ck>[^;]+)/u)?.groups?.ck ?? "");
  const unquoted = raw.match(/^"(?<inner>.*)"$/u)?.groups?.inner ?? raw;
  return unquoted.trim();
};

const hasAuthenticatedSession = (doc: Document = document): boolean =>
  readDocumentCk(doc).length > 0;

const watchLoginSession = (
  doc: Document,
  onAuthenticated: () => void
): (() => void) => {
  let stopped = false;
  let notified = false;
  const view = doc.defaultView;
  const initialCk = readDocumentCk(doc);

  const checkSession = () => {
    if (stopped || notified) {
      return;
    }
    const currentCk = readDocumentCk(doc);
    if (currentCk.length > 0 && currentCk !== initialCk) {
      notified = true;
      stop();
      onAuthenticated();
    }
  };

  const handleVisibility = () => {
    if (!doc.hidden) {
      checkSession();
    }
  };

  const timer = globalThis.setInterval(checkSession, POLL_INTERVAL_MS);

  view?.addEventListener("focus", checkSession);
  doc.addEventListener("visibilitychange", handleVisibility);

  const stop = () => {
    if (stopped) {
      return;
    }
    stopped = true;
    globalThis.clearInterval(timer);
    view?.removeEventListener("focus", checkSession);
    doc.removeEventListener("visibilitychange", handleVisibility);
  };

  return stop;
};

export { hasAuthenticatedSession, watchLoginSession };
