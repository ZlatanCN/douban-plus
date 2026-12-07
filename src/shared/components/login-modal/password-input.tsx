import { IconEye, IconEyeOff } from "./login-icons";

type ToggleablePasswordInputProps = {
  autoComplete: "current-password" | "new-password";
  errorId?: string | undefined;
  hasError: boolean;
  id: string;
  onChange: (value: string) => void;
  onToggleShow?: (() => void) | undefined;
  placeholder: string;
  showPassword: boolean;
  toggleLabel?: string | undefined;
  value: string;
};

const ToggleablePasswordInput = ({
  autoComplete,
  errorId,
  hasError,
  id,
  onChange,
  onToggleShow,
  placeholder,
  showPassword,
  toggleLabel,
  value,
}: ToggleablePasswordInputProps) => (
  <div class={`atv-login-input-shell${hasError ? " is-invalid" : ""}`}>
    {showPassword ? (
      <input
        aria-describedby={hasError ? errorId : undefined}
        aria-invalid={hasError}
        autoComplete={autoComplete}
        class="atv-login-input"
        id={id}
        onInput={(event) => onChange(event.currentTarget.value)}
        placeholder={placeholder}
        type="text"
        value={value}
      />
    ) : (
      <input
        aria-describedby={hasError ? errorId : undefined}
        aria-invalid={hasError}
        autoComplete={autoComplete}
        class="atv-login-input"
        id={id}
        onInput={(event) => onChange(event.currentTarget.value)}
        placeholder={placeholder}
        type="password"
        value={value}
      />
    )}
    {onToggleShow && toggleLabel ? (
      <button
        aria-label={toggleLabel}
        aria-pressed={showPassword}
        class="atv-login-input-icon-btn"
        onClick={onToggleShow}
        type="button"
      >
        {showPassword ? <IconEyeOff /> : <IconEye />}
      </button>
    ) : null}
  </div>
);

export { ToggleablePasswordInput };
