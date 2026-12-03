import { GM_xmlhttpRequest } from "$";

const DEFAULT_TIMEOUT_MS = 15_000;

const getXhr = () => {
  const g = GM_xmlhttpRequest;
  if (!g) {
    throw new Error("[DOUBAN-PLUS] GM_xmlhttpRequest unavailable");
  }
  return g;
};

// The script manager did not return a response that confirms whether a write ran.
class GmResponseUnavailableError extends Error {
  override readonly name = "GmResponseUnavailableError";
}

type GmResponse = {
  responseText: string;
  status: number;
  finalUrl: string;
};

type GmRequestOptions = {
  acceptErrorStatus?: boolean;
  signal?: AbortSignal;
  timeoutMs?: number;
};

const gmRequest = (
  method: "GET" | "POST",
  url: string,
  referer?: string,
  extraHeaders?: Record<string, string>,
  data?: string | FormData,
  options: GmRequestOptions = {}
): Promise<GmResponse> => {
  const {
    acceptErrorStatus = false,
    signal,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = options;
  if (signal?.aborted) {
    return Promise.reject(new DOMException("Request aborted", "AbortError"));
  }

  // oxlint-disable-next-line promise/avoid-new
  return new Promise((resolve, reject) => {
    let settled = false;
    let abortRequested = false;
    let request: { abort?: () => void } | undefined;

    const cancelTransport = (): void => {
      try {
        request?.abort?.();
      } catch {
        // The local promise is already cancelled even if the manager throws.
      }
    };
    const abort = (): void => {
      if (settled) {
        return;
      }
      abortRequested = true;
      rejectOnce(new DOMException("Request aborted", "AbortError"));
      cancelTransport();
    };

    const resolveOnce = (response: GmResponse): void => {
      if (settled) {
        return;
      }
      settled = true;
      signal?.removeEventListener("abort", abort);
      resolve(response);
    };

    const rejectOnce = (error: Error): void => {
      if (settled) {
        return;
      }
      settled = true;
      signal?.removeEventListener("abort", abort);
      reject(error);
    };

    signal?.addEventListener("abort", abort, { once: true });
    try {
      request = getXhr()({
        ...(data === undefined ? {} : { data }),
        headers: {
          ...(data instanceof FormData
            ? {}
            : { "Content-Type": "application/x-www-form-urlencoded" }),
          ...(referer ? { Referer: referer } : {}),
          ...extraHeaders,
        },
        method,
        onabort: () =>
          rejectOnce(new DOMException("Request aborted", "AbortError")),
        onerror: () =>
          rejectOnce(
            new GmResponseUnavailableError("GM_xmlhttpRequest failed")
          ),
        onload: (response) => {
          if (
            response.status === 0 ||
            response.status === 408 ||
            (!acceptErrorStatus && response.status >= 500)
          ) {
            rejectOnce(
              new GmResponseUnavailableError(`HTTP ${response.status}`)
            );
            return;
          }
          if (
            !acceptErrorStatus &&
            (response.status < 200 || response.status >= 400)
          ) {
            rejectOnce(new Error(`HTTP ${response.status}`));
            return;
          }
          resolveOnce({
            finalUrl: response.finalUrl || url,
            responseText: response.responseText,
            status: response.status,
          });
        },
        ontimeout: () =>
          rejectOnce(new GmResponseUnavailableError("GM request timed out")),
        timeout: timeoutMs,
        url,
      }) as { abort?: () => void };
      if (abortRequested) {
        cancelTransport();
      }
    } catch (error) {
      rejectOnce(
        error instanceof Error ? error : new Error("GM request failed")
      );
    }
  });
};

const gmPost = async (
  url: string,
  body: string,
  referer?: string,
  extraHeaders?: Record<string, string>,
  options?: GmRequestOptions
): Promise<string> => {
  const response = await gmRequest(
    "POST",
    url,
    referer,
    extraHeaders,
    body,
    options
  );
  return response.responseText;
};

const gmGet = async (url: string, referer?: string): Promise<string> => {
  const response = await gmRequest("GET", url, referer);
  return response.responseText;
};

const gmGetResponse = (
  url: string,
  referer?: string,
  options?: GmRequestOptions
): Promise<GmResponse> =>
  gmRequest("GET", url, referer, undefined, undefined, options);

const getCk = (): string =>
  (document.cookie.match(/\bck=(?<ck>[^;]+)/u) || [])[1] || "";

const gmPostResponse = (
  url: string,
  body: string | FormData,
  referer?: string,
  headers?: Record<string, string>,
  options?: GmRequestOptions
): Promise<GmResponse> =>
  gmRequest("POST", url, referer, headers, body, options);

export {
  getCk,
  gmGet,
  gmGetResponse,
  gmPost,
  gmPostResponse,
  GmResponseUnavailableError,
};
