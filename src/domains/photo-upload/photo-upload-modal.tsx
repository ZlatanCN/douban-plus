import { useState } from "preact/hooks";

import { useModalClose } from "@/shared/components/modal/modal-close-context";
import { ModalShell } from "@/shared/components/modal/modal-shell";
import { PosterModal } from "@/shared/components/modal/poster-modal";
import type { ImageModalSource } from "@/shared/components/modal/poster-modal";

import { safePhotoUploadHref } from "./upload-api";
import { UploadWorkbench } from "./upload-workbench";
import { usePhotoUpload } from "./use-photo-upload";
import type { PhotoUploadModel } from "./use-photo-upload";

type PhotoUploadModalProps = {
  doc: Document;
  href: string;
  onClose: (metadataSubmitted: boolean) => void;
  poster?: string;
  title: string;
  year?: string;
};

type WorkbenchProps = Pick<
  PhotoUploadModalProps,
  "title" | "poster" | "year"
> & {
  fallbackHref: string;
  model: PhotoUploadModel;
  onPreview: (src: string, label: string, origin: HTMLElement) => void;
};

const titleId = "atv-photo-upload-title";

const Workbench = (props: WorkbenchProps) => {
  const close = useModalClose();
  return <UploadWorkbench {...props} onClose={close} titleId={titleId} />;
};

const PhotoUploadModal = ({
  doc,
  href,
  onClose,
  ...context
}: PhotoUploadModalProps) => {
  const [submitted, setSubmitted] = useState(false);
  const [preview, setPreview] = useState<
    (ImageModalSource & { trigger: HTMLElement }) | null
  >(null);
  const safeHref = safePhotoUploadHref(href, doc.location.href);
  const model = usePhotoUpload(safeHref, () => setSubmitted(true));

  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className="atv-modal-overlay atv-photo-upload-overlay"
      id="atv-photo-upload-modal"
      onClose={() => onClose(submitted)}
      overlayContent={
        preview ? (
          <PosterModal
            alt={preview.alt}
            ariaLabel="图片预览"
            onClose={() => {
              setPreview(null);
              // Restore focus once the workbench surface is active again.
              doc.defaultView?.requestAnimationFrame(() =>
                preview.trigger.focus({ preventScroll: true })
              );
            }}
            src={preview.src}
          />
        ) : null
      }
      preventClose={model.phase === "annotate" && model.busy}
      surfaceClassName="atv-photo-upload-surface"
      surfaceInert={Boolean(preview)}
    >
      <Workbench
        {...context}
        fallbackHref={safeHref}
        model={model}
        onPreview={(src, alt, trigger) => setPreview({ alt, src, trigger })}
      />
    </ModalShell>
  );
};

export { PhotoUploadModal };
