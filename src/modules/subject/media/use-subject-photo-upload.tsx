import { useMemo, useState } from "preact/hooks";

import { PhotoUploadModal } from "@/domains/photo-upload/photo-upload-modal";
import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

import { createMediaDrawerSession } from "./media-drawer";

const useSubjectPhotoUpload = ({
  doc,
  loggedIn,
  poster,
  requestLogin,
  subjectId,
  title,
  year,
}: {
  doc: Document;
  loggedIn: boolean;
  poster: string;
  requestLogin: (action: string, resume: () => void) => void;
  subjectId: string;
  title: string;
  year: string;
}) => {
  const upload = useModalRequest<HTMLButtonElement>();
  const [refreshPending, setRefreshPending] = useState(false);
  const [mediaRevision, setMediaRevision] = useState(0);
  const mediaSession = useMemo(createMediaDrawerSession, [
    subjectId,
    mediaRevision,
  ]);
  const onUpload = (trigger: HTMLButtonElement): void => {
    if (loggedIn) {
      upload.handleOpen(trigger);
    } else {
      requestLogin("上传图片", () => upload.handleOpen(trigger));
    }
  };
  const refreshMediaIfNeeded = (): void => {
    if (refreshPending) {
      setRefreshPending(false);
      setMediaRevision((revision) => revision + 1);
    }
  };
  const { active } = upload;
  const uploadModal = active ? (
    <ModalSession request={active}>
      <PhotoUploadModal
        doc={doc}
        href={`https://movie.douban.com/subject/${subjectId}/mupload`}
        onClose={(metadataSubmitted) => {
          if (metadataSubmitted) {
            setRefreshPending(true);
          }
          upload.handleClose();
          requestAnimationFrame(() =>
            active.value.focus({ preventScroll: true })
          );
        }}
        poster={poster}
        title={title}
        year={year}
      />
    </ModalSession>
  ) : null;
  return { mediaSession, onUpload, refreshMediaIfNeeded, uploadModal };
};

export { useSubjectPhotoUpload };
