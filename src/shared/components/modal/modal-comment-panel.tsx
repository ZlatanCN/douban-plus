import type { ComponentChildren } from "preact";

const ModalCommentPanel = ({
  children,
  className,
  id,
  label,
  open,
}: {
  children: ComponentChildren;
  className: string;
  id: string;
  label: string;
  open: boolean;
}) => (
  <aside
    aria-label={label}
    class={`atv-photo-comments-panel atv-comment-panel-disclosure ${className}`}
    data-panel-open={open}
    id={id}
    inert={!open}
  >
    {children}
  </aside>
);

export { ModalCommentPanel };
