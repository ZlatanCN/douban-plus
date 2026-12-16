const focusableSelector = [
  "button:not([disabled])",
  "iframe",
  "a[href]",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])",
].join(", ");

const focusableElements = (root: HTMLElement): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(focusableSelector)].filter(
    (node) =>
      node.tabIndex >= 0 &&
      !node.matches(":disabled, input[type=hidden]") &&
      !node.closest("[inert], [hidden]") &&
      node.getAttribute("aria-hidden") !== "true"
  );

const trapFocus = (
  event: KeyboardEvent,
  root: HTMLElement,
  fallback: HTMLElement
): void => {
  if (event.key !== "Tab") {
    return;
  }

  const focusable = focusableElements(root);
  if (!focusable.length) {
    event.preventDefault();
    fallback.focus();
    return;
  }

  const [first] = focusable;
  if (!first) {
    return;
  }
  const last = focusable.at(-1);
  const active = root.ownerDocument.activeElement;

  if (!root.contains(active)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
    return;
  }

  if (event.shiftKey && active === first) {
    event.preventDefault();
    last?.focus();
    return;
  }

  if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
};

export { trapFocus };
