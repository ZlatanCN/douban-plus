import { readImageAspectRatio } from "@/shared/utils/image-aspect-ratio";

import type {
  ResolvedSubjectAllPhotosPageData,
  ResolvedSubjectPhotoPreview,
  SubjectAllPhotosPageData,
  SubjectPhotoPreview,
} from "../domain";
import { archivePhotoSource } from "../domain/photo-source";

const FALLBACK_ASPECT_RATIO = 1;
const PREVIEW_GEOMETRY_CONCURRENCY = 12;
const PREVIEW_GEOMETRY_TIMEOUT_MS = 900;

type ResolvePhotoAspectRatio = (
  photo: SubjectPhotoPreview
) => Promise<number | null>;

const isAspectRatio = (value: number | null): value is number =>
  value !== null && Number.isFinite(value) && value > 0;

const resolvePreviewGeometry = async (
  data: SubjectAllPhotosPageData,
  resolveAspectRatio: ResolvePhotoAspectRatio
): Promise<ResolvedSubjectAllPhotosPageData> => {
  const groups = data.groups.map((group) => ({
    ...group,
    photos: group.photos.map((photo): ResolvedSubjectPhotoPreview => ({
      ...photo,
      aspectRatio: FALLBACK_ASPECT_RATIO,
    })),
  }));
  const previews = data.groups.flatMap((group, groupIndex) =>
    group.photos.map((photo, photoIndex) => ({
      groupIndex,
      photo,
      photoIndex,
    }))
  );
  let nextPreviewIndex = 0;

  const resolveNextPreview = async (): Promise<void> => {
    const preview = previews[nextPreviewIndex];
    nextPreviewIndex += 1;
    if (!preview) {
      return;
    }

    const aspectRatio = await resolveAspectRatio(preview.photo);
    const group = groups[preview.groupIndex];
    const photo = group?.photos[preview.photoIndex];
    if (photo && isAspectRatio(aspectRatio)) {
      photo.aspectRatio = aspectRatio;
    }

    await resolveNextPreview();
  };

  await Promise.all(
    Array.from(
      { length: Math.min(PREVIEW_GEOMETRY_CONCURRENCY, previews.length) },
      resolveNextPreview
    )
  );

  return { ...data, groups };
};

const loadPhotoAspectRatio =
  (doc: Document): ResolvePhotoAspectRatio =>
  (photo) =>
    doc.defaultView
      ? readImageAspectRatio(
          doc.defaultView,
          archivePhotoSource(photo.src).src,
          PREVIEW_GEOMETRY_TIMEOUT_MS
        )
      : Promise.resolve(null);

export {
  FALLBACK_ASPECT_RATIO,
  loadPhotoAspectRatio,
  PREVIEW_GEOMETRY_TIMEOUT_MS,
  resolvePreviewGeometry,
};
