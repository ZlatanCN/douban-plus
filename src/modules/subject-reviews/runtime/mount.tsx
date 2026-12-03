import { render } from "preact";

import {
  diagnoseSubjectReviewsPage,
  extractSubjectReviewsPage,
} from "@/modules/subject-reviews/extract/page";
import { installEnhancedRoot } from "@/shared/runtime/enhanced-document";
import type { PageLocation, PageMount } from "@/shared/runtime/page-mount";
import {
  enhancedPageRoutes,
  matchesPageRoute,
} from "@/shared/runtime/page-routes";

import { SubjectReviewsRuntimePage } from "./page";

const isSubjectReviewsPage = (location: PageLocation): boolean =>
  matchesPageRoute(enhancedPageRoutes.subjectReviews, location);

const MOUNT_RETRY_FRAMES = 2;

const waitForMountFrame = (doc: Document): Promise<void> =>
  // oxlint-disable-next-line promise/avoid-new -- requestAnimationFrame is a browser callback API.
  new Promise((resolve) => {
    const view = doc.defaultView;
    if (view?.requestAnimationFrame) {
      view.requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });

const mountSubjectReviewsWhenReady = async (
  doc: Document,
  retriesRemaining: number
): Promise<void> => {
  if (doc.querySelector("#atv-douban-root")) {
    return;
  }
  const data = extractSubjectReviewsPage(doc);
  if (!data) {
    if (retriesRemaining > 0) {
      await waitForMountFrame(doc);
      await mountSubjectReviewsWhenReady(doc, retriesRemaining - 1);
      return;
    }
    console.warn("[ATV-Douban] 影评总览页数据提取失败，保留原生页面", {
      diagnostics: diagnoseSubjectReviewsPage(doc),
    });
    return;
  }
  if (
    installEnhancedRoot(doc, (root) =>
      render(<SubjectReviewsRuntimePage data={data} doc={doc} />, root)
    )
  ) {
    doc.title = `${data.title} — 全部${data.reviewKind}`;
  }
};

const mountSubjectReviews = (doc: Document = document): Promise<void> =>
  mountSubjectReviewsWhenReady(doc, MOUNT_RETRY_FRAMES);

const subjectReviewsPage: PageMount = {
  matches: isSubjectReviewsPage,
  mount: mountSubjectReviews,
};
export { isSubjectReviewsPage, mountSubjectReviews, subjectReviewsPage };
