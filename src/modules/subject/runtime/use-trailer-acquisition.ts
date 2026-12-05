import { useEffect, useState } from "preact/hooks";

import type { Trailer } from "@/modules/subject/domain";
import { extractLegacyResponses } from "@/shared/components/media-responses/legacy-responses";
import type { MediaResponseData } from "@/shared/components/media-responses/types";

import { trailerChoices } from "../media/trailer-data";

const FALLBACK_DELAY_MS = 1500;

type TrailerAcquisitionState =
  | { status: "fallback" }
  | { status: "failed" }
  | { status: "loading" }
  | {
      embedUrl: string;
      responses?: MediaResponseData;
      choices?: Trailer[];
      status: "loaded";
    };

type TrailerAcquisitionRecord = {
  result: TrailerAcquisitionState;
  trailerPageUrl: string | null;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const safeEmbedUrl = (value: unknown): string | null => {
  if (typeof value !== "string" || !value) {
    return null;
  }
  try {
    const url = new URL(value, window.location.href);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : null;
  } catch {
    return null;
  }
};

const findEmbedUrl = (value: unknown): string | null => {
  if (Array.isArray(value)) {
    for (const item of value) {
      const embedUrl = findEmbedUrl(item);
      if (embedUrl) {
        return embedUrl;
      }
    }
    return null;
  }
  if (!isRecord(value)) {
    return null;
  }
  return (
    safeEmbedUrl(value.embedUrl) ??
    findEmbedUrl(value.video) ??
    findEmbedUrl(value["@graph"])
  );
};

const extractEmbedUrl = (doc: Document): string | null => {
  for (const script of doc.querySelectorAll<HTMLScriptElement>(
    'script[type="application/ld+json"]'
  )) {
    try {
      const embedUrl = findEmbedUrl(JSON.parse(script.textContent ?? ""));
      if (embedUrl) {
        return embedUrl;
      }
    } catch {
      // Continue to a later valid LD+JSON block.
    }
  }
  return null;
};

const loadTrailer = async (
  trailerPageUrl: string,
  signal: AbortSignal
): Promise<Extract<TrailerAcquisitionState, { status: "loaded" }>> => {
  const response = await fetch(trailerPageUrl, { signal });
  if (!response.ok) {
    throw new Error("trailer page request failed");
  }
  const doc = new DOMParser().parseFromString(
    await response.text(),
    "text/html"
  );
  const embedUrl = extractEmbedUrl(doc);
  if (!embedUrl) {
    throw new Error("trailer page has no safe embed URL");
  }
  const url = new URL(trailerPageUrl, window.location.href);
  return {
    choices: trailerChoices(doc, url.href) ?? [],
    embedUrl,
    ...(doc.querySelector("#comments, #add_comment")
      ? { responses: extractLegacyResponses(doc, url) }
      : {}),
    status: "loaded",
  };
};

const useTrailerAcquisition = (
  trailer: Trailer | null,
  openNativeOnFailure = true
): TrailerAcquisitionState => {
  const [record, setRecord] = useState<TrailerAcquisitionRecord>({
    result: { status: "loading" },
    trailerPageUrl: null,
  });
  const trailerPageUrl = trailer?.trailerPageUrl;

  useEffect(() => {
    if (!trailerPageUrl) {
      return;
    }
    const controller = new AbortController();
    setRecord({ result: { status: "loading" }, trailerPageUrl });
    void (async () => {
      try {
        const result = await loadTrailer(trailerPageUrl, controller.signal);
        if (!controller.signal.aborted) {
          setRecord({
            result,
            trailerPageUrl,
          });
        }
      } catch {
        if (!controller.signal.aborted) {
          setRecord({ result: { status: "failed" }, trailerPageUrl });
        }
      }
    })();
    return () => controller.abort();
  }, [trailerPageUrl]);

  useEffect(() => {
    if (
      !openNativeOnFailure ||
      !trailerPageUrl ||
      record.trailerPageUrl !== trailerPageUrl ||
      record.result.status !== "failed"
    ) {
      return;
    }
    const fallbackTimer = window.setTimeout(() => {
      window.open(trailerPageUrl, "_blank", "noopener");
      setRecord({ result: { status: "fallback" }, trailerPageUrl });
    }, FALLBACK_DELAY_MS);
    return () => window.clearTimeout(fallbackTimer);
  }, [
    openNativeOnFailure,
    record.result.status,
    record.trailerPageUrl,
    trailerPageUrl,
  ]);

  return record.trailerPageUrl === trailerPageUrl
    ? record.result
    : { status: "loading" };
};

export { useTrailerAcquisition };
export type { TrailerAcquisitionState };
