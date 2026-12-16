import { useEffect, useState } from "preact/hooks";

import { readNativeDoulists } from "./native-doulist";
import type { NativeDoulistItem } from "./native-doulist";

type NativeDoulistQueryResult = {
  comment?: string;
  next: number | null;
  query: string;
  rows: NativeDoulistItem[];
  startsAtFirstPage: boolean;
};

const useNativeDoulists = ({
  id,
  query,
  tkind,
}: {
  id: string;
  query: string;
  tkind: string;
}) => {
  const [result, setResult] = useState<NativeDoulistQueryResult>();
  const [request, setRequest] = useState({ query, retry: 0, start: 0 });
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [error, setError] = useState<unknown>(null);
  const active = result?.query === query ? result : undefined;
  const start = request.query === query ? request.start : 0;

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    setError(null);
    const timeout = window.setTimeout(
      async () => {
        try {
          const page = await readNativeDoulists({
            id,
            query,
            signal: controller.signal,
            start,
            tkind,
          });
          if (controller.signal.aborted) {
            return;
          }
          setResult((previous) => {
            const preceding =
              start > 0 && previous?.query === query && previous.next === start
                ? previous
                : undefined;
            return {
              ...(page.comment === undefined ? {} : { comment: page.comment }),
              next: page.nextStart,
              query,
              rows: preceding ? [...preceding.rows, ...page.lists] : page.lists,
              startsAtFirstPage:
                start === 0 || Boolean(preceding?.startsAtFirstPage),
            };
          });
          setStatus("ready");
        } catch (error_) {
          if (controller.signal.aborted) {
            return;
          }
          setError(error_);
          setStatus("error");
        }
      },
      query && start === 0 ? 220 : 0
    );
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [id, query, request.retry, start, tkind]);

  return {
    active,
    error,
    load: (offset: number) => {
      setStatus("loading");
      setError(null);
      setRequest((previous) => ({
        query,
        retry: previous.retry + 1,
        start: offset,
      }));
    },
    start,
    status: active || status === "error" ? status : ("loading" as const),
  };
};

export { useNativeDoulists };
