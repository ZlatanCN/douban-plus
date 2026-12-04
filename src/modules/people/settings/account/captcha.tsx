import { useEffect, useMemo, useRef } from "preact/hooks";

import type { AccountChallengeError } from "./native";

type ChallengeProof = { ticket: string; randstr: string; tc_app_id: string };

type PendingChallenge = {
  challenge: AccountChallengeError;
  resume: (proof: ChallengeProof) => void;
};

const captchaUrl = (value: string) => {
  try {
    const url = new URL(value, "https://accounts.douban.com");
    const allowed = /\.(?:qq|tencent|qcloud)\.com$/u.test(url.hostname);
    return allowed &&
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port
      ? url.href
      : "";
  } catch {
    return "";
  }
};

const Captcha = ({
  doc,
  pending,
  cancel,
}: {
  doc: Document;
  pending: PendingChallenge;
  cancel: () => void;
}) => {
  const frame = useRef<HTMLIFrameElement>(null);
  const { challenge, resume } = pending;
  const script = captchaUrl(challenge.script);
  const appId = /^\d+$/u.test(challenge.appId) ? challenge.appId : "";
  const markup = useMemo(() => {
    if (!script || !appId) {
      return "";
    }
    // The sandbox keeps the vendor script away from the host document and account form fields.
    const src = JSON.stringify(script).replaceAll("<", "\\u003c");
    return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;background:#fff;color:#222;font:16px system-ui}p{margin:12px}</style><p id="status">正在加载安全验证…</p><script>
      const vendor = document.createElement('script');
      const status = document.getElementById('status');
      vendor.src = ${src};
      vendor.onload = () => {
        try {
          new window.TencentCaptcha(${JSON.stringify(appId)}, (result) => {
            parent.postMessage({ accountCaptcha: true, ret: result.ret, ticket: result.ticket, randstr: result.randstr }, '*');
          }).show();
          status.textContent = '';
        } catch { status.textContent = '无法打开安全验证'; }
      };
      vendor.onerror = () => { status.textContent = '无法加载安全验证'; };
      document.head.append(vendor);
    </script>`;
  }, [appId, script]);

  useEffect(() => {
    const view = doc.defaultView;
    const receive = (event: MessageEvent) => {
      if (
        event.source !== frame.current?.contentWindow ||
        event.origin !== "null" ||
        event.data?.accountCaptcha !== true
      ) {
        return;
      }
      const { ret, ticket, randstr } = event.data;
      if (
        ret === 0 &&
        typeof ticket === "string" &&
        typeof randstr === "string" &&
        ticket &&
        randstr
      ) {
        resume({ randstr, tc_app_id: appId, ticket });
      } else {
        cancel();
      }
    };
    view?.addEventListener("message", receive);
    return () => view?.removeEventListener("message", receive);
  }, [appId, cancel, doc, resume]);

  return (
    <div class="atv-account-drawer">
      <strong>豆瓣安全验证</strong>
      {markup ? (
        <iframe
          class="atv-account-challenge-frame"
          ref={frame}
          sandbox="allow-scripts"
          srcDoc={markup}
          title="豆瓣安全验证"
        />
      ) : (
        <p role="alert">豆瓣返回的验证地址无法使用。</p>
      )}
      <button class="atv-account-button" onClick={cancel} type="button">
        取消验证
      </button>
    </div>
  );
};

export { Captcha };
export type { ChallengeProof, PendingChallenge };
