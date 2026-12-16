import { fetchNativePage } from "@/shared/runtime/native-navigation";
import type { NativePageLoader } from "@/shared/runtime/native-navigation";

import type { SubjectReviewsPageData } from "./domain";
import { extractSubjectReviewsPage } from "./extract";

const MOVIE_ORIGIN = "https://movie.douban.com";

const isSubjectReviewsUrl = (url: URL): boolean =>
  url.origin === MOVIE_ORIGIN &&
  /^\/subject\/\d+\/reviews\/?$/u.test(url.pathname);

const fetchSubjectReviewsPage: NativePageLoader<SubjectReviewsPageData> = (
  href,
  signal
) =>
  fetchNativePage({
    extract: extractSubjectReviewsPage,
    href,
    incompleteMessage: "影评页面数据不完整",
    invalidResponseMessage: "影评页面响应无效",
    invalidTargetMessage: "影评导航目标无效",
    isValidUrl: isSubjectReviewsUrl,
    origin: MOVIE_ORIGIN,
    requestErrorMessage: (status) => `影评页面请求失败：${status}`,
    signal,
  });

export { fetchSubjectReviewsPage };
