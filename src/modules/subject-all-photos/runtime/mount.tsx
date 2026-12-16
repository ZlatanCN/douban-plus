import { render } from "preact";

import { extractSubjectAllPhotosPage } from "@/modules/subject-all-photos/extract/page";
import { SubjectAllPhotosPage } from "@/modules/subject-all-photos/presentation/page";
import { installEnhancedRoot } from "@/shared/runtime/enhanced-document";
import type { PageLocation, PageMount } from "@/shared/runtime/page-mount";
import {
  enhancedPageRoutes,
  matchesPageRoute,
} from "@/shared/runtime/page-routes";

import {
  loadPhotoAspectRatio,
  resolvePreviewGeometry,
} from "./resolve-preview-geometry";

type PrepareSubjectAllPhotosPage = (
  data: Parameters<typeof resolvePreviewGeometry>[0],
  doc: Document
) => ReturnType<typeof resolvePreviewGeometry>;

const prepareSubjectAllPhotosPage: PrepareSubjectAllPhotosPage = (data, doc) =>
  resolvePreviewGeometry(data, loadPhotoAspectRatio(doc));

const readArchive = async (
  doc: Document,
  preparePage: PrepareSubjectAllPhotosPage
): ReturnType<PrepareSubjectAllPhotosPage> => {
  const url = new URL(doc.location.href);
  const response = await doc.defaultView?.fetch(url.href, {
    cache: "reload",
    credentials: "same-origin",
    mode: "same-origin",
  });
  if (!response?.ok) {
    throw new Error("图集加载失败");
  }
  const finalUrl = new URL(response.url || url.href);
  if (
    finalUrl.origin !== url.origin ||
    finalUrl.pathname.replace(/\/$/u, "") !== url.pathname.replace(/\/$/u, "")
  ) {
    throw new Error("图集响应地址无效");
  }
  const source = new DOMParser().parseFromString(
    await response.text(),
    "text/html"
  );
  const data = extractSubjectAllPhotosPage(source, finalUrl.href);
  if (!data) {
    throw new Error("图集响应不完整");
  }
  return preparePage(data, doc);
};

const mountPreparedSubjectAllPhotos = async (
  doc: Document,
  data: Parameters<PrepareSubjectAllPhotosPage>[0],
  preparePage: PrepareSubjectAllPhotosPage
): Promise<void> => {
  const resolvedData = await preparePage(data, doc);
  if (doc.querySelector("#atv-douban-root")) {
    return;
  }

  if (
    installEnhancedRoot(doc, (root) =>
      render(
        <SubjectAllPhotosPage
          data={resolvedData}
          doc={doc}
          reloadArchive={() => readArchive(doc, preparePage)}
        />,
        root
      )
    )
  ) {
    doc.title = `${resolvedData.title} — 全部图片`;
  }
};

const isSubjectAllPhotosPage = (location: PageLocation): boolean =>
  matchesPageRoute(enhancedPageRoutes.subjectAllPhotos, location);

const mountSubjectAllPhotos = async (
  doc: Document = document,
  preparePage: PrepareSubjectAllPhotosPage = prepareSubjectAllPhotosPage
): Promise<void> => {
  if (doc.querySelector("#atv-douban-root")) {
    return;
  }

  const data = extractSubjectAllPhotosPage(doc);
  if (!data) {
    console.warn("[ATV-Douban] 图集页面数据提取失败，保留原生页面");
    return;
  }

  await mountPreparedSubjectAllPhotos(doc, data, preparePage);
};

const subjectAllPhotosPage: PageMount = {
  matches: isSubjectAllPhotosPage,
  mount: mountSubjectAllPhotos,
};

export { isSubjectAllPhotosPage, mountSubjectAllPhotos, subjectAllPhotosPage };
