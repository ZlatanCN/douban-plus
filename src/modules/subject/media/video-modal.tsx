import { useEffect } from "preact/hooks";

import type { Trailer } from "@/modules/subject/domain";
import type { TrailerAcquisitionState } from "@/modules/subject/runtime/use-trailer-acquisition";
import { ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

import { VideoPlayer } from "./video-player";

const MODAL_ID = "atv-video-modal";

type VideoModalProps = {
  acquisition: TrailerAcquisitionState;
  onClose: () => void;
  trailer: Trailer;
};

const VideoModalContent = ({
  acquisition,
  trailer,
}: Pick<VideoModalProps, "acquisition" | "trailer">) => {
  const close = useModalClose();

  useEffect(() => {
    if (acquisition.status === "fallback") {
      close();
    }
  }, [acquisition.status, close]);

  return (
    <VideoPlayer
      acquisitionFailed={
        acquisition.status === "failed" || acquisition.status === "fallback"
      }
      key={trailer.trailerPageUrl}
      poster={trailer.thumbUrl}
      src={acquisition.status === "loaded" ? acquisition.embedUrl : undefined}
      title={trailer.title || "预告片"}
      trailerHref={trailer.trailerPageUrl}
    />
  );
};

const VideoModal = ({ acquisition, onClose, trailer }: VideoModalProps) => (
  <ModalShell
    ariaLabel={trailer.title || "视频预览"}
    className="atv-modal-overlay is-video"
    id={MODAL_ID}
    onClose={onClose}
    surfaceClassName="atv-video-player-surface"
  >
    <VideoModalContent acquisition={acquisition} trailer={trailer} />
  </ModalShell>
);

export { VideoModal };
