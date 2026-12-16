import {
  gmGetResponse,
  GmResponseUnavailableError,
} from "@/shared/utils/request";

const retryDelay = async (signal: AbortSignal): Promise<void> => {
  signal.throwIfAborted();
  const { promise, resolve } = Promise.withResolvers<null>();
  const cancel = () => resolve(null);
  const timer = setTimeout(cancel, 150 + Math.random() * 100);
  signal.addEventListener("abort", cancel, { once: true });
  await promise;
  clearTimeout(timer);
  signal.removeEventListener("abort", cancel);
  signal.throwIfAborted();
};

const requestRatingResponse: typeof gmGetResponse = async (
  url,
  referer,
  options
) => {
  try {
    return await gmGetResponse(url, referer, options);
  } catch (error) {
    const signal = options?.signal;
    if (!(error instanceof GmResponseUnavailableError) || !signal) {
      throw error;
    }
    await retryDelay(signal);
    return gmGetResponse(url, referer, options);
  }
};

export { requestRatingResponse };
