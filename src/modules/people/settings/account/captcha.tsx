import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";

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
  const title = useRef<HTMLElement>(null);
  const [failed, setFailed] = useState(false);
  const { challenge, resume } = pending;
  const origin = doc.location?.origin;
  const script = captchaUrl(challenge.script);
  const appId = /^\d+$/u.test(challenge.appId) ? challenge.appId : "";
  const markup = useMemo(() => {
    if (!script || !appId || !origin || origin === "null") {
      return "";
    }
    // The sandbox keeps the vendor script away from the host document and account form fields.
    const src = JSON.stringify(script).replaceAll("<", "\\u003c");
    const target = JSON.stringify(origin).replaceAll("<", "\\u003c");
    return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#121214;color:#fff;font:16px system-ui}.s{width:26px;height:26px;border-radius:50%;background:conic-gradient(transparent 15%,rgba(65,190,93,.25) 56%,#4cd97a 99%,transparent 99%);-webkit-mask-image:radial-gradient(farthest-side,transparent calc(100% - 2.5px),#000 calc(100% - 2px) calc(100% - .5px),transparent 100%);mask-image:radial-gradient(farthest-side,transparent calc(100% - 2.5px),#000 calc(100% - 2px) calc(100% - .5px),transparent 100%);animation:r 1s linear infinite}@keyframes r{to{transform:rotate(1turn)}}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}@media (prefers-reduced-motion:reduce){.s{animation:none;border:2px solid rgba(76,217,122,.6);background:none;-webkit-mask-image:none;mask-image:none}}</style><div id="status"><span class="s" aria-hidden="true"></span><span class="sr">正在加载安全验证</span></div><script>
      const vendor = document.createElement('script');
      const status = document.getElementById('status');
      const fail = () => parent.postMessage({ accountCaptcha: true, ret: -1 }, ${target});
      vendor.src = ${src};
      vendor.onload = () => {
        try {
          new window.TencentCaptcha(${JSON.stringify(appId)}, (result) => {
            parent.postMessage({ accountCaptcha: true, ret: result.ret, ticket: result.ticket, randstr: result.randstr }, ${target});
          }).show();
          status?.remove();
        } catch { fail(); }
      };
      vendor.onerror = fail;
      document.head.append(vendor);
    </script>`;
  }, [appId, origin, script]);

  useLayoutEffect(() => {
    title.current?.scrollIntoView?.({ block: "start", inline: "nearest" });
    title.current?.focus({ preventScroll: true });
  }, []);

  useLayoutEffect(() => {
    const view = doc.defaultView;
    let settled = false;
    const receive = (event: MessageEvent) => {
      if (
        settled ||
        !frame.current?.contentWindow ||
        event.source !== frame.current.contentWindow ||
        event.origin !== "null" ||
        event.data?.accountCaptcha !== true
      ) {
        return;
      }
      settled = true;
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
        setFailed(true);
        title.current?.focus();
      }
    };
    view?.addEventListener("message", receive);
    return () => view?.removeEventListener("message", receive);
  }, [appId, doc, resume]);

  return (
    <div class="atv-account-drawer atv-account-challenge">
      <strong ref={title} tabIndex={-1}>
        豆瓣安全验证
      </strong>
      <output>
        {failed || !markup ? "安全验证无法完成。" : ""}
        验证无法继续时，可前往豆瓣完成本次操作。
      </output>
      <div class="atv-account-controls">
        <a
          class="atv-account-button"
          href={challenge.nativeUrl}
          rel="noopener noreferrer"
          target="_blank"
        >
          前往豆瓣验证
        </a>
        <button class="atv-account-button" onClick={cancel} type="button">
          取消验证
        </button>
      </div>
      {markup && !failed ? (
        <iframe
          class="atv-account-challenge-frame"
          ref={frame}
          sandbox="allow-scripts"
          srcDoc={markup}
          title="豆瓣安全验证"
        />
      ) : null}
    </div>
  );
};

export { Captcha };
export type { ChallengeProof, PendingChallenge };
