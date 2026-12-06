const syncDrawerFade = (scroller: HTMLElement, fade: HTMLElement) => {
  fade.toggleAttribute(
    "data-hidden",
    scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 12
  );
};

const observeDrawerFade = (
  scroller: HTMLElement | null,
  list: HTMLElement | null,
  fade: HTMLElement | null
) => {
  if (!(scroller && list && fade)) {
    return;
  }
  const update = () => syncDrawerFade(scroller, fade);
  const Observer = scroller.ownerDocument.defaultView?.ResizeObserver;
  const observer = Observer && new Observer(update);
  observer?.observe(scroller);
  observer?.observe(list);
  scroller.addEventListener("scroll", update, { passive: true });
  update();
  return () => {
    observer?.disconnect();
    scroller.removeEventListener("scroll", update);
  };
};

const observeDrawerPagination = (
  root: HTMLElement | null,
  sentinel: HTMLElement | null,
  onMore: () => void,
  moreButton?: { current: HTMLButtonElement | null }
) => {
  if (!(root && sentinel)) {
    return;
  }
  const doc = root.ownerDocument;
  const Observer = doc.defaultView?.IntersectionObserver;
  if (!Observer) {
    return;
  }
  let watching = true;
  const stop = () => {
    watching = false;
    observer.disconnect();
  };
  const observer = new Observer(
    (entries) => {
      if (
        !watching ||
        (moreButton?.current && doc.activeElement === moreButton.current) ||
        root.closest('[data-phase="closing"]') ||
        !entries.some(({ isIntersecting }) => isIntersecting)
      ) {
        return;
      }
      stop();
      onMore();
    },
    { root, rootMargin: "0px 0px 280px" }
  );
  observer.observe(sentinel);
  return stop;
};

export { observeDrawerFade, observeDrawerPagination, syncDrawerFade };
