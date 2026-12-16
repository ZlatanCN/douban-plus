import { useEffect, useState } from "preact/hooks";

import { isDoubanImageUrl } from "@/shared/utils/douban-image-url";
import { gmGet } from "@/shared/utils/request";

import { resolveReviewTarget, reviewNumericId } from "./review-identity";
import type { ReviewTarget } from "./review-identity";
import type { ReviewVoteState } from "./review-vote-state";

type LoadedReviewContent = {
  authorAvatar?: string;
  html: string;
  status: "loaded";
  votes?: { isOwner: boolean; state: ReviewVoteState };
};

type ReviewContentState =
  | { html: null; status: "error" | "loading" }
  | LoadedReviewContent;

const nativeContent = (rid: string): string | null => {
  const numericId = reviewNumericId(rid);
  const content = document.querySelector<HTMLElement>(
    `[id="${rid}"] #review_${numericId}_full .review-content`
  );
  return content?.textContent?.trim() ? content.innerHTML : null;
};

const nativeVoteCount = (button: Element): number =>
  Number(button.textContent.match(/[\d,]+\s*$/u)?.[0].replaceAll(",", "") ?? 0);

const readNativeVotes = (
  doc: Document,
  rid: string
): LoadedReviewContent["votes"] => {
  const panel = doc.querySelector<HTMLElement>(
    `.main-panel-useful[data-rid="${rid}"]`
  );
  const useful = panel?.querySelector(".useful_count");
  const useless = panel?.querySelector(".useless_count");
  if (!panel || !useful || !useless) {
    return undefined;
  }
  const usefulSelected = useful.classList.contains("disabled");
  const uselessSelected = useless.classList.contains("disabled");
  let voted: ReviewVoteState["voted"] = null;
  if (usefulSelected !== uselessSelected) {
    voted = usefulSelected ? "useful" : "useless";
  }
  return {
    isOwner: panel.dataset.is_owner === "true",
    state: {
      usefulCount: nativeVoteCount(useful),
      uselessCount: nativeVoteCount(useless),
      voted,
    },
  };
};

const isCrossSubdomainTarget = (target: ReviewTarget): boolean =>
  typeof location !== "undefined" &&
  location.hostname.endsWith(".douban.com") &&
  location.origin !== target.origin;

const loadReviewHtml = async (target: ReviewTarget): Promise<string | null> => {
  if (isCrossSubdomainTarget(target)) {
    return gmGet(target.pageHref, target.pageHref);
  }
  const response = await fetch(target.pageHref, { credentials: "include" });
  return response.ok ? response.text() : null;
};

const readReviewContent = async (
  rid: string,
  reviewUrl?: string
): Promise<LoadedReviewContent | null> => {
  const target = resolveReviewTarget(rid, reviewUrl);
  const html = await loadReviewHtml(target);
  if (!html) {
    return null;
  }
  const doc = new DOMParser().parseFromString(html, "text/html");
  const content = doc.querySelector<HTMLElement>(".review-content");
  if (!content) {
    return null;
  }
  const avatar = content
    .closest(".main")
    ?.querySelector(":scope > .author-avatar img[src]")
    ?.getAttribute("src");
  const votes = readNativeVotes(doc, target.id);
  return {
    ...(isDoubanImageUrl(avatar) ? { authorAvatar: avatar } : {}),
    html: content.innerHTML,
    status: "loaded",
    ...(votes ? { votes } : {}),
  };
};
const useReviewContent = (
  rid: string,
  reviewUrl?: string
): ReviewContentState => {
  const [state, setState] = useState<ReviewContentState>(() => {
    const html = nativeContent(rid);
    return html
      ? { html, status: "loaded" }
      : { html: null, status: "loading" };
  });
  useEffect(() => {
    const html = nativeContent(rid);
    if (html) {
      setState({ html, status: "loaded" });
      return;
    }
    let cancelled = false;
    setState({ html: null, status: "loading" });
    const load = async (): Promise<void> => {
      try {
        const value = await readReviewContent(rid, reviewUrl);
        if (!cancelled) {
          setState(value ?? { html: null, status: "error" });
        }
      } catch {
        if (!cancelled) {
          setState({ html: null, status: "error" });
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [reviewUrl, rid]);
  return state;
};
export { useReviewContent };
export type { ReviewContentState };
