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
        <svg
          aria-hidden="true"
          width="17"
          height="17"
          viewBox="0 0 20 20"
          fill="none"
        >
          <path
            d="M16.75 9.1c0 3.02-2.98 5.47-6.65 5.47-.56 0-1.1-.05-1.61-.16l-3.28 1.53.54-2.68A5.12 5.12 0 0 1 3.45 9.1c0-3.03 2.98-5.48 6.65-5.48s6.65 2.45 6.65 5.48Z"
            stroke="currentColor"
            stroke-width="1.4"
            stroke-linejoin="round"
          />
        </svg>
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
