import type { TitleInfo } from "@/modules/subject/domain";
import { PosterPlaceholder } from "@/shared/components/common/poster-placeholder";
import { SafeImage } from "@/shared/components/common/safe-image";
import { noop } from "@/shared/utils/dom";

type HeroPosterProps = {
  onOpenPoster?: (src: string, alt: string) => void;
  poster: string | null;
  title: TitleInfo;
};

const HeroPoster = ({
  onOpenPoster = noop,
  poster,
  title,
}: HeroPosterProps) => (
  <button
    class="atv-poster-card atv-poster-frame atv-image-preview-trigger"
    onClick={() => {
      if (poster) {
        onOpenPoster(poster, title.primary || "");
      }
    }}
    type="button"
  >
    <SafeImage
      alt={title.primary || ""}
      fallback={<PosterPlaceholder />}
      loading="eager"
      src={poster}
    />
  </button>
);

export { HeroPoster };
