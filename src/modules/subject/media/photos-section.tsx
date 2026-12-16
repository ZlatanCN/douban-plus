import type { Trailer } from "@/modules/subject/domain";
import type { ResolvedPhoto } from "@/modules/subject/runtime/types";
import { IconPlay } from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";
import { Section } from "@/shared/components/layout/section";
import { noop } from "@/shared/utils/dom";

import { getSubjectSectionCopy } from "../navigation/section-copy";

type PhotosSectionProps = {
  data: {
    photos: ResolvedPhoto[];
    subjectId: string;
    trailers: Trailer[];
  };
  onOpenAll: (trigger: HTMLButtonElement) => void;
  onOpenImage?: (photo: ResolvedPhoto, origin: HTMLElement) => void;
  onOpenVideo?: (trailer: Trailer) => void;
  resolvingPhotos?: boolean;
};

const PhotoTile = ({
  index,
  onOpenImage,
  photo,
  staggerIndex = 0,
}: {
  index: number;
  onOpenImage: (photo: ResolvedPhoto, origin: HTMLElement) => void;
  photo: ResolvedPhoto;
  staggerIndex?: number;
}) => (
  <button
    aria-label={`查看剧照 ${index + 1}`}
    class="atv-photo-tile atv-image-preview-trigger"
    onClick={(event) => onOpenImage(photo, event.currentTarget)}
    style={{
      "--atv-photo-aspect-ratio": String(photo.aspectRatio),
      "--stagger-index": String(staggerIndex),
    }}
    type="button"
  >
    <span class="atv-photo-tile-content">
      <SafeImage
        alt="剧照"
        aspectRatio={photo.aspectRatio}
        loading="lazy"
        src={photo.thumbUrl || photo.hdUrl}
      />
    </span>
  </button>
);

const PhotosSection = ({
  data,
  onOpenAll,
  onOpenImage = noop,
  onOpenVideo = noop,
  resolvingPhotos = false,
}: PhotosSectionProps) => {
  const hasMedia =
    resolvingPhotos || data.photos.length > 0 || data.trailers.length > 0;

  if (!hasMedia && !data.subjectId) {
    return null;
  }

  return (
    <Section
      actions={
        data.subjectId ? (
          <button
            aria-haspopup="dialog"
            class="atv-section-more atv-photos-open-all"
            onClick={(event) => onOpenAll(event.currentTarget)}
            type="button"
          >
            查看全部 →
          </button>
        ) : null
      }
      id="atv-photos"
      title={getSubjectSectionCopy("media")}
    >
      {hasMedia ? (
        <div class="atv-carousel atv-photos">
          {data.trailers.map((trailer) => (
            <button
              class="atv-photo-tile atv-trailer-tile"
              key={trailer.trailerPageUrl}
              onClick={() => onOpenVideo(trailer)}
              type="button"
            >
              <SafeImage alt="" src={trailer.thumbUrl} />
              <div class="atv-trailer-play-overlay">
                <div class="atv-trailer-play-btn">
                  <IconPlay height={24} style={{ color: "white" }} width={24} />
                </div>
              </div>
              <span class="atv-trailer-label">{trailer.title || "预告片"}</span>
            </button>
          ))}
          {resolvingPhotos && data.trailers.length === 0 ? (
            <div aria-busy="true" class="atv-photo-rail-reserve">
              <span class="atv-sr-only">正在加载剧照</span>
              {[0, 1, 2].map((tile) => (
                <span
                  aria-hidden="true"
                  class="atv-skeleton-block atv-photo-rail-skeleton"
                  key={tile}
                />
              ))}
            </div>
          ) : null}
          {resolvingPhotos
            ? null
            : data.photos.map((photo, index) => (
                <PhotoTile
                  index={index}
                  key={photo.link}
                  onOpenImage={onOpenImage}
                  photo={photo}
                  staggerIndex={index}
                />
              ))}
        </div>
      ) : null}
    </Section>
  );
};

export { PhotosSection };
