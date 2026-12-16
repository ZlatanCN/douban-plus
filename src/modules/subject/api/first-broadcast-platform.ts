import { parseHtml } from "@/shared/utils/dom";
import { gmGet } from "@/shared/utils/request";

const extractFirstBroadcastPlatform = (doc: Document): string | null => {
  const label = [...doc.querySelectorAll("label")].find(
    (candidate) => candidate.textContent?.trim() === "电视台"
  );
  if (!label?.htmlFor) {
    return null;
  }

  const escapedId = label.htmlFor.replaceAll(/[^\w-]/gu, "\\$&");
  const input = doc.querySelector<HTMLInputElement>(`#${escapedId}`);
  const platform = input?.value?.trim();
  return platform || null;
};

const fetchFirstBroadcastPlatform = async (
  subjectId: string,
  referer: string = location.href
): Promise<string | null> => {
  if (!subjectId) {
    return null;
  }

  try {
    const html = await gmGet(
      `https://movie.douban.com/subject/${encodeURIComponent(subjectId)}/edit`,
      referer
    );
    return extractFirstBroadcastPlatform(parseHtml(html));
  } catch {
    return null;
  }
};

export { extractFirstBroadcastPlatform, fetchFirstBroadcastPlatform };
