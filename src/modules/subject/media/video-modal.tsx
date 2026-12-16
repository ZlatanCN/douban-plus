import type { ComponentChildren } from "preact";
import { useEffect } from "preact/hooks";

import type { Trailer } from "@/modules/subject/domain";
import type { TrailerAcquisitionState } from "@/modules/subject/runtime/use-trailer-acquisition";
import { ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";
import { ModalCommentPanel } from "@/shared/components/modal/modal-comment-panel";

import { VideoPlayer } from "./video-player";

const MODAL_ID = "atv-video-modal";

type VideoModalProps = {
  acquisition: TrailerAcquisitionState;
  toolbar?: ComponentChildren;
  commentsOpen?: boolean;
  offerOriginalPage?: boolean;
  onClose: () => void;
  onCollapseComments?: () => void;
  playlist?: ComponentChildren;
  responses?: ComponentChildren;
  stageRef?: { current: HTMLDivElement | null };
  trailer: Trailer;
};

const VideoModalContent = ({
  acquisition,
  offerOriginalPage,
  showClose = true,
  trailer,
}: Pick<VideoModalProps, "acquisition" | "trailer"> & {
  offerOriginalPage: boolean;
  showClose?: boolean;
}) => {
  const close = useModalClose();

  useEffect(() => {
    if (acquisition.status === "fallback") {
      close();
    }
  }, [acquisition.status, close]);

  return (
    <VideoPlayer
      showClose={showClose}
      acquisitionFailed={
        acquisition.status === "failed" || acquisition.status === "fallback"
      }
      key={trailer.trailerPageUrl}
      poster={trailer.thumbUrl}
      src={acquisition.status === "loaded" ? acquisition.embedUrl : undefined}
      title={trailer.title || "预告片"}
      {...(offerOriginalPage ? { trailerHref: trailer.trailerPageUrl } : {})}
    />
  );
};

const VideoModal = ({
  acquisition,
  commentsOpen = false,
  offerOriginalPage = true,
  onClose,
  onCollapseComments,
  playlist,
  responses,
  stageRef,
  toolbar,
  trailer,
}: VideoModalProps) => (
  <ModalShell
    ariaLabel={trailer.title || "视频预览"}
    className="atv-modal-overlay is-video"
    id={MODAL_ID}
    onClose={onClose}
    onEscape={() => {
      if (!commentsOpen || !onCollapseComments) {
        return false;
      }
      onCollapseComments();
      return true;
    }}
    surfaceClassName={
      responses ? "atv-trailer-viewer-surface" : "atv-video-player-surface"
    }
  >
    {responses ? (
      <div class="atv-trailer-viewer" data-comments-open={commentsOpen}>
        {toolbar}
        <div class="atv-trailer-stage" {...(stageRef ? { ref: stageRef } : {})}>
          <VideoModalContent
            acquisition={acquisition}
            offerOriginalPage={offerOriginalPage}
            showClose={false}
            trailer={trailer}
          />
          {playlist}
        </div>
        <ModalCommentPanel
          className="atv-trailer-response-panel"
          id="atv-trailer-responses"
          label="预告片回应"
          open={commentsOpen}
        >
          {responses}
        </ModalCommentPanel>
      </div>
    ) : (
      <VideoModalContent
        acquisition={acquisition}
        offerOriginalPage={offerOriginalPage}
        trailer={trailer}
      />
    )}
  </ModalShell>
);

export { VideoModal };
