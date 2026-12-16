import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalShell } from "@/shared/components/modal";
import {
  animateModalPosition,
  modalEndTransform,
  modalFrameTransform,
} from "@/shared/components/modal/layout-motion";
import { ModalCommentPanel } from "@/shared/components/modal/modal-comment-panel";
import { ModalCommentToolbar } from "@/shared/components/modal/modal-comment-toolbar";
import { retryDoubanImage } from "@/shared/utils/douban-image-url";
import { stopMotionAnimation } from "@/shared/utils/springs";

type PhotoViewerSource = {
  aspectRatio?: number;
  href: string;
  origin?: HTMLElement;
  src: string;
};

type PhotoViewerProps = {
  count: number | null;
  detailPreviewSrc: string;
  fullImageSrc: string;
  label: string;
  onClose: () => void;
  photo: PhotoViewerSource;
  previewSrc: string;
  renderResponses: (open: boolean) => ComponentChildren;
};

const PhotoViewer = ({
  count,
  detailPreviewSrc,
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
  const [failedSources, setFailedSources] = useState<string[]>([]);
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
    width,
    height,
  }: {
    width: number;
    height: number;
  }): void => {
    const ratio = width / height;
    if (
      Number.isFinite(ratio) &&
      ratio > 0 &&
      Math.abs(ratio - aspectRatio) > 0.01
    ) {
      const from = measureLayout();
      setLayout((current) => ({ ...current, aspectRatio: ratio, from }));
    }
  };

  const upgradeSrc = [fullImageSrc, detailPreviewSrc].find(
    (src) => src && src !== previewSrc && !failedSources.includes(src)
  );
  const imageReady = Boolean(upgradeSrc && upgradeSrc === loadedSource);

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
          commentLabel="回应"
          controls="atv-photo-viewer-responses"
          count={count}
          expanded={open}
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
            <SafeImage
              alt={imageReady ? "" : label}
              className="atv-photo-viewer-image is-preview"
              fallback={null}
              loading="eager"
              onLoad={(dimensions) => {
                if (!imageReady) {
                  updateNaturalRatio(dimensions);
                }
              }}
              src={previewSrc}
            />
            {upgradeSrc ? (
              <img
                alt={imageReady ? label : ""}
                class="atv-photo-viewer-image is-full"
                key={upgradeSrc}
                onError={(event) => {
                  if (!retryDoubanImage(event.currentTarget)) {
                    setFailedSources((failed) => [...failed, upgradeSrc]);
                  }
                }}
                onLoad={({ currentTarget }) => {
                  updateNaturalRatio({
                    height: currentTarget.naturalHeight,
                    width: currentTarget.naturalWidth,
                  });
                  setLoadedSource(upgradeSrc);
                }}
                src={upgradeSrc}
              />
            ) : null}
          </div>
        </div>

        <div class="atv-photo-viewer-panel-region">
          <ModalCommentPanel
            className="atv-photo-viewer-panel"
            id="atv-photo-viewer-responses"
            label="照片回应"
            open={open}
          >
            {renderResponses(open)}
          </ModalCommentPanel>
        </div>
      </div>
    </ModalShell>
  );
};

export { PhotoViewer };
export type { PhotoViewerSource };
