import { Window } from "happy-dom";

const neutralizeDynamicPseudos = (selector) =>
  selector
    .replaceAll(/::[-\w]+(?:\([^)]*\))?/gu, "")
    .replaceAll(
      /:(?:focus-visible|focus-within|focus|hover|active|visited|link)\b/gu,
      ""
    )
    .trim() || "*";

const parseHostHtmlSources = (sources, state) => {
  for (const source of sources) {
    const window = new Window({
      settings: {
        enableCSSFileLoading: false,
        enableIframePageLoading: false,
      },
    });
    window.document.body.innerHTML = source.text;
    state.hostDocuments.push(window.document);
    state.hostWindows.push(window);
  }
};

const matchesHostDom = (selector, state) => {
  const candidates = [
    ...new Set([selector, neutralizeDynamicPseudos(selector)]),
  ];
  return state.hostDocuments.some((document) =>
    candidates.some((candidate) => {
      try {
        return document.querySelector(candidate) !== null;
      } catch {
        return false;
      }
    })
  );
};

export { matchesHostDom, parseHostHtmlSources };
