import { gmGetResponse } from "@/shared/utils/request";

const IMDB_ORIGIN = "https://www.imdb.com";
const IMDB_REFERER = `${IMDB_ORIGIN}/`;
const REQUEST_TIMEOUT_MS = 12_000;

type ImdbHtmlResult =
  | { html: string; status: "loaded" }
  | {
      reason: "cancelled" | "request-error";
      status: "unavailable";
    };

const fetchImdbHtml = async (
  url: string,
  signal: AbortSignal
): Promise<ImdbHtmlResult> => {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      // eslint-disable-next-line no-await-in-loop -- Keep one bounded request retry sequential.
      const response = await gmGetResponse(url, IMDB_REFERER, {
        signal,
        timeoutMs: REQUEST_TIMEOUT_MS,
      });
      return { html: response.responseText, status: "loaded" };
    } catch (error) {
      const cancelled =
        signal.aborted ||
        (error instanceof DOMException && error.name === "AbortError");
      if (cancelled) {
        return { reason: "cancelled", status: "unavailable" };
      }

      const status =
        error instanceof Error
          ? Number(
              /^HTTP (?<status>\d{3})$/u.exec(error.message)?.groups?.status
            )
          : Number.NaN;
      const transientHttpFailure =
        status === 408 || status === 425 || status >= 500;
      const retryable = !Number.isFinite(status) || transientHttpFailure;
      if (attempt === 0 && retryable) {
        continue;
      }
      return { reason: "request-error", status: "unavailable" };
    }
  }

  return { reason: "request-error", status: "unavailable" };
};

export { fetchImdbHtml };
