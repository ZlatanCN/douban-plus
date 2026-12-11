import type { TitleInfo } from "@/modules/subject/domain";
import { gmGetResponse } from "@/shared/utils/request";

import { readEpisodeName } from "./title";

const DOUBAN_ORIGIN = "https://movie.douban.com";
const TITLE_CONCURRENCY = 4;

const readEpisodeNumber = (href: string, subjectId: string): number | null => {
  try {
    const url = new URL(href, DOUBAN_ORIGIN);
    const match =
      /^\/subject\/(?<subject>\d+)\/episode\/(?<episode>[1-9]\d*)\/?$/u.exec(
        url.pathname
      );
    if (
      url.origin !== DOUBAN_ORIGIN ||
      !match ||
      match.groups?.subject !== subjectId
    ) {
      return null;
    }
    const number = Number(match.groups.episode);
    return Number.isSafeInteger(number) ? number : null;
  } catch {
    return null;
  }
};

const readDoubanEpisodeNumbers = (
  doc: Document,
  subjectId: string
): number[] => {
  const numbers = new Set<number>();
  for (const link of doc.querySelectorAll<HTMLAnchorElement>(
    '#content a[href*="/episode/"]'
  )) {
    const number = readEpisodeNumber(
      link.getAttribute("href") ?? "",
      subjectId
    );
    if (number !== null) {
      numbers.add(number);
    }
  }
  return [...numbers].toSorted((a, b) => a - b);
};

const fetchEpisodeTitle = async (
  subjectId: string,
  number: number,
  subjectTitle: TitleInfo,
  signal: AbortSignal
): Promise<string | null> => {
  const subjectUrl = `${DOUBAN_ORIGIN}/subject/${subjectId}/`;
  try {
    const { finalUrl, responseText } = await gmGetResponse(
      `${subjectUrl}episode/${number}/`,
      subjectUrl,
      { signal, timeoutMs: 4500 }
    );
    if (readEpisodeNumber(finalUrl, subjectId) !== number) {
      return null;
    }
    const page = new DOMParser().parseFromString(responseText, "text/html");
    const label =
      page.querySelector("#content h1 span, h1 span")?.textContent?.trim() ??
      "";
    const match = /^第\s*(?<episode>\d+)\s*集\s*(?<title>.*)$/su.exec(label);
    return Number(match?.groups?.episode) === number
      ? readEpisodeName(match?.groups?.title, subjectTitle)
      : null;
  } catch {
    return null;
  }
};

const loadDoubanEpisodeTitles = async (
  numbers: readonly number[],
  subjectId: string,
  subjectTitle: TitleInfo,
  signal: AbortSignal,
  publish: (number: number, title: string) => void
): Promise<void> => {
  let cursor = 0;
  const load = async (): Promise<void> => {
    while (!signal.aborted && cursor < numbers.length) {
      const number = numbers[cursor];
      cursor += 1;
      if (number === undefined) {
        return;
      }
      // oxlint-disable-next-line eslint/no-await-in-loop -- Each worker holds one request slot.
      const title = await fetchEpisodeTitle(
        subjectId,
        number,
        subjectTitle,
        signal
      );
      if (title && !signal.aborted) {
        publish(number, title);
      }
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(TITLE_CONCURRENCY, numbers.length) }, load)
  );
};

export { loadDoubanEpisodeTitles, readDoubanEpisodeNumbers };
