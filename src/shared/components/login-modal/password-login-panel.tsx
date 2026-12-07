import { useId } from "preact/hooks";

import { BusyButtonContent } from "@/shared/components/common/loading-spinner";

import { AreaCodePicker } from "./area-code-picker";
import { ToggleablePasswordInput } from "./password-input";

type PasswordLoginPanelProps = {
  account: string;
  areaCode: string;
  areaIso: string;
  error: string;
  onAccountChange: (account: string) => void;
  onAreaCodeChange: (code: string, iso: string) => void;
  onOpenRecovery: () => void;
  onPasswordChange: (password: string) => void;
  onSubmit: () => void;
  onSwitchToQr: () => void;
  onToggleOverseas: () => void;
  onToggleShowPassword: () => void;
  overseasMode: boolean;
  password: string;
  showPassword: boolean;
  submitting: boolean;
  switchToQrSuggested: boolean;
};

const PasswordLoginPanel = ({
  account,
  areaCode,
  areaIso,
  error,
  onAccountChange,
  onAreaCodeChange,
  onOpenRecovery,
  onPasswordChange,
  onSubmit,
  onSwitchToQr,
  onToggleOverseas,
  onToggleShowPassword,
  overseasMode,
  password,
  showPassword,
  submitting,
  switchToQrSuggested,
}: PasswordLoginPanelProps) => {
  const accountId = useId();
  const passwordId = useId();
  const errorId = useId();

  return (
    <form
      class="atv-login-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div class="atv-login-field">
        <div class="atv-login-field-label-row">
          <label class="atv-login-field-label" htmlFor={accountId}>
            {overseasMode ? "海外手机号" : "手机号 / 邮箱"}
          </label>
          <button
            class="atv-login-text-btn"
            onClick={onToggleOverseas}
            type="button"
          >
            {overseasMode ? "手机号或邮箱" : "海外手机登录"}
          </button>
        </div>
        <div class={`atv-login-input-shell${error ? " is-invalid" : ""}`}>
          {overseasMode ? (
            <AreaCodePicker
              areaCode={areaCode}
              areaIso={areaIso}
              disabled={submitting}
              onSelect={onAreaCodeChange}
            />
          ) : null}
          {overseasMode ? (
            <input
              aria-describedby={error ? errorId : undefined}
              aria-invalid={Boolean(error)}
              autoComplete="tel-national"
              class="atv-login-input is-tabular"
              id={accountId}
              inputMode="tel"
              onInput={(event) => onAccountChange(event.currentTarget.value)}
              placeholder="输入海外手机号"
              type="tel"
              value={account}
            />
          ) : (
            <input
              aria-describedby={error ? errorId : undefined}
              aria-invalid={Boolean(error)}
              autoComplete="username"
              class="atv-login-input"
              id={accountId}
              inputMode="text"
              onInput={(event) => onAccountChange(event.currentTarget.value)}
              placeholder="手机号或邮箱地址"
              type="text"
              value={account}
            />
          )}
        </div>
      </div>

      <div class="atv-login-field">
        <div class="atv-login-field-label-row">
          <label class="atv-login-field-label" htmlFor={passwordId}>
            密码
          </label>
          <button
            class="atv-login-text-btn is-accent"
            onClick={onOpenRecovery}
            type="button"
          >
            忘记密码？
          </button>
        </div>
        <ToggleablePasswordInput
          autoComplete="current-password"
          errorId={errorId}
          hasError={Boolean(error)}
          id={passwordId}
          onChange={onPasswordChange}
          onToggleShow={onToggleShowPassword}
          placeholder="输入登录密码"
          showPassword={showPassword}
          toggleLabel={showPassword ? "隐藏密码" : "显示密码"}
          value={password}
        />
      </div>

      {error ? (
        <div class="atv-login-aux-row">
          <output class="atv-login-field-error" id={errorId}>
            {error}
          </output>
          {switchToQrSuggested ? (
            <button
              class="atv-login-text-btn is-accent"
              onClick={onSwitchToQr}
              type="button"
            >
              切换扫码登录
            </button>
          ) : null}
        </div>
      ) : null}

      <button
        aria-busy={submitting}
        class="atv-login-primary-btn atv-busy-btn"
        disabled={submitting}
        type="submit"
      >
        <BusyButtonContent busy={submitting} busyLabel="正在登录豆瓣">
          登录豆瓣
        </BusyButtonContent>
      </button>
    </form>
  );
};

export { PasswordLoginPanel };
