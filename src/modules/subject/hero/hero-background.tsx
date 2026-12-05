import { useState } from "preact/hooks";

import type { Photo } from "@/modules/subject/domain";
import { SafeImage } from "@/shared/components/common/safe-image";

type HeroBackgroundProps = {
  photos: Photo[];
  poster: string | null;
  subjectId: string;
};

const pickStill = (photos: Photo[], seed: string): Photo | null => {
  if (!photos.length) {
    return null;
  }
  let hash = 0;
  const value = String(seed || "");
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + (value.codePointAt(index) ?? 0)) % 1_000_000_007;
  }
  return photos[hash % photos.length] ?? null;
};

const PosterBackground = ({ src }: { src: string | null }) => (
  <SafeImage
    alt=""
    className="atv-hero-still is-poster"
    fallback={null}
    loading="eager"
    src={src}
  />
);

const StillBackground = ({
  still,
  poster,
}: {
  still: Photo;
  poster: string | null;
}) => {
  const [hdLoaded, setHdLoaded] = useState(false);
  return (
    <>
      <SafeImage
        alt=""
        className="atv-hero-still is-thumb"
        fallback={<PosterBackground src={poster} />}
        loading="eager"
        src={still.thumbUrl || still.hdUrl}
      />
      <SafeImage
        alt=""
        className={`atv-hero-still is-hd${hdLoaded ? " is-loaded" : ""}`}
        fallback={null}
        loading="eager"
        onLoad={() => setHdLoaded(true)}
        src={still.hdUrl}
      />
    </>
  );
};

const HeroBackground = ({ photos, poster, subjectId }: HeroBackgroundProps) => {
  const still = pickStill(photos, subjectId);
  return (
    <div aria-hidden="true" class="atv-hero-bg">
      {still?.hdUrl ? (
        <StillBackground key={still.hdUrl} poster={poster} still={still} />
      ) : (
        <PosterBackground src={poster} />
      )}
    </div>
  );
};

export { HeroBackground, pickStill };
