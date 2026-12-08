import { BusyButtonContent } from "@/shared/components/common/loading-spinner";

type LoginSubmitButtonProps = {
  busy: boolean;
  busyLabel: string;
  label: string;
};

const LoginSubmitButton = ({
  busy,
  busyLabel,
  label,
}: LoginSubmitButtonProps) => (
  <button
    aria-busy={busy}
    class="atv-login-primary-btn atv-busy-btn"
    disabled={busy}
    type="submit"
  >
    <BusyButtonContent busy={busy} busyLabel={busyLabel}>
      {label}
    </BusyButtonContent>
  </button>
);

export { LoginSubmitButton };
