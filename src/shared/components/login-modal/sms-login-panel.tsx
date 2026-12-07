import { useId } from "preact/hooks";

import { BusyButtonContent } from "@/shared/components/common/loading-spinner";

import { AreaCodePicker } from "./area-code-picker";

type SmsLoginPanelProps = {
  areaCode: string;
  areaIso: string;
  code: string;
  cooldown: number;
  error: string;
  onAreaCodeChange: (code: string, iso: string) => void;
  onCodeChange: (code: string) => void;
  onOpenHelp: () => void;
  onPhoneChange: (phone: string) => void;
  onSendCode: () => void;
  onSubmit: () => void;
  phone: string;
  sendingCode: boolean;
  submitting: boolean;
};

const SmsLoginPanel = ({
  areaCode,
  areaIso,
  code,
  cooldown,
  error,
  onAreaCodeChange,
  onCodeChange,
  onOpenHelp,
  onPhoneChange,
  onSendCode,
  onSubmit,
  phone,
  sendingCode,
  submitting,
}: SmsLoginPanelProps) => {
  const phoneId = useId();
  const otpId = useId();
  const errorId = useId();
  const busy = sendingCode || submitting;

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
        <label class="atv-login-field-label" htmlFor={phoneId}>
          手机号
        </label>
        <div class={`atv-login-input-shell${error ? " is-invalid" : ""}`}>
          <AreaCodePicker
            areaCode={areaCode}
            areaIso={areaIso}
            disabled={busy}
            onSelect={onAreaCodeChange}
          />
          <input
            aria-describedby={error ? errorId : undefined}
            aria-invalid={Boolean(error)}
            autoComplete="tel-national"
            class="atv-login-input is-tabular"
            id={phoneId}
            inputMode="tel"
            onInput={(event) => onPhoneChange(event.currentTarget.value)}
            placeholder="输入手机号"
            type="tel"
            value={phone}
          />
        </div>
      </div>

      <div class="atv-login-field">
        <div class="atv-login-field-label-row">
          <label class="atv-login-field-label" htmlFor={otpId}>
            6 位验证码
          </label>
          <button class="atv-login-text-btn" onClick={onOpenHelp} type="button">
            收不到验证码？
          </button>
        </div>
        <div class={`atv-login-input-shell${error ? " is-invalid" : ""}`}>
          <input
            aria-describedby={error ? errorId : undefined}
            aria-invalid={Boolean(error)}
            autoComplete="one-time-code"
            class="atv-login-input is-tabular"
            id={otpId}
            inputMode="numeric"
            maxLength={6}
            onInput={(event) => onCodeChange(event.currentTarget.value)}
            placeholder="输入 6 位数字验证码"
            type="text"
            value={code}
          />
          <button
            aria-busy={sendingCode}
            class="atv-login-otp-btn atv-busy-btn"
            disabled={sendingCode || cooldown > 0}
            onClick={onSendCode}
            type="button"
          >
            <BusyButtonContent busy={sendingCode} busyLabel="正在发送验证码">
              {cooldown > 0 ? `${cooldown}s` : "获取验证码"}
            </BusyButtonContent>
          </button>
        </div>
      </div>

      {error ? (
        <output class="atv-login-field-error" id={errorId}>
          {error}
        </output>
      ) : (
        <p class="atv-login-form-hint">未注册手机号验证后将自动注册豆瓣账号</p>
      )}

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

export { SmsLoginPanel };
