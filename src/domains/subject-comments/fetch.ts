import { fetchNativePage } from "@/shared/runtime/native-navigation";
import type { NativePageLoader } from "@/shared/runtime/native-navigation";

import type { SubjectCommentsPageData } from "./domain";
import { extractSubjectCommentsPage, subjectIdFromPath } from "./extract";

const MOVIE_ORIGIN = "https://movie.douban.com";

const isSubjectCommentsUrl = (url: URL): boolean =>
  url.origin === MOVIE_ORIGIN && subjectIdFromPath(url.pathname) !== null;

const fetchSubjectCommentsPage: NativePageLoader<SubjectCommentsPageData> = (
  href,
  signal
) =>
  fetchNativePage({
    extract: extractSubjectCommentsPage,
    href,
    incompleteMessage: "短评页面数据不完整",
    invalidResponseMessage: "短评页面响应无效",
    invalidTargetMessage: "短评导航目标无效",
    isValidUrl: isSubjectCommentsUrl,
    origin: MOVIE_ORIGIN,
    requestErrorMessage: (status) => `短评页面请求失败：${status}`,
    signal,
  });

export { fetchSubjectCommentsPage };
