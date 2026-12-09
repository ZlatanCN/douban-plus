import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import type { CaptchaProof } from "@/shared/components/captcha/tencent-captcha-frame";
import { IconCheck, LogoDouban } from "@/shared/components/common/icons";
import {
  IconQq,
  IconWeChat,
  IconWeibo,
} from "@/shared/components/common/social-icons";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

import { DEFAULT_AREA_CODE } from "./area-codes";
import { IconBack } from "./login-icons";
import { watchLoginSession } from "./login-session";
import type { LegalTab, RecoveryState } from "./login-subviews";
import {
  CaptchaSubview,
  LegalReaderSubview,
  OAuthPendingSubview,
  RecoverySubview,
  SmsHelpSubview,
} from "./login-subviews";
import type { OAuthProvider, RecoveryChannel } from "./passport-api";
import {
  buildOAuthUrl,
  completeRecovery,
  loginWithPassword,
  requestRecoveryCode,
  requestSmsCode,
  verifyRecoveryCode,
  verifySmsLogin,
} from "./passport-api";
import { PassportCaptchaError } from "./passport-captcha-error";
import { PasswordLoginPanel } from "./password-login-panel";
import { QrLoginPanel } from "./qr-login-panel";
import { SmsLoginPanel } from "./sms-login-panel";
import {
  extractPassportError,
  useCooldown,
  useLegalAgreement,
  useQrLoginController,
} from "./use-login-modal";

type LoginModalProps = {
  onAuthenticated?: () => void;
  onClose: () => void;
};

type LoginTab = "qr" | "sms" | "password";

type ActiveSubview =
  | null
  | { kind: "recovery" }
  | { kind: "smsHelp" }
  | { kind: "legal"; tab: LegalTab }
  | {
      kind: "captcha";
      challenge: PassportCaptchaError;
      returnTo: ActiveSubview;
      retry: (proof: CaptchaProof) => Promise<void>;
    }
  | { kind: "oauth"; provider: OAuthProvider; blocked: boolean };

const COOLDOWN_SECONDS = 60;

const INITIAL_RECOVERY_STATE: RecoveryState = {
  areaCode: DEFAULT_AREA_CODE.code,
  areaIso: DEFAULT_AREA_CODE.iso,
  channel: "phone",
  code: "",
  confirmPassword: "",
  cooldown: 0,
  error: "",
  newPassword: "",
  step: "identify",
  submitting: false,
  target: "",
  vtoken: "",
};

const HEADER_META: Record<
  Exclude<ActiveSubview, null>["kind"],
  { subtitle: string; title: string }
> = {
  captcha: { subtitle: "完成校验后自动继续当前操作", title: "安全验证" },
  legal: { subtitle: "阅读完整协议而不离开当前页面", title: "豆瓣协议与隐私" },
  oauth: { subtitle: "独立弹窗安全完成第三方授权", title: "第三方授权登录" },
  recovery: { subtitle: "完成身份核验后即可使用新密码", title: "重设密码" },
  smsHelp: { subtitle: "常见短信延迟与拦截排查建议", title: "收不到验证码" },
};

const LoginModalBody = ({
  activeTab,
  onAuthenticated,
  onChangeTab,
  onSetSubview,
  subview,
}: {
  activeTab: LoginTab;
  onAuthenticated?: (() => void) | undefined;
  onChangeTab: (tab: LoginTab) => void;
  onSetSubview: (next: ActiveSubview) => void;
  subview: ActiveSubview;
}) => {
  const modalClose = useModalClose();
  const rootRef = useRef<HTMLDivElement>(null);
  const notifiedRef = useRef(false);
  const [authenticatedDone, setAuthenticatedDone] = useState(false);

  const [smsAreaCode, setSmsAreaCode] = useState(DEFAULT_AREA_CODE.code);
  const [smsAreaIso, setSmsAreaIso] = useState(DEFAULT_AREA_CODE.iso);
  const [smsPhone, setSmsPhone] = useState("");
  const [smsCode, setSmsCode] = useState("");
  const [smsCooldown, setSmsCooldown] = useCooldown(0);
  const [smsSending, setSmsSending] = useState(false);
  const [smsSubmitting, setSmsSubmitting] = useState(false);
  const [smsError, setSmsError] = useState("");

  const [overseasMode, setOverseasMode] = useState(false);
  const [pwAreaCode, setPwAreaCode] = useState(DEFAULT_AREA_CODE.code);
  const [pwAreaIso, setPwAreaIso] = useState(DEFAULT_AREA_CODE.iso);
  const [pwAccount, setPwAccount] = useState("");
  const [pwPassword, setPwPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [pwSubmitting, setPwSubmitting] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwSwitchToQr, setPwSwitchToQr] = useState(false);

  const [recovery, setRecovery] = useState<RecoveryState>(
    INITIAL_RECOVERY_STATE
  );
  const [recoveryCooldown, setRecoveryCooldown] = useCooldown(0);
  const [liveStatus, setLiveStatus] = useState("");

  const completeAuthentication = useCallback(() => {
    setAuthenticatedDone(true);
    setLiveStatus("登录成功");
  }, []);

  useEffect(() => {
    if (!authenticatedDone || notifiedRef.current) {
      return;
    }
    notifiedRef.current = true;
    onAuthenticated?.();
    modalClose();
  }, [authenticatedDone, modalClose, onAuthenticated]);

  useEffect(() => {
    const activeDoc = rootRef.current?.ownerDocument ?? document;
    return watchLoginSession(activeDoc, completeAuthentication);
  }, [completeAuthentication]);

  const qr = useQrLoginController(
    activeTab === "qr" && subview === null && !authenticatedDone,
    completeAuthentication
  );
  const legal = useLegalAgreement(subview?.kind === "legal");

  const runGuardedWithCaptcha = async ({
    onError,
    returnTo = null,
    setBusy,
    task,
  }: {
    onError: (error: unknown) => void;
    returnTo?: ActiveSubview;
    setBusy: (busy: boolean) => void;
    task: (captcha?: CaptchaProof) => Promise<void>;
  }): Promise<void> => {
    const attempt = async (captcha?: CaptchaProof) => {
      setBusy(true);
      try {
        await task(captcha);
        setBusy(false);
      } catch (error) {
        setBusy(false);
        if (error instanceof PassportCaptchaError) {
          onSetSubview({
            challenge: error,
            kind: "captcha",
            returnTo,
            retry: async (proof: CaptchaProof) => {
              onSetSubview(returnTo);
              await attempt(proof);
            },
          });
          return;
        }
        onError(error);
      }
    };
    await attempt();
  };

  const handleSendSmsCode = async () => {
    const trimmedPhone = smsPhone.trim();
    if (!trimmedPhone) {
      setSmsError("请输入手机号");
      return;
    }
    setSmsError("");
    await runGuardedWithCaptcha({
      onError: (error) => {
        setSmsError(extractPassportError(error, "验证码发送失败，请稍后重试"));
      },
      setBusy: setSmsSending,
      task: async (captcha) => {
        await requestSmsCode({
          areaCode: smsAreaCode,
          ...(captcha ? { captcha } : {}),
          phone: trimmedPhone,
        });
        setSmsCooldown(COOLDOWN_SECONDS);
        setLiveStatus("验证码已发送");
      },
    });
  };

  const handleSmsSubmit = async () => {
    const trimmedPhone = smsPhone.trim();
    const trimmedCode = smsCode.trim();
    if (!trimmedPhone) {
      setSmsError("请输入手机号");
      return;
    }
    if (!/^\d{4,6}$/u.test(trimmedCode)) {
      setSmsError("请输入 6 位数字验证码");
      return;
    }
    setSmsError("");
    await runGuardedWithCaptcha({
      onError: (error) => {
        setSmsError(
          extractPassportError(error, "登录失败，请检查手机号或验证码")
        );
      },
      setBusy: setSmsSubmitting,
      task: async (captcha) => {
        await verifySmsLogin({
          areaCode: smsAreaCode,
          ...(captcha ? { captcha } : {}),
          code: trimmedCode,
          phone: trimmedPhone,
        });
        completeAuthentication();
      },
    });
  };

  const handlePasswordSubmit = async () => {
    const trimmedAccount = pwAccount.trim();
    if (!trimmedAccount) {
      setPwError(overseasMode ? "请输入海外手机号" : "请输入手机号或邮箱");
      return;
    }
    if (!pwPassword) {
      setPwError("请输入登录密码");
      return;
    }
    setPwError("");
    setPwSwitchToQr(false);
    const loginName = overseasMode
      ? `${pwAreaCode}${trimmedAccount}`
      : trimmedAccount;
    await runGuardedWithCaptcha({
      onError: (error) => {
        setPwError(extractPassportError(error, "账号或密码不正确"));
        if (
          error instanceof Error &&
          "switchToQr" in error &&
          error.switchToQr === true
        ) {
          setPwSwitchToQr(true);
        }
      },
      setBusy: setPwSubmitting,
      task: async (captcha) => {
        await loginWithPassword({
          account: loginName,
          ...(captcha ? { captcha } : {}),
          password: pwPassword,
        });
        completeAuthentication();
      },
    });
  };

  const setRecoveryBusy = (busy: boolean) => {
    setRecovery((current) => ({ ...current, submitting: busy }));
  };

  const applyRecoveryError = (error: unknown, fallback: string) => {
    const switchToPhone =
      error instanceof Error &&
      "switchToPhone" in error &&
      error.switchToPhone === true;
    setRecovery((current) => ({
      ...current,
      channel: switchToPhone ? "phone" : current.channel,
      error: extractPassportError(error, fallback),
      step: switchToPhone ? "identify" : current.step,
      target: switchToPhone ? "" : current.target,
    }));
  };

  const handleRecoveryRequestCode = async () => {
    const target = recovery.target.trim();
    if (!target) {
      setRecovery((current) => ({
        ...current,
        error:
          current.channel === "phone"
            ? "请输入绑定手机号"
            : "请输入绑定邮箱地址",
      }));
      return;
    }
    setRecovery((current) => ({ ...current, error: "" }));
    await runGuardedWithCaptcha({
      onError: (error) => applyRecoveryError(error, "发送验证码失败"),
      returnTo: { kind: "recovery" },
      setBusy: setRecoveryBusy,
      task: async (captcha) => {
        await requestRecoveryCode({
          areaCode: recovery.areaCode,
          ...(captcha ? { captcha } : {}),
          channel: recovery.channel,
          target,
        });
        setRecoveryCooldown(COOLDOWN_SECONDS);
        setRecovery((current) => ({ ...current, step: "verify" }));
        setLiveStatus("重设验证码已发送");
      },
    });
  };

  const handleRecoveryVerifyCode = async () => {
    const trimmedCode = recovery.code.trim();
    if (!/^\d{4,6}$/u.test(trimmedCode)) {
      setRecovery((current) => ({ ...current, error: "请输入有效验证码" }));
      return;
    }
    setRecovery((current) => ({ ...current, error: "" }));
    await runGuardedWithCaptcha({
      onError: (error) => applyRecoveryError(error, "验证码校验失败"),
      returnTo: { kind: "recovery" },
      setBusy: setRecoveryBusy,
      task: async (captcha) => {
        const { vtoken } = await verifyRecoveryCode({
          areaCode: recovery.areaCode,
          ...(captcha ? { captcha } : {}),
          channel: recovery.channel,
          code: trimmedCode,
          target: recovery.target.trim(),
        });
        setRecovery((current) => ({
          ...current,
          step: "reset",
          vtoken,
        }));
      },
    });
  };

  const handleRecoveryComplete = async () => {
    if (recovery.newPassword.length < 8) {
      setRecovery((current) => ({
        ...current,
        error: "新密码需至少包含 8 个字符",
      }));
      return;
    }
    if (recovery.newPassword !== recovery.confirmPassword) {
      setRecovery((current) => ({
        ...current,
        error: "两次输入的新密码不一致",
      }));
      return;
    }
    setRecovery((current) => ({ ...current, error: "" }));
    await runGuardedWithCaptcha({
      onError: (error) => applyRecoveryError(error, "密码重设失败"),
      returnTo: { kind: "recovery" },
      setBusy: setRecoveryBusy,
      task: async (captcha) => {
        await completeRecovery({
          areaCode: recovery.areaCode,
          ...(captcha ? { captcha } : {}),
          channel: recovery.channel,
          password: recovery.newPassword,
          target: recovery.target.trim(),
          vtoken: recovery.vtoken,
        });
        setRecovery((current) => ({ ...current, step: "done" }));
        setLiveStatus("密码已重设");
      },
    });
  };

  const openOAuthPopup = (provider: OAuthProvider) => {
    const activeDoc = rootRef.current?.ownerDocument ?? document;
    const url = buildOAuthUrl(provider, activeDoc.location?.pathname || "/");
    const popup = activeDoc.defaultView?.open(
      url,
      "douban_oauth",
      "width=520,height=640,menubar=no,toolbar=no,resizable=yes"
    );
    onSetSubview({
      blocked: popup === null,
      kind: "oauth",
      provider,
    });
  };

  const renderRootPanel = () => {
    if (activeTab === "qr") {
      return (
        <QrLoginPanel
          diagnosticsVisible={qr.diagnosticsVisible}
          errorMessage={qr.error}
          loading={qr.loading}
          onRetry={() => qr.retry()}
          onSwitchToSms={() => onChangeTab("sms")}
          onToggleDiagnostics={() => qr.toggleDiagnostics()}
          pollState={qr.pollState}
          session={qr.session}
        />
      );
    }
    if (activeTab === "sms") {
      return (
        <SmsLoginPanel
          areaCode={smsAreaCode}
          areaIso={smsAreaIso}
          code={smsCode}
          cooldown={smsCooldown}
          error={smsError}
          onAreaCodeChange={(code, iso) => {
            setSmsAreaCode(code);
            setSmsAreaIso(iso);
          }}
          onCodeChange={setSmsCode}
          onOpenHelp={() => onSetSubview({ kind: "smsHelp" })}
          onPhoneChange={setSmsPhone}
          onSendCode={() => {
            void handleSendSmsCode();
          }}
          onSubmit={() => {
            void handleSmsSubmit();
          }}
          phone={smsPhone}
          sendingCode={smsSending}
          submitting={smsSubmitting}
        />
      );
    }
    return (
      <PasswordLoginPanel
        account={pwAccount}
        areaCode={pwAreaCode}
        areaIso={pwAreaIso}
        error={pwError}
        onAccountChange={setPwAccount}
        onAreaCodeChange={(code, iso) => {
          setPwAreaCode(code);
          setPwAreaIso(iso);
        }}
        onOpenRecovery={() => {
          setRecovery({
            ...INITIAL_RECOVERY_STATE,
            target: pwAccount,
          });
          setRecoveryCooldown(0);
          onSetSubview({ kind: "recovery" });
        }}
        onPasswordChange={setPwPassword}
        onSubmit={() => {
          void handlePasswordSubmit();
        }}
        onSwitchToQr={() => {
          setPwError("");
          setPwSwitchToQr(false);
          onChangeTab("qr");
        }}
        onToggleOverseas={() => {
          setOverseasMode((current) => !current);
          setPwError("");
          setPwSwitchToQr(false);
        }}
        onToggleShowPassword={() => setShowPassword((current) => !current)}
        overseasMode={overseasMode}
        password={pwPassword}
        showPassword={showPassword}
        submitting={pwSubmitting}
        switchToQrSuggested={pwSwitchToQr}
      />
    );
  };

  const recoveryWithCooldown: RecoveryState = {
    ...recovery,
    cooldown: recoveryCooldown,
  };

  const renderStage = () => {
    if (authenticatedDone) {
      return (
        <div class="atv-login-status-hero">
          <div class="atv-login-status-medallion">
            <IconCheck height={22} width={22} />
          </div>
          <h3 class="atv-login-status-title">登录成功</h3>
          <p class="atv-login-status-desc">已同步账号会话</p>
        </div>
      );
    }
    if (!subview) {
      return renderRootPanel();
    }
    switch (subview.kind) {
      case "recovery": {
        return (
          <RecoverySubview
            onAreaCodeChange={(areaCode, areaIso) =>
              setRecovery((current) => ({ ...current, areaCode, areaIso }))
            }
            onChangeTarget={() =>
              setRecovery((current) => ({
                ...current,
                error: "",
                step: "identify",
              }))
            }
            onChannelChange={(channel: RecoveryChannel) =>
              setRecovery((current) => ({
                ...current,
                channel,
                error: "",
                target: "",
              }))
            }
            onCodeChange={(code) =>
              setRecovery((current) => ({ ...current, code }))
            }
            onCompleteReset={() => {
              void handleRecoveryComplete();
            }}
            onConfirmPasswordChange={(confirmPassword) =>
              setRecovery((current) => ({ ...current, confirmPassword }))
            }
            onFinishToPassword={() => {
              setPwAccount(recovery.target);
              setPwPassword("");
              setPwError("");
              setOverseasMode(
                recovery.channel === "phone" &&
                  recovery.areaIso !== DEFAULT_AREA_CODE.iso
              );
              if (recovery.channel === "phone") {
                setPwAreaCode(recovery.areaCode);
                setPwAreaIso(recovery.areaIso);
              }
              onSetSubview(null);
              onChangeTab("password");
            }}
            onNewPasswordChange={(newPassword) =>
              setRecovery((current) => ({ ...current, newPassword }))
            }
            onRequestCode={() => {
              void handleRecoveryRequestCode();
            }}
            onTargetChange={(target) =>
              setRecovery((current) => ({ ...current, target }))
            }
            onVerifyCode={() => {
              void handleRecoveryVerifyCode();
            }}
            state={recoveryWithCooldown}
          />
        );
      }
      case "smsHelp": {
        return (
          <SmsHelpSubview
            onSwitchToPassword={() => {
              onSetSubview(null);
              onChangeTab("password");
            }}
            onSwitchToQr={() => {
              onSetSubview(null);
              onChangeTab("qr");
            }}
          />
        );
      }
      case "legal": {
        return (
          <LegalReaderSubview
            activeTab={subview.tab}
            content={legal.content}
            error={legal.error}
            loading={legal.loading}
            onRetry={() => legal.retry()}
            onSelectTab={(tab) => onSetSubview({ kind: "legal", tab })}
          />
        );
      }
      case "captcha": {
        const returnSubview = subview.returnTo;
        return (
          <CaptchaSubview
            challenge={subview.challenge}
            doc={document}
            onCancel={() => onSetSubview(returnSubview)}
            onSolved={(proof) => {
              void subview.retry(proof);
            }}
          />
        );
      }
      case "oauth": {
        return (
          <OAuthPendingSubview
            blocked={subview.blocked}
            onBack={() => onSetSubview(null)}
            onRetryOpen={() => openOAuthPopup(subview.provider)}
            provider={subview.provider}
          />
        );
      }
      default: {
        return renderRootPanel();
      }
    }
  };

  const isTopBusy =
    (activeTab === "qr" && subview === null && qr.loading && !qr.session) ||
    smsSending ||
    smsSubmitting ||
    pwSubmitting ||
    recovery.submitting ||
    legal.loading;

  const activeMeta = subview
    ? HEADER_META[subview.kind]
    : { subtitle: "零跳转内嵌安全登录", title: "登录豆瓣" };

  return (
    <div class="atv-login-root" ref={rootRef}>
      <output class="atv-sr-only">{liveStatus}</output>
      <div aria-hidden="true" class="atv-login-sheet-handle" />
      <div
        aria-hidden="true"
        class={`atv-modal-accent-bar atv-progress-rail${isTopBusy ? " is-loading" : ""}`}
      />
      <div class="atv-login-body">
        <header class="atv-login-header">
          <div class="atv-login-header-lead">
            {subview ? (
              <button
                aria-label="返回登录"
                class="atv-login-icon-circle-btn"
                onClick={() => onSetSubview(null)}
                type="button"
              >
                <IconBack />
              </button>
            ) : (
              <div aria-hidden="true" class="atv-login-emblem">
                <LogoDouban height={18} width={18} />
              </div>
            )}
            <div class="atv-login-heading-group">
              <h2 class="atv-login-title" id="atv-login-modal-title">
                {activeMeta.title}
              </h2>
              <p class="atv-login-subtitle">{activeMeta.subtitle}</p>
            </div>
          </div>
          <ModalCloseButton
            ariaLabel="关闭登录弹窗"
            className="atv-login-modal-close"
            onClick={modalClose}
            size={18}
          />
        </header>

        {!subview && !authenticatedDone ? (
          <div aria-label="登录方式" class="atv-login-segmented" role="tablist">
            {(
              [
                { id: "qr", label: "扫码登录" },
                { id: "sms", label: "短信登录" },
                { id: "password", label: "密码登录" },
              ] as const
            ).map((tab) => (
              <button
                aria-selected={activeTab === tab.id}
                class="atv-login-seg-tab"
                key={tab.id}
                onClick={() => onChangeTab(tab.id)}
                role="tab"
                type="button"
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : null}

        <div class={`atv-login-stage${subview ? " is-top-aligned" : ""}`}>
          {renderStage()}
        </div>

        {!subview && !authenticatedDone ? (
          <footer class="atv-login-footer">
            <div class="atv-login-oauth-row">
              <span class="atv-login-oauth-label">第三方账号登录</span>
              <div class="atv-login-oauth-icons">
                <button
                  aria-label="使用微信账号登录"
                  class="atv-login-oauth-icon-btn is-wechat"
                  onClick={() => openOAuthPopup("wechat")}
                  type="button"
                >
                  <IconWeChat />
                </button>
                <button
                  aria-label="使用微博账号登录"
                  class="atv-login-oauth-icon-btn is-weibo"
                  onClick={() => openOAuthPopup("weibo")}
                  type="button"
                >
                  <IconWeibo />
                </button>
                <button
                  aria-label="使用 QQ 账号登录"
                  class="atv-login-oauth-icon-btn is-qq"
                  onClick={() => openOAuthPopup("qq")}
                  type="button"
                >
                  <IconQq />
                </button>
              </div>
            </div>
            <p class="atv-login-legal-note">
              登录即代表阅读并同意{" "}
              <button
                class="atv-login-legal-inline-btn"
                onClick={() => onSetSubview({ kind: "legal", tab: "terms" })}
                type="button"
              >
                豆瓣使用协议
              </button>{" "}
              与{" "}
              <button
                class="atv-login-legal-inline-btn"
                onClick={() => onSetSubview({ kind: "legal", tab: "privacy" })}
                type="button"
              >
                个人信息保护政策
              </button>
            </p>
          </footer>
        ) : null}
      </div>
    </div>
  );
};

const LoginModal = ({ onAuthenticated, onClose }: LoginModalProps) => {
  const [activeTab, setActiveTab] = useState<LoginTab>("qr");
  const [subview, setSubview] = useState<ActiveSubview>(null);

  const handleEscape = useCallback((): boolean => {
    if (subview !== null) {
      setSubview(null);
      return true;
    }
    return false;
  }, [subview]);

  return (
    <ModalShell
      ariaLabelledBy="atv-login-modal-title"
      className="atv-modal-overlay atv-login-overlay"
      focusSurface
      id="atv-login-modal"
      onClose={onClose}
      onEscape={handleEscape}
      surfaceClassName="atv-modal atv-login-surface"
    >
      <LoginModalBody
        activeTab={activeTab}
        onAuthenticated={onAuthenticated}
        onChangeTab={setActiveTab}
        onSetSubview={setSubview}
        subview={subview}
      />
    </ModalShell>
  );
};

export { LoginModal };
export type { LoginModalProps };
