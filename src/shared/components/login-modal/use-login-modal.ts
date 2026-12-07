import { useCallback, useEffect, useState } from "preact/hooks";

import type {
  AgreementSectionContent,
  QrLoginSession,
  QrPollState,
} from "./passport-api";
import {
  createQrLogin,
  fetchAgreementSections,
  pollQrLoginStatus,
} from "./passport-api";

const QR_POLL_INTERVAL_MS = 3000;
const QR_MAX_POLLS = 120;

const extractPassportError = (error: unknown, fallback: string): string =>
  error instanceof Error && error.message ? error.message : fallback;

const useCooldown = (initialSeconds = 0) => {
  const [seconds, setSeconds] = useState(initialSeconds);

  useEffect(() => {
    if (seconds <= 0) {
      return;
    }
    const timer = window.setInterval(() => {
      setSeconds((current) => Math.max(0, current - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [seconds]);

  return [seconds, setSeconds] as const;
};

const useQrLoginController = (active: boolean, onAuthenticated: () => void) => {
  const [session, setSession] = useState<QrLoginSession | null>(null);
  const [pollState, setPollState] = useState<QrPollState>("pending");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [diagnosticsVisible, setDiagnosticsVisible] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const retry = useCallback(() => {
    setReloadNonce((value) => value + 1);
  }, []);

  const toggleDiagnostics = useCallback(() => {
    setDiagnosticsVisible((visible) => !visible);
  }, []);

  useEffect(() => {
    if (!active) {
      return;
    }
    const controller = new AbortController();
    let pollTimer: number | undefined;
    let pollCount = 0;
    let cancelled = false;

    const schedulePoll = (code: string) => {
      pollTimer = window.setTimeout(async () => {
        if (cancelled || controller.signal.aborted) {
          return;
        }
        pollCount += 1;
        if (pollCount > QR_MAX_POLLS) {
          setPollState("expired");
          return;
        }
        try {
          const status = await pollQrLoginStatus(code, controller.signal);
          if (cancelled) {
            return;
          }
          if (status === "authenticated") {
            onAuthenticated();
            return;
          }
          if (status === "cancelled") {
            setReloadNonce((value) => value + 1);
            return;
          }
          setPollState(status);
          if (status !== "expired") {
            schedulePoll(code);
          }
        } catch (error_) {
          if (cancelled || controller.signal.aborted) {
            return;
          }
          if (error_ instanceof DOMException && error_.name === "AbortError") {
            return;
          }
          schedulePoll(code);
        }
      }, QR_POLL_INTERVAL_MS);
    };

    const start = async () => {
      setLoading(true);
      setError("");
      setPollState("pending");
      try {
        const nextSession = await createQrLogin(controller.signal);
        if (cancelled) {
          return;
        }
        setSession(nextSession);
        setLoading(false);
        schedulePoll(nextSession.code);
      } catch (error_) {
        if (
          cancelled ||
          controller.signal.aborted ||
          (error_ instanceof DOMException && error_.name === "AbortError")
        ) {
          return;
        }
        setLoading(false);
        setError(extractPassportError(error_, "无法连接豆瓣登录服务"));
      }
    };

    void start();

    return () => {
      cancelled = true;
      controller.abort();
      if (pollTimer !== undefined) {
        window.clearTimeout(pollTimer);
      }
    };
  }, [active, onAuthenticated, reloadNonce]);

  return {
    diagnosticsVisible,
    error,
    loading,
    pollState,
    retry,
    session,
    toggleDiagnostics,
  };
};

const useLegalAgreement = (active: boolean) => {
  const [content, setContent] = useState<AgreementSectionContent | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reloadNonce, setReloadNonce] = useState(0);

  const retry = useCallback(() => {
    setContent(null);
    setReloadNonce((value) => value + 1);
  }, []);

  useEffect(() => {
    if (!active || content !== null) {
      return;
    }
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const sections = await fetchAgreementSections(controller.signal);
        if (!controller.signal.aborted) {
          setContent(sections);
          setLoading(false);
        }
      } catch (error_) {
        if (
          controller.signal.aborted ||
          (error_ instanceof DOMException && error_.name === "AbortError")
        ) {
          return;
        }
        setLoading(false);
        setError(extractPassportError(error_, "协议内容载入失败"));
      }
    };
    void load();
    return () => controller.abort();
  }, [active, content, reloadNonce]);

  return { content, error, loading, retry };
};

export {
  extractPassportError,
  useCooldown,
  useLegalAgreement,
  useQrLoginController,
};
