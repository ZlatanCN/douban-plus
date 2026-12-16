import { IconClose } from "@/shared/components/common/icons";

type ModalCloseButtonProps = {
  ariaLabel: string;
  autoFocus?: boolean;
  className?: string;
  disabled?: boolean;
  onClick: () => void;
  size?: 16 | 18 | 22;
};

const ModalCloseButton = ({
  ariaLabel,
  autoFocus,
  className = "atv-modal-close",
  disabled,
  onClick,
  size = 16,
}: ModalCloseButtonProps) => {
  const buttonClass =
    className === "atv-modal-close"
      ? className
      : `atv-modal-close ${className}`;
  return (
    <button
      aria-label={ariaLabel}
      autoFocus={autoFocus}
      class={buttonClass}
      disabled={disabled}
      onClick={onClick}
      type="button"
    >
      <IconClose aria-hidden="true" size={size} />
    </button>
  );
};

export { ModalCloseButton };
