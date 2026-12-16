import { retryDoubanImage } from "./douban-image-url";

const readImageAspectRatio = (
  view: Window & typeof globalThis,
  src: string,
  timeoutMs: number,
  signal?: AbortSignal
): Promise<number | null> => {
  if (signal?.aborted) {
    return Promise.resolve(null);
  }

  // oxlint-disable-next-line promise/avoid-new -- image events are the browser's geometry API.
  return new Promise((resolve) => {
    const image = new view.Image();
    const settle = (ratio: number | null, cancel = false): void => {
      view.clearTimeout(timer);
      image.removeEventListener("load", onLoad);
      image.removeEventListener("error", onError);
      signal?.removeEventListener("abort", onAbort);
      if (cancel) {
        image.src = "";
      }
      resolve(ratio);
    };
    const onLoad = (): void =>
      settle(
        image.naturalWidth && image.naturalHeight
          ? image.naturalWidth / image.naturalHeight
          : null
      );
    const onError = (): void => {
      if (!retryDoubanImage(image)) {
        settle(null);
      }
    };
    const onAbort = (): void => settle(null, true);
    const timer = view.setTimeout(onAbort, timeoutMs);
    image.addEventListener("load", onLoad, { once: true });
    image.addEventListener("error", onError);
    signal?.addEventListener("abort", onAbort, { once: true });
    image.src = src;
  });
};

export { readImageAspectRatio };
