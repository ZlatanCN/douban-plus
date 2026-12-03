import { movieHomePage } from "@/modules/movie-home";
import { peoplePage } from "@/modules/people";
import { personagePage } from "@/modules/personage";
import { subjectPage } from "@/modules/subject";
import { subjectAllPhotosPage } from "@/modules/subject-all-photos";
import { subjectCelebritiesPage } from "@/modules/subject-celebrities";
import { subjectCommentsPage } from "@/modules/subject-comments";
import { subjectReviewsPage } from "@/modules/subject-reviews";
import {
  installLoginFrameTheme,
  isDoubanLoginFrame,
} from "@/shared/components/login-modal";
import { findMatchingPage } from "@/shared/runtime/page-mount";
import type { PageMount } from "@/shared/runtime/page-mount";
import { startEnhancedPage } from "@/shared/runtime/page-startup";
import { stickyNavPreference } from "@/shared/runtime/sticky-nav-preference";

const pageMounts: readonly PageMount[] = [
  movieHomePage,
  subjectCelebritiesPage,
  subjectAllPhotosPage,
  subjectCommentsPage,
  subjectReviewsPage,
  subjectPage,
  personagePage,
  peoplePage,
];

const mountPageWhenReady = async (): Promise<void> => {
  const page = findMatchingPage(pageMounts);
  if (!page) {
    return;
  }

  try {
    await startEnhancedPage(document, page.mount, () =>
      Promise.all([stickyNavPreference.initialize(), import("./styles.css")])
    );
  } catch (error) {
    console.warn("[ATV-Douban] 页面初始化失败，保留原生页面", error);
  }
};

if (isDoubanLoginFrame()) {
  installLoginFrameTheme();
} else if (window.self === window.top) {
  mountPageWhenReady();
}
