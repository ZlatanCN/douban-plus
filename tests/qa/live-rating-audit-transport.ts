import { responseIsRestricted } from "./live-rating-audit-classification";
import type { NetworkObservation } from "./live-rating-audit-types";

type GmRequest = {
  data?: string;
  headers?: Record<string, string>;
  method?: string;
  onabort?: () => void;
  onerror?: () => void;
  onload: (response: {
    finalUrl: string;
    responseText: string;
    status: number;
  }) => void;
  ontimeout?: () => void;
  timeout?: number;
  url: string;
};

const createSampleTransport = () => {
  const observations: NetworkObservation[] = [];
  const pending = new Set<() => void>();
  let closed = false;

  const request = (options: GmRequest) => {
    if (closed) {
      queueMicrotask(() => options.onerror?.());
      return;
    }

    const controller = new AbortController();
    const finish = (): boolean => {
      clearTimeout(timer);
      return pending.delete(abort);
    };
    const abort = () => {
      if (finish()) {
        controller.abort();
        options.onabort?.();
      }
    };
    const recordFailure = () => {
      observations.push({
        finalUrl: options.url,
        requestUrl: options.url,
        restricted: true,
        status: null,
      });
    };
    const timer = setTimeout(() => {
      if (finish()) {
        controller.abort();
        recordFailure();
        options.ontimeout?.();
      }
    }, options.timeout ?? 15_000);
    pending.add(abort);

    void (async () => {
      let response: Response;
      let responseText: string;
      try {
        response = await fetch(options.url, {
          body: options.data,
          credentials: "omit",
          headers: options.headers,
          method: options.method ?? "GET",
          redirect: "follow",
          signal: controller.signal,
        });
        responseText = await response.text();
      } catch {
        if (finish()) {
          recordFailure();
          options.onerror?.();
        }
        return;
      }
      if (!finish()) {
        return;
      }
      const finalUrl = response.url || options.url;
      observations.push({
        finalUrl,
        requestUrl: options.url,
        restricted: responseIsRestricted({
          finalUrl,
          requestUrl: options.url,
          responseText,
          status: response.status,
        }),
        status: response.status,
      });
      options.onload({ finalUrl, responseText, status: response.status });
    })();
    return { abort };
  };

  return {
    close: () => {
      closed = true;
      for (const abort of pending) {
        abort();
      }
    },
    observations,
    request,
  };
};

export { createSampleTransport };
