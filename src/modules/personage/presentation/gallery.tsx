import { useState } from "preact/hooks";

import type { PhotoViewerSource } from "@/domains/photo-reader";
import { SafeImage } from "@/shared/components/common/safe-image";
import { Section } from "@/shared/components/layout/section";
import type { ImageModalSource } from "@/shared/components/modal";
import { noop } from "@/shared/utils/dom";

import type { PersonageGallery } from "../domain";

type PersonageGallerySectionProps = {
  gallery: PersonageGallery | null;
  name: string;
  onOpenImage?: (image: ImageModalSource) => void;
  onOpenPhoto?: (photo: PhotoViewerSource) => void;
};

type PersonageGalleryImageTileProps = {
  alt: string;
  href: string | null;
  largeSrc: string;
  onOpenImage: (image: ImageModalSource) => void;
  onOpenPhoto?: (photo: PhotoViewerSource) => void;
  src: string;
  staggerIndex: number;
};

const PersonageGalleryImageTile = ({
  alt,
  href,
  largeSrc,
  onOpenImage,
  onOpenPhoto,
  src,
  staggerIndex,
}: PersonageGalleryImageTileProps) => {
  const [aspectRatio, setAspectRatio] = useState<number | null>(null);

  return (
    <li
      style={{
        "--stagger-index": String(staggerIndex),
        ...(aspectRatio
          ? { "--atv-personage-gallery-aspect-ratio": String(aspectRatio) }
          : {}),
      }}
    >
      <button
        aria-label={`查看${alt}`}
        class="atv-image-preview-trigger"
        onClick={(event) => {
          if (href && onOpenPhoto) {
            onOpenPhoto({
              ...(aspectRatio ? { aspectRatio } : {}),
              href,
              origin: event.currentTarget,
              src,
            });
            return;
          }
          onOpenImage({ alt, previewSrc: src, src: largeSrc });
        }}
        type="button"
      >
        <SafeImage
          alt={alt}
          loading="lazy"
          onLoad={({ width, height }) => setAspectRatio(width / height)}
          src={src}
        />
      </button>
    </li>
  );
};

const PersonageGallerySection = ({
  gallery,
  name,
  onOpenImage = noop,
  onOpenPhoto,
}: PersonageGallerySectionProps) => {
  if (!gallery?.images.length) {
    return null;
  }

  return (
    <Section
      id="atv-personage-gallery"
      {...(gallery.allImagesHref
        ? {
            moreLink: {
              href: gallery.allImagesHref,
              text: "查看全部 →",
            },
          }
        : {})}
      title="图集"
    >
      <ul
        aria-label={`${name}的图片`}
        class="atv-carousel atv-personage-gallery-rail"
      >
        {gallery.images.map((image, index) => {
          const alt = image.alt || `${name}的图片 ${index + 1}`;

          return (
            <PersonageGalleryImageTile
              alt={alt}
              href={image.href}
              key={image.src}
              largeSrc={image.largeSrc}
              onOpenImage={onOpenImage}
              {...(onOpenPhoto ? { onOpenPhoto } : {})}
              src={image.src}
              staggerIndex={index}
            />
          );
        })}
      </ul>
    </Section>
  );
};

export { PersonageGallerySection };
