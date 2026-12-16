import { IconCommentBubble } from "../common/icons";
import { ModalCloseButton } from "./modal-close-button";
import { useModalClose } from "./modal-close-context";

type ModalCommentToolbarProps = {
  buttonRef: { current: HTMLButtonElement | null };
  className: string;
  closeClassName: string;
  closeLabel: string;
  commentLabel: string;
  controls: string;
  count: number | null;
  expanded: boolean;
  onToggle: () => void;
  toggleClassName: string;
  toolbarRef?: { current: HTMLDivElement | null };
};

const ModalCommentToolbar = ({
  buttonRef,
  className,
  closeClassName,
  closeLabel,
  commentLabel,
  controls,
  count,
  expanded,
  onToggle,
  toggleClassName,
  toolbarRef,
}: ModalCommentToolbarProps) => {
  const close = useModalClose();
  const countText = count?.toLocaleString("zh-CN") ?? "";
  const action = `${expanded ? "收起" : "展开"}${commentLabel}`;
  const label = countText
    ? `${action}，${countText} 条${commentLabel}`
    : action;
  return (
    <div
      class={`atv-modal-comment-toolbar ${className}`}
      {...(toolbarRef ? { ref: toolbarRef } : {})}
    >
      <button
        aria-controls={controls}
        aria-expanded={expanded}
        aria-label={label}
        class={`atv-modal-icon-button ${toggleClassName}`}
        onClick={onToggle}
        ref={buttonRef}
        title={label}
        type="button"
      >
        <IconCommentBubble />
        {countText ? (
          <span aria-hidden="true" class="atv-modal-comment-count">
            {countText}
          </span>
        ) : null}
      </button>
      <ModalCloseButton
        ariaLabel={closeLabel}
        className={closeClassName}
        onClick={close}
      />
    </div>
  );
};

export { ModalCommentToolbar };
