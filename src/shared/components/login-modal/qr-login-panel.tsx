import { useMemo } from "preact/hooks";

import { SafeImage } from "@/shared/components/common/safe-image";

import { IconAlertCircle, IconPhoneCheck, IconRefresh } from "./login-icons";
import type { QrLoginSession, QrPollState } from "./passport-api";
import { encodeQrMatrix, matrixToSvgPath } from "./qr-matrix";

type QrLoginPanelProps = {
  diagnosticsVisible: boolean;
  errorMessage: string;
  loading: boolean;
  onRetry: () => void;
  onSwitchToSms: () => void;
  onToggleDiagnostics: () => void;
  pollState: QrPollState;
  session: QrLoginSession | null;
};

const QR_SKELETON_SIZE_HINT_STYLE = { width: "164px" };
const QR_SKELETON_SUB_STYLE = { width: "108px" };

const QrLoginPanel = ({
  diagnosticsVisible,
  errorMessage,
  loading,
  onRetry,
  onSwitchToSms,
  onToggleDiagnostics,
  pollState,
  session,
}: QrLoginPanelProps) => {
  const qrVectors = useMemo(() => {
    if (!session?.loginUrl) {
      return null;
    }
    try {
      const matrix = encodeQrMatrix(session.loginUrl);
      return {
        path: matrixToSvgPath(matrix),
        size: matrix.length,
      };
    } catch {
      return null;
    }
  }, [session?.loginUrl]);

  if (loading && !session) {
    return (
      <div class="atv-login-skel-qr-wrap">
        <output class="atv-sr-only">正在准备登录二维码</output>
        <div class="atv-skeleton-block atv-login-skel-qr-box" />
        <div
          class="atv-skeleton-block atv-login-skel-line"
          style={QR_SKELETON_SIZE_HINT_STYLE}
        />
        <div
          class="atv-skeleton-block atv-login-skel-line"
          style={QR_SKELETON_SUB_STYLE}
        />
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div class="atv-login-status-hero">
        <div class="atv-login-status-medallion is-danger">
          <IconAlertCircle />
        </div>
        <h3 class="atv-login-status-title">二维码暂时不可用</h3>
        <p class="atv-login-status-desc">{errorMessage}</p>
        <div class="atv-login-status-actions">
          <button
            class="atv-login-primary-btn is-compact"
            onClick={onRetry}
            type="button"
          >
            重新载入
          </button>
          <button
            class="atv-login-ghost-btn"
            onClick={onSwitchToSms}
            type="button"
          >
            切换短信登录
          </button>
        </div>
        <button
          aria-expanded={diagnosticsVisible}
          class="atv-login-text-btn"
          onClick={onToggleDiagnostics}
          type="button"
        >
          {diagnosticsVisible ? "收起诊断信息" : "查看诊断信息"}
        </button>
        {diagnosticsVisible ? (
          <div class="atv-login-diag-box">
            <div class="atv-login-diag-row">
              <span>接口边界</span>
              <strong>accounts.douban.com</strong>
            </div>
            <div class="atv-login-diag-row">
              <span>错误详情</span>
              <strong>{errorMessage}</strong>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  if (pollState === "scanned") {
    return (
      <div class="atv-login-status-hero">
        <div class="atv-login-status-medallion">
          <IconPhoneCheck />
        </div>
        <h3 class="atv-login-status-title">扫描成功</h3>
        <p class="atv-login-status-desc">请在手机豆瓣 App 中点击确认登录</p>
        <div class="atv-login-status-actions">
          <button class="atv-login-ghost-btn" onClick={onRetry} type="button">
            重新生成二维码
          </button>
        </div>
      </div>
    );
  }

  const expired = pollState === "expired";

  return (
    <div class="atv-login-qr-panel">
      <div class={`atv-login-qr-housing${expired ? " is-expired" : ""}`}>
        <div class="atv-login-qr-plate">
          {qrVectors ? (
            <svg
              aria-label="豆瓣登录二维码"
              class="atv-login-qr-svg"
              shape-rendering="crispEdges"
              viewBox={`0 0 ${qrVectors.size} ${qrVectors.size}`}
            >
              <rect
                fill="#fafafa"
                height={qrVectors.size}
                width={qrVectors.size}
              />
              <path d={qrVectors.path} fill="#121214" />
            </svg>
          ) : (
            <SafeImage
              alt="豆瓣登录二维码"
              className="atv-login-qr-svg"
              src={session?.imageUrl ?? ""}
            />
          )}
          {expired ? (
            <div class="atv-login-qr-expired-veil">
              <button
                aria-label="二维码已过期，点击刷新"
                class="atv-login-qr-refresh-icon"
                onClick={onRetry}
                type="button"
              >
                <IconRefresh />
              </button>
            </div>
          ) : null}
        </div>
      </div>
      <p class="atv-login-qr-caption">
        {expired ? (
          "二维码已过期，点击刷新"
        ) : (
          <>
            打开 <strong>豆瓣 App</strong> 扫一扫即刻登录
          </>
        )}
      </p>
      <p class="atv-login-qr-sub">自动同步登录状态</p>
    </div>
  );
};

export { QrLoginPanel };
