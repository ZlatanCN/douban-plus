import type { ComponentChildren, TargetedEvent } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { ModalShell } from "@/shared/components/modal";
import {
  animateModalPosition,
  modalEndTransform,
  modalFrameTransform,
} from "@/shared/components/modal/layout-motion";
import { ModalCommentToolbar } from "@/shared/components/modal/modal-comment-toolbar";
import { stopMotionAnimation } from "@/shared/utils/springs";

type PhotoViewerSource = {
  aspectRatio?: number;
  href: string;
  origin?: HTMLElement;
  src: string;
};

type PhotoViewerProps = {
  count: number | null;
  fullImageSrc: string;
  label: string;
  onClose: () => void;
  photo: PhotoViewerSource;
  previewSrc: string;
  renderResponses: (open: boolean) => ComponentChildren;
};

const PhotoViewer = ({
  count,
  fullImageSrc,
  label,
  onClose,
  photo,
  previewSrc,
  renderResponses,
}: PhotoViewerProps) => {
  const [layout, setLayout] = useState<{
    aspectRatio: number;
    from: { frame: DOMRect | null; toolbar: DOMRect | null } | null;
    open: boolean;
  }>({
    aspectRatio: photo.aspectRatio || 1,
    from: null,
    open: false,
  });
  const { aspectRatio, open } = layout;
  const { origin } = photo;
  const [loadedSource, setLoadedSource] = useState("");
  const [failedSource, setFailedSource] = useState("");
  const frameRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const frameFrom =
      layout.from?.frame ??
      (origin?.querySelector("img") ?? origin)?.getBoundingClientRect();
    const frameAnimation = animateModalPosition(
      frameRef.current,
      frameFrom,
      modalFrameTransform,
      reducedMotion
    );
    const toolbarAnimation = animateModalPosition(
      toolbarRef.current,
      layout.from?.toolbar,
      modalEndTransform,
      reducedMotion
    );
    return () => {
      if (frameAnimation) {
        stopMotionAnimation(frameAnimation);
      }
      if (toolbarAnimation) {
        stopMotionAnimation(toolbarAnimation);
      }
    };
  }, [layout, origin]);

  const measureLayout = () => ({
    frame: frameRef.current?.getBoundingClientRect() ?? null,
    toolbar: toolbarRef.current?.getBoundingClientRect() ?? null,
  });

  const toggleResponses = (): void => {
    const from = measureLayout();
    if (open) {
      toggleRef.current?.focus({ preventScroll: true });
    }
    setLayout((current) => ({ ...current, from, open: !current.open }));
  };

  const updateNaturalRatio = ({
    currentTarget: image,
  }: TargetedEvent<HTMLImageElement>): void => {
    const ratio = image.naturalWidth / image.naturalHeight;
    if (
      Number.isFinite(ratio) &&
      ratio > 0 &&
      Math.abs(ratio - aspectRatio) > 0.01
    ) {
      const from = measureLayout();
      setLayout((current) => ({ ...current, aspectRatio: ratio, from }));
    }
  };

  const showFullImage = Boolean(
    fullImageSrc && fullImageSrc !== previewSrc && fullImageSrc !== failedSource
  );
  const imageReady = showFullImage && fullImageSrc === loadedSource;
  const showResponsesLabel =
    count === null ? "展开回应" : `展开回应，${count} 条`;
  const responsesLabel = open ? "收起回应" : showResponsesLabel;

  return (
    <ModalShell
      ariaLabel={label}
      className="atv-modal-overlay atv-photo-viewer-overlay"
      id="atv-photo-comments-modal"
      onClose={() => {
        onClose();
        origin?.focus({ preventScroll: true });
      }}
      onEscape={() => {
        if (!open) {
          return false;
        }
        toggleResponses();
        return true;
      }}
      surfaceClassName="atv-photo-viewer-surface"
      surfaceMotion="fade"
    >
      <div
        class="atv-photo-viewer"
        data-responses-open={open}
        style={{ "--atv-photo-viewer-ratio": aspectRatio }}
      >
        <ModalCommentToolbar
          buttonRef={toggleRef}
          className="atv-photo-viewer-toolbar"
          closeClassName="atv-photo-viewer-close"
          closeLabel="关闭照片"
          controls="atv-photo-viewer-responses"
          expanded={open}
          label={responsesLabel}
          onToggle={toggleResponses}
          toggleClassName="atv-photo-viewer-toggle"
          toolbarRef={toolbarRef}
        />

        <div class="atv-photo-viewer-stage">
          <div
            class="atv-photo-viewer-frame"
            data-image-ready={imageReady}
            ref={frameRef}
          >
            <img
              alt={imageReady ? "" : label}
              class="atv-photo-viewer-image is-preview"
              onLoad={updateNaturalRatio}
              src={previewSrc}
            />
            {showFullImage ? (
              <img
                alt={imageReady ? label : ""}
                class="atv-photo-viewer-image is-full"
                onError={() => setFailedSource(fullImageSrc)}
                onLoad={(event) => {
                  updateNaturalRatio(event);
                  setLoadedSource(fullImageSrc);
                }}
                src={fullImageSrc}
              />
            ) : null}
          </div>
        </div>

        <div class="atv-photo-viewer-panel-region">
          <aside
            aria-label="照片回应"
            class="atv-photo-comments-panel atv-comment-panel-disclosure atv-photo-viewer-panel"
            data-panel-open={open}
            id="atv-photo-viewer-responses"
            inert={!open}
          >
            {renderResponses(open)}
          </aside>
        </div>
      </div>
    </ModalShell>
  );
};

export { PhotoViewer };
export type { PhotoViewerSource };
