import type { PageMount } from "./page-mount";
import { STARTUP_COVER_ID } from "./startup-cover";

const waitForDocument = (doc: Document): Promise<void> => {
  if (doc.readyState !== "loading") {
    return Promise.resolve();
  }
  // oxlint-disable-next-line promise/avoid-new -- DOM readiness is exposed as an event.
  return new Promise((resolve) => {
    doc.addEventListener("DOMContentLoaded", () => resolve(), { once: true });
  });
};

const startEnhancedPage = async (
  doc: Document,
  mount: PageMount["mount"],
  prepare: () => Promise<unknown>
): Promise<void> => {
  try {
    await Promise.all([waitForDocument(doc), prepare()]);
    await mount(doc);
  } finally {
    doc.querySelector(`#${STARTUP_COVER_ID}`)?.remove();
  }
};

export { startEnhancedPage };
