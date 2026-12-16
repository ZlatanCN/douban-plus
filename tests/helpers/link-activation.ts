const activateLink = (
  link: HTMLAnchorElement,
  options: MouseEventInit = {}
): boolean | undefined => {
  let prevented: boolean | undefined;
  link.addEventListener(
    "click",
    (event) => {
      prevented = event.defaultPrevented;
      event.preventDefault();
    },
    { once: true }
  );
  // Enter on a focused anchor produces a primary click with detail 0.
  link.dispatchEvent(
    new MouseEvent("click", { bubbles: true, cancelable: true, ...options })
  );
  return prevented;
};

export { activateLink };
