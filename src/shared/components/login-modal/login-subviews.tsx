import { useCallback, useId, useState } from "preact/hooks";

import type { CaptchaProof } from "@/shared/components/captcha/tencent-captcha-frame";
import {
  canRenderCaptcha,
  TencentCaptchaFrame,
} from "@/shared/components/captcha/tencent-captcha-frame";
import { IconCheck } from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";

import { AreaCodePicker } from "./area-code-picker";
import { IconAlertCircle, IconQq, IconWeChat, IconWeibo } from "./login-icons";
import type {
  AgreementEntry,
  AgreementSectionContent,
  OAuthProvider,
  RecoveryChannel,
} from "./passport-api";
import type { PassportCaptchaError } from "./passport-captcha-error";
import { ToggleablePasswordInput } from "./password-input";

type LegalTab = "terms" | "privacy";

type RecoveryStep = "identify" | "verify" | "reset" | "done";

type RecoveryState = {
  areaCode: string;
  areaIso: string;
  channel: RecoveryChannel;
  code: string;
  confirmPassword: string;
  cooldown: number;
  error: string;
  newPassword: string;
  step: RecoveryStep;
  submitting: boolean;
  target: string;
  vtoken: string;
};

const evaluatePasswordStrength = (
  value: string
): { className: string; label: string; level: 0 | 1 | 2 | 3 } => {
  if (!value) {
    return { className: "", label: "未设", level: 0 };
  }
  let score = 0;
  if (value.length >= 8) {
    score += 1;
  }
  if (/[A-Za-z]/u.test(value) && /\d/u.test(value)) {
    score += 1;
  }
  if (/[^A-Za-z0-9]/u.test(value) || value.length >= 12) {
    score += 1;
  }
  if (score <= 1) {
    return { className: "is-weak", label: "弱", level: 1 };
  }
  if (score === 2) {
    return { className: "is-mid", label: "中", level: 2 };
  }
  return { className: "is-strong", label: "强", level: 3 };
};

const RECOVERY_STEPS: readonly { id: RecoveryStep; label: string }[] = [
  { id: "identify", label: "1. 确认账号" },
  { id: "verify", label: "2. 验证码" },
  { id: "reset", label: "3. 新密码" },
];

const recoveryStepIndex = (step: RecoveryStep): number => {
  switch (step) {
    case "identify": {
      return 0;
    }
    case "verify": {
      return 1;
    }
    case "reset": {
      return 2;
    }
    default: {
      return 3;
    }
  }
};

const recoveryStepClass = (
  currentStep: RecoveryStep,
  itemIndex: number
): string => {
  const activeIdx = recoveryStepIndex(currentStep);
  if (activeIdx > itemIndex) {
    return "is-done";
  }
  if (activeIdx === itemIndex) {
    return "is-current";
  }
  return "";
};

const RecoveryStepIdentify = ({
  errorId,
  onAreaCodeChange,
  onChannelChange,
  onRequestCode,
  onTargetChange,
  state,
  targetId,
}: {
  errorId: string;
  onAreaCodeChange: (code: string, iso: string) => void;
  onChannelChange: (channel: RecoveryChannel) => void;
  onRequestCode: () => void;
  onTargetChange: (value: string) => void;
  state: RecoveryState;
  targetId: string;
}) => (
  <form
    class="atv-login-form"
    noValidate
    onSubmit={(event) => {
      event.preventDefault();
      onRequestCode();
    }}
  >
    <div
      aria-label="找回方式"
      class="atv-login-segmented is-two"
      role="tablist"
    >
      <button
        aria-selected={state.channel === "phone"}
        class="atv-login-seg-tab"
        onClick={() => onChannelChange("phone")}
        role="tab"
        type="button"
      >
        手机号找回
      </button>
      <button
        aria-selected={state.channel === "email"}
        class="atv-login-seg-tab"
        onClick={() => onChannelChange("email")}
        role="tab"
        type="button"
      >
        邮箱找回
      </button>
    </div>

    <div class="atv-login-field">
      <label class="atv-login-field-label" htmlFor={targetId}>
        {state.channel === "phone" ? "绑定手机号" : "绑定邮箱"}
      </label>
      <div class={`atv-login-input-shell${state.error ? " is-invalid" : ""}`}>
        {state.channel === "phone" ? (
          <AreaCodePicker
            areaCode={state.areaCode}
            areaIso={state.areaIso}
            disabled={state.submitting}
            onSelect={onAreaCodeChange}
          />
        ) : null}
        {state.channel === "phone" ? (
          <input
            aria-describedby={state.error ? errorId : undefined}
            aria-invalid={Boolean(state.error)}
            class="atv-login-input is-tabular"
            id={targetId}
            inputMode="tel"
            onInput={(event) => onTargetChange(event.currentTarget.value)}
            placeholder="输入账号绑定的手机号"
            type="tel"
            value={state.target}
          />
        ) : (
          <input
            aria-describedby={state.error ? errorId : undefined}
            aria-invalid={Boolean(state.error)}
            class="atv-login-input"
            id={targetId}
            inputMode="email"
            onInput={(event) => onTargetChange(event.currentTarget.value)}
            placeholder="输入账号绑定的邮箱地址"
            type="email"
            value={state.target}
          />
        )}
      </div>
    </div>

    {state.error ? (
      <output class="atv-login-field-error" id={errorId}>
        {state.error}
      </output>
    ) : null}

    <button
      aria-busy={state.submitting}
      class="atv-login-primary-btn atv-busy-btn"
      disabled={state.submitting}
      type="submit"
    >
      <BusyButtonContent busy={state.submitting} busyLabel="正在发送验证码">
        发送重设验证码
      </BusyButtonContent>
    </button>
  </form>
);

const RecoveryStepVerify = ({
  codeId,
  errorId,
  onChangeTarget,
  onCodeChange,
  onRequestCode,
  onVerifyCode,
  state,
}: {
  codeId: string;
  errorId: string;
  onChangeTarget: () => void;
  onCodeChange: (code: string) => void;
  onRequestCode: () => void;
  onVerifyCode: () => void;
  state: RecoveryState;
}) => (
  <form
    class="atv-login-form"
    noValidate
    onSubmit={(event) => {
      event.preventDefault();
      onVerifyCode();
    }}
  >
    <div class="atv-login-aux-row">
      <p class="atv-login-form-hint">
        已发送至{" "}
        {state.channel === "phone"
          ? `${state.areaCode} ${state.target}`
          : state.target}
      </p>
      <button class="atv-login-text-btn" onClick={onChangeTarget} type="button">
        修改接收方式
      </button>
    </div>

    <div class="atv-login-field">
      <label class="atv-login-field-label" htmlFor={codeId}>
        6 位验证码
      </label>
      <div class={`atv-login-input-shell${state.error ? " is-invalid" : ""}`}>
        <input
          aria-describedby={state.error ? errorId : undefined}
          aria-invalid={Boolean(state.error)}
          autoComplete="one-time-code"
          class="atv-login-input is-tabular"
          id={codeId}
          inputMode="numeric"
          maxLength={6}
          onInput={(event) => onCodeChange(event.currentTarget.value)}
          placeholder="输入验证码"
          type="text"
          value={state.code}
        />
        <button
          aria-busy={state.submitting}
          class="atv-login-otp-btn atv-busy-btn"
          disabled={state.submitting || state.cooldown > 0}
          onClick={onRequestCode}
          type="button"
        >
          <BusyButtonContent
            busy={state.submitting}
            busyLabel="正在重新发送验证码"
          >
            {state.cooldown > 0 ? `${state.cooldown}s` : "重新发送"}
          </BusyButtonContent>
        </button>
      </div>
    </div>

    {state.error ? (
      <output class="atv-login-field-error" id={errorId}>
        {state.error}
      </output>
    ) : null}

    <button
      aria-busy={state.submitting}
      class="atv-login-primary-btn atv-busy-btn"
      disabled={state.submitting}
      type="submit"
    >
      <BusyButtonContent busy={state.submitting} busyLabel="正在校验验证码">
        下一步
      </BusyButtonContent>
    </button>
  </form>
);

const RecoveryStepReset = ({
  confirmPassId,
  errorId,
  newPassId,
  onCompleteReset,
  onConfirmPasswordChange,
  onNewPasswordChange,
  onToggleShowPass,
  showPass,
  state,
}: {
  confirmPassId: string;
  errorId: string;
  newPassId: string;
  onCompleteReset: () => void;
  onConfirmPasswordChange: (value: string) => void;
  onNewPasswordChange: (value: string) => void;
  onToggleShowPass: () => void;
  showPass: boolean;
  state: RecoveryState;
}) => {
  const strength = evaluatePasswordStrength(state.newPassword);
  return (
    <form
      class="atv-login-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onCompleteReset();
      }}
    >
      <div class="atv-login-field">
        <label class="atv-login-field-label" htmlFor={newPassId}>
          设置新密码
        </label>
        <ToggleablePasswordInput
          autoComplete="new-password"
          errorId={errorId}
          hasError={Boolean(state.error)}
          id={newPassId}
          onChange={onNewPasswordChange}
          onToggleShow={onToggleShowPass}
          placeholder="至少 8 位字母与数字组合"
          showPassword={showPass}
          toggleLabel={showPass ? "隐藏新密码" : "显示新密码"}
          value={state.newPassword}
        />
        <div class="atv-login-strength-row">
          <div aria-hidden="true" class="atv-login-strength-bars">
            {[1, 2, 3].map((segment) => (
              <span
                class={`atv-login-strength-seg${strength.level >= segment ? ` ${strength.className}` : ""}`}
                key={segment}
              />
            ))}
          </div>
          <span class="atv-login-strength-text">{strength.label}</span>
        </div>
      </div>

      <div class="atv-login-field">
        <label class="atv-login-field-label" htmlFor={confirmPassId}>
          确认新密码
        </label>
        <ToggleablePasswordInput
          autoComplete="new-password"
          errorId={errorId}
          hasError={Boolean(state.error)}
          id={confirmPassId}
          onChange={onConfirmPasswordChange}
          placeholder="再次输入新密码"
          showPassword={showPass}
          value={state.confirmPassword}
        />
      </div>

      {state.error ? (
        <output class="atv-login-field-error" id={errorId}>
          {state.error}
        </output>
      ) : null}

      <button
        aria-busy={state.submitting}
        class="atv-login-primary-btn atv-busy-btn"
        disabled={state.submitting}
        type="submit"
      >
        <BusyButtonContent busy={state.submitting} busyLabel="正在保存新密码">
          完成密码重设
        </BusyButtonContent>
      </button>
    </form>
  );
};

const RecoverySubview = ({
  onAreaCodeChange,
  onChangeTarget,
  onChannelChange,
  onCodeChange,
  onCompleteReset,
  onConfirmPasswordChange,
  onFinishToPassword,
  onNewPasswordChange,
  onRequestCode,
  onTargetChange,
  onVerifyCode,
  state,
}: {
  onAreaCodeChange: (code: string, iso: string) => void;
  onChangeTarget: () => void;
  onChannelChange: (channel: RecoveryChannel) => void;
  onCodeChange: (code: string) => void;
  onCompleteReset: () => void;
  onConfirmPasswordChange: (value: string) => void;
  onFinishToPassword: () => void;
  onNewPasswordChange: (value: string) => void;
  onRequestCode: () => void;
  onTargetChange: (value: string) => void;
  onVerifyCode: () => void;
  state: RecoveryState;
}) => {
  const targetId = useId();
  const codeId = useId();
  const newPassId = useId();
  const confirmPassId = useId();
  const errorId = useId();
  const [showPass, setShowPass] = useState(false);

  if (state.step === "done") {
    return (
      <div class="atv-login-status-hero">
        <div class="atv-login-status-medallion">
          <IconCheck height={22} width={22} />
        </div>
        <h3 class="atv-login-status-title">密码已重设</h3>
        <p class="atv-login-status-desc">
          已为你自动填入账号信息，返回即可使用新密码登录豆瓣
        </p>
        <div class="atv-login-status-actions">
          <button
            class="atv-login-primary-btn is-compact"
            onClick={onFinishToPassword}
            type="button"
          >
            前往密码登录
          </button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <ol aria-label="找回密码步骤" class="atv-login-step-strip">
        {RECOVERY_STEPS.map((stepInfo, index) => (
          <li
            aria-current={state.step === stepInfo.id ? "step" : undefined}
            class={`atv-login-step-item ${recoveryStepClass(state.step, index)}`}
            key={stepInfo.id}
          >
            <div class="atv-login-step-bar">
              <div class="atv-login-step-bar-fill" />
            </div>
            <span class="atv-login-step-name">{stepInfo.label}</span>
          </li>
        ))}
      </ol>

      {state.step === "identify" ? (
        <RecoveryStepIdentify
          errorId={errorId}
          onAreaCodeChange={onAreaCodeChange}
          onChannelChange={onChannelChange}
          onRequestCode={onRequestCode}
          onTargetChange={onTargetChange}
          state={state}
          targetId={targetId}
        />
      ) : null}

      {state.step === "verify" ? (
        <RecoveryStepVerify
          codeId={codeId}
          errorId={errorId}
          onChangeTarget={onChangeTarget}
          onCodeChange={onCodeChange}
          onRequestCode={onRequestCode}
          onVerifyCode={onVerifyCode}
          state={state}
        />
      ) : null}

      {state.step === "reset" ? (
        <RecoveryStepReset
          confirmPassId={confirmPassId}
          errorId={errorId}
          newPassId={newPassId}
          onCompleteReset={onCompleteReset}
          onConfirmPasswordChange={onConfirmPasswordChange}
          onNewPasswordChange={onNewPasswordChange}
          onToggleShowPass={() => setShowPass((current) => !current)}
          showPass={showPass}
          state={state}
        />
      ) : null}
    </div>
  );
};

const SmsHelpSubview = ({
  onSwitchToPassword,
  onSwitchToQr,
}: {
  onSwitchToPassword: () => void;
  onSwitchToQr: () => void;
}) => (
  <div>
    <ul class="atv-login-help-list">
      <li class="atv-login-help-item">
        <p class="atv-login-help-item-title">检查短信拦截与黑名单</p>
        <p class="atv-login-help-item-desc">
          系统短信拦截箱或运营商退订记录可能屏蔽豆瓣验证码，请检查拦截箱后重新获取。
        </p>
      </li>
      <li class="atv-login-help-item">
        <p class="atv-login-help-item-title">核对国际区号与号码格式</p>
        <p class="atv-login-help-item-desc">
          中国港澳台或海外手机号需选择对应国际区号，并去掉首位前导 0。
        </p>
      </li>
      <li class="atv-login-help-item">
        <p class="atv-login-help-item-title">高频请求触发短暂冷却</p>
        <p class="atv-login-help-item-desc">
          若短时间内连续发送超过上限，可等待 1 分钟，或直接改用扫码与密码登录。
        </p>
      </li>
    </ul>
    <div class="atv-login-help-actions">
      <button
        class="atv-login-primary-btn is-compact"
        onClick={onSwitchToQr}
        type="button"
      >
        改用扫码登录
      </button>
      <button
        class="atv-login-ghost-btn"
        onClick={onSwitchToPassword}
        type="button"
      >
        使用密码登录
      </button>
    </div>
  </div>
);

const LEGAL_SKEL_STYLES = [
  { width: "68%" },
  { width: "100%" },
  { width: "92%" },
  { width: "84%" },
  { width: "100%" },
];

const renderLegalContent = ({
  entries,
  error,
  loading,
  onRetry,
}: {
  entries: readonly AgreementEntry[];
  error: string;
  loading: boolean;
  onRetry: () => void;
}) => {
  if (loading) {
    return (
      <div class="atv-login-skel-form">
        <output class="atv-sr-only">正在载入协议全文</output>
        {LEGAL_SKEL_STYLES.map((style, idx) => (
          <div
            class="atv-skeleton-block atv-login-skel-line"
            key={idx}
            style={style}
          />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <div class="atv-login-status-hero">
        <div class="atv-login-status-medallion is-danger">
          <IconAlertCircle />
        </div>
        <h3 class="atv-login-status-title">协议内容暂不可用</h3>
        <p class="atv-login-status-desc">{error}</p>
        <div class="atv-login-status-actions">
          <button
            class="atv-login-primary-btn is-compact"
            onClick={onRetry}
            type="button"
          >
            重新载入
          </button>
        </div>
      </div>
    );
  }
  return (
    <div class="atv-login-legal-scroll">
      {entries.map((entry, index) =>
        entry.heading ? (
          <h3 key={index}>{entry.text}</h3>
        ) : (
          <p key={index}>{entry.text}</p>
        )
      )}
    </div>
  );
};

const LegalReaderSubview = ({
  activeTab,
  content,
  error,
  loading,
  onRetry,
  onSelectTab,
}: {
  activeTab: LegalTab;
  content: AgreementSectionContent | null;
  error: string;
  loading: boolean;
  onRetry: () => void;
  onSelectTab: (tab: LegalTab) => void;
}) => {
  let entries: AgreementEntry[] = [];
  if (content !== null) {
    entries = activeTab === "privacy" ? content.privacy : content.terms;
  }

  return (
    <div>
      <div class="atv-login-segmented is-two" role="tablist">
        <button
          aria-selected={activeTab === "terms"}
          class="atv-login-seg-tab"
          onClick={() => onSelectTab("terms")}
          role="tab"
          type="button"
        >
          豆瓣使用协议
        </button>
        <button
          aria-selected={activeTab === "privacy"}
          class="atv-login-seg-tab"
          onClick={() => onSelectTab("privacy")}
          role="tab"
          type="button"
        >
          个人信息保护政策
        </button>
      </div>
      {renderLegalContent({ entries, error, loading, onRetry })}
    </div>
  );
};

const CaptchaSubview = ({
  challenge,
  doc,
  onCancel,
  onSolved,
}: {
  challenge: PassportCaptchaError;
  doc: Document;
  onCancel: () => void;
  onSolved: (proof: CaptchaProof) => void;
}) => {
  const [failed, setFailed] = useState(false);
  const canRender = canRenderCaptcha(challenge.appId, challenge.scriptUrl, doc);

  const handleFail = useCallback(() => {
    setFailed(true);
  }, []);

  return (
    <div class="atv-login-captcha-panel">
      <p class="atv-login-form-hint">
        当前请求触发了豆瓣安全验证，完成验证后将自动继续刚才的操作。
      </p>
      {canRender && !failed ? (
        <div class="atv-login-captcha-frame-wrap">
          <TencentCaptchaFrame
            appId={challenge.appId}
            className="atv-login-captcha-frame"
            doc={doc}
            onFail={handleFail}
            onSuccess={onSolved}
            scriptUrl={challenge.scriptUrl}
          />
        </div>
      ) : (
        <div class="atv-login-status-hero">
          <div class="atv-login-status-medallion is-danger">
            <IconAlertCircle />
          </div>
          <h3 class="atv-login-status-title">安全验证组件加载失败</h3>
          <p class="atv-login-status-desc">
            可切换为豆瓣 App 扫码登录，或在新窗口完成验证后返回页面。
          </p>
        </div>
      )}
      <div class="atv-login-status-actions">
        {!canRender || failed ? (
          <a
            class="atv-login-ghost-btn"
            href={challenge.nativeUrl}
            rel="noopener noreferrer"
            target="_blank"
          >
            新窗口完成验证
          </a>
        ) : null}
        <button class="atv-login-ghost-btn" onClick={onCancel} type="button">
          取消验证
        </button>
      </div>
    </div>
  );
};

const OAUTH_META: Record<
  OAuthProvider,
  { accentClass: string; label: string }
> = {
  qq: { accentClass: "is-qq", label: "QQ" },
  wechat: { accentClass: "", label: "微信" },
  weibo: { accentClass: "is-weibo", label: "微博" },
};

const OAuthIcon = ({ provider }: { provider: OAuthProvider }) => {
  if (provider === "wechat") {
    return <IconWeChat />;
  }
  if (provider === "weibo") {
    return <IconWeibo />;
  }
  return <IconQq />;
};

const OAuthPendingSubview = ({
  blocked,
  onBack,
  onRetryOpen,
  provider,
}: {
  blocked: boolean;
  onBack: () => void;
  onRetryOpen: () => void;
  provider: OAuthProvider;
}) => {
  const meta = OAUTH_META[provider];

  return (
    <div class="atv-login-status-hero">
      <div class={`atv-login-status-medallion ${meta.accentClass}`.trim()}>
        <OAuthIcon provider={provider} />
      </div>
      <h3 class="atv-login-status-title">
        {blocked
          ? `未成功打开${meta.label}授权窗口`
          : `已在授权窗口打开${meta.label}登录`}
      </h3>
      <p class="atv-login-status-desc">
        {blocked
          ? "浏览器拦截了弹出授权窗口，点击下方按钮再次打开并授权，当前页面不会被跳转。"
          : `请在弹出的${meta.label}授权窗口中确认登录，完成后当前弹窗会自动同步。`}
      </p>
      <div class="atv-login-status-actions">
        <button
          class="atv-login-primary-btn is-compact"
          onClick={onRetryOpen}
          type="button"
        >
          {blocked ? "打开授权窗口" : "重新打开授权窗口"}
        </button>
        <button class="atv-login-ghost-btn" onClick={onBack} type="button">
          返回其他登录方式
        </button>
      </div>
    </div>
  );
};

export {
  CaptchaSubview,
  evaluatePasswordStrength,
  LegalReaderSubview,
  OAuthPendingSubview,
  RecoverySubview,
  SmsHelpSubview,
};
export type { LegalTab, RecoveryState, RecoveryStep };
