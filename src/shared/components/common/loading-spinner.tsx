type LoadingSpinnerProps = {
  size?: "inline" | "panel" | "media";
};

const LoadingSpinner = ({ size = "panel" }: LoadingSpinnerProps) => (
  <span aria-hidden="true" class="atv-loading-spinner" data-size={size} />
);

export { LoadingSpinner };
