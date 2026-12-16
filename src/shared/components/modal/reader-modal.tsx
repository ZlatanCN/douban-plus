import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { stopMotionAnimation } from "@/shared/utils/springs";

import {
  animateModalPosition,
  modalEndTransform,
  modalStartTransform,
} from "./layout-motion";
import { ModalCommentPanel } from "./modal-comment-panel";
import { ModalCommentToolbar } from "./modal-comment-toolbar";
import { ModalShell } from "./modal-shell";
import { useArticleImagePreview } from "./use-article-image-preview";

const ReaderModal = ({
  articleLabel,
  children,
  closeLabel,
  commentCount,
  commentLabel,
  header,
  id,
  onClose,
  renderComments,
  titleId,
}: {
  articleLabel: string;
  children: ComponentChildren;
  closeLabel: string;
  commentCount: number | null;
  commentLabel: string;
  header: ComponentChildren;
  id: string;
  onClose: () => void;
  renderComments: (open: boolean) => ComponentChildren;
  titleId: string;
}) => {
  const [layout, setLayout] = useState<{
    open: boolean;
    header: DOMRect | null;
    article: DOMRect | null;
  }>({ open: false, header: null, article: null });
  const headerRef = useRef<HTMLElement>(null);
  const { articleRef, imagePreview } = useArticleImagePreview<HTMLElement>();
  const toggleRef = useRef<HTMLButtonElement>(null);
  const { open } = layout;
  const commentsId = `${id}-comments`;

  useLayoutEffect(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const headerAnimation = animateModalPosition(
      headerRef.current,
      layout.header,
      modalEndTransform,
      reducedMotion
    );
    const articleAnimation = animateModalPosition(
      articleRef.current,
      layout.article,
      modalStartTransform,
      reducedMotion
    );
    return () => {
      if (headerAnimation) {
        stopMotionAnimation(headerAnimation);
      }
      if (articleAnimation) {
        stopMotionAnimation(articleAnimation);
      }
    };
  }, [articleRef, layout]);

  const toggle = () => {
    const headerRect = headerRef.current?.getBoundingClientRect() ?? null;
    const articleRect = articleRef.current?.getBoundingClientRect() ?? null;
    if (open) {
      toggleRef.current?.focus({ preventScroll: true });
    }
    setLayout({ article: articleRect, header: headerRect, open: !open });
  };

  return (
    <>
      <ModalShell
        ariaLabelledBy={titleId}
        className="atv-modal-overlay atv-reader-overlay"
        id={id}
        onClose={onClose}
        onEscape={() => {
          if (!open) {
            return false;
          }
          toggle();
          return true;
        }}
        surfaceClassName="atv-reader-surface"
        surfaceMotion="fade"
      >
        <section class="atv-reader-layout" data-comments-open={open}>
          <header class="atv-reader-header" ref={headerRef}>
            <div class="atv-reader-heading">
              {header}
              <ModalCommentToolbar
                buttonRef={toggleRef}
                className="atv-reader-tools"
                closeClassName="atv-reader-close"
                closeLabel={closeLabel}
                commentLabel={commentLabel}
                controls={commentsId}
                count={commentCount}
                expanded={open}
                onToggle={toggle}
                toggleClassName="atv-reader-toggle"
              />
            </div>
          </header>
          <main
            aria-label={articleLabel}
            class="atv-reader-article"
            ref={articleRef}
          >
            {children}
          </main>
          <ModalCommentPanel
            className="atv-reader-comments"
            id={commentsId}
            label={commentLabel}
            open={open}
          >
            {renderComments(open)}
          </ModalCommentPanel>
        </section>
      </ModalShell>
      {imagePreview}
    </>
  );
};

export { ReaderModal };
