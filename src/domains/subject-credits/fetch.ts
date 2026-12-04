import { fetchNativePage } from "@/shared/runtime/native-navigation";

import { extractSubjectCelebritiesPage, subjectIdFromPath } from "./extract";
import type { SubjectCelebrityGroup } from "./types";

const movieOrigin = "https://movie.douban.com";

const fetchSubjectCredits = async (
  href: string,
  signal: AbortSignal
): Promise<SubjectCelebrityGroup[]> => {
  const { data } = await fetchNativePage({
    extract: (doc, responseHref) =>
      extractSubjectCelebritiesPage(doc, new URL(responseHref)),
    href,
    incompleteMessage: "缺少演职员名单",
    invalidResponseMessage: "演职员页面已变更",
    invalidTargetMessage: "演职员页面地址无效",
    isValidUrl: (url) =>
      url.origin === movieOrigin && Boolean(subjectIdFromPath(url.pathname)),
    origin: movieOrigin,
    requestErrorMessage: (status) => `无法读取演职员名单（${status}）`,
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
  });
  return data.groups;
};

export { fetchSubjectCredits };
