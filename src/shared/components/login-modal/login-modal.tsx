import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

import { mountNativeLoginFrame } from "./native-login-frame";
import type { NativeLoginAdoptionState } from "./native-login-frame";

type LoginModalProps = {
  action: string;
  onAuthenticated?: () => void;
  onClose: () => void;
};

const statusForLoginState = (
  state: NativeLoginAdoptionState,
  action: string
): string => {
  if (state.kind === "loading" || state.kind === "mounted") {
    return "正在载入豆瓣登录组件";
  }
  if (state.kind === "authenticated") {
    const trimmed = action.trim();
    return trimmed ? `登录成功，正在继续${trimmed}` : "正在同步登录状态";
  }
  return "";
};

const LoginModalContent = ({
  action,
  busy,
  error,
  hostRef,
  iframeReady,
  status,
}: {
  action: string;
  busy: boolean;
  error: string;
  hostRef: { current: HTMLDivElement | null };
  iframeReady: boolean;
  status: string;
}) => {
  const handleClose = useModalClose();
  return (
    <>
      <div class="atv-modal-accent-bar atv-login-modal-accent" />
      <ModalCloseButton
        ariaLabel="关闭登录弹窗"
        className="atv-login-modal-close"
        onClick={handleClose}
      />
      <h2 class="atv-login-modal-title" id="atv-login-modal-title">
        登录豆瓣后继续
      </h2>
      <p class="atv-login-modal-desc" id="atv-login-modal-desc">
        {`登录后才能${action}。`}
      </p>
      <output class="atv-sr-only">{status}</output>
      <p class="atv-login-modal-status" hidden={!error} role="alert">
        {error}
      </p>
      <div class="atv-login-modal-stage">
        <div
          aria-busy={busy ? "true" : "false"}
          class={`atv-login-modal-native${iframeReady ? " is-ready" : ""}`}
          ref={hostRef}
        />
        {busy ? (
          <div aria-hidden="true" class="atv-login-modal-loading">
            <LoadingSpinner />
          </div>
        ) : null}
      </div>
    </>
  );
};

const LoginModal = ({ action, onAuthenticated, onClose }: LoginModalProps) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<NativeLoginAdoptionState>({
    kind: "loading",
  });
  const busy =
    state.kind === "authenticated" ||
    state.kind === "loading" ||
    state.kind === "mounted";
  const iframeReady = state.kind === "ready";
  const error = state.kind === "error" ? state.message : "";
  const status = statusForLoginState(state, action);
  const handleStateChange = useCallback(
    (nextState: NativeLoginAdoptionState): void => {
      setState(nextState);
      if (nextState.kind === "authenticated") {
        onAuthenticated?.();
      }
    },
    [onAuthenticated]
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return;
    }

    return mountNativeLoginFrame(host, handleStateChange);
  }, [handleStateChange]);

  return (
    <ModalShell
      ariaDescribedBy="atv-login-modal-desc"
      ariaLabelledBy="atv-login-modal-title"
      className="atv-login-modal"
      id="atv-login-modal"
      onClose={onClose}
      surfaceClassName="atv-login-modal-inner"
    >
      <LoginModalContent
        action={action}
        busy={busy}
        error={error}
        hostRef={hostRef}
        iframeReady={iframeReady}
        status={status}
      />
    </ModalShell>
  );
};

export { LoginModal };
