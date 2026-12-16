import type { ComponentChildren } from "preact";

type LoadingSpinnerSize = "inline" | "panel" | "media";
type LoadingSpinnerTone = "accent" | "current";

type LoadingSpinnerProps = {
  size?: LoadingSpinnerSize;
  tone?: LoadingSpinnerTone;
};

const LoadingSpinner = ({
  size = "panel",
  tone = "accent",
}: LoadingSpinnerProps) => (
  <span
    aria-hidden="true"
    class="atv-loading-spinner"
    data-size={size}
    data-tone={tone}
  />
);

type BusyButtonContentProps = {
  busy: boolean;
  busyLabel: string;
  children: ComponentChildren;
  tone?: LoadingSpinnerTone;
};

const BusyButtonContent = ({
  busy,
  busyLabel,
  children,
  tone = "current",
}: BusyButtonContentProps) => (
  <>
    <span aria-hidden={busy || undefined} class="atv-busy-btn-label">
      {children}
    </span>
    {busy ? (
      <span class="atv-busy-btn-indicator">
        <LoadingSpinner size="inline" tone={tone} />
        <span class="atv-sr-only">{busyLabel}</span>
      </span>
    ) : null}
  </>
);

export { BusyButtonContent, LoadingSpinner };
export type {
  BusyButtonContentProps,
  LoadingSpinnerProps,
  LoadingSpinnerSize,
  LoadingSpinnerTone,
};
