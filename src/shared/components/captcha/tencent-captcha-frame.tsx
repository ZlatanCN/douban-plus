import { useLayoutEffect, useMemo, useRef } from "preact/hooks";

type CaptchaProof = {
  randstr: string;
  tc_app_id: string;
  ticket: string;
};

type TencentCaptchaFrameProps = {
  appId: string;
  className?: string;
  doc: Document;
  onFail: () => void;
  onSuccess: (proof: CaptchaProof) => void;
  scriptUrl: string;
  title?: string;
};

const validateCaptchaUrl = (value: string): string => {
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

const canRenderCaptcha = (
  appId: string,
  scriptUrl: string,
  doc: Document
): boolean => {
  const origin = doc.location?.origin;
  return (
    Boolean(origin && origin !== "null") &&
    Boolean(validateCaptchaUrl(scriptUrl)) &&
    /^\d+$/u.test(appId)
  );
};

const buildCaptchaMarkup = (
  appId: string,
  origin: string | undefined,
  scriptUrl: string
): string => {
  const safeScript = validateCaptchaUrl(scriptUrl);
  const safeAppId = /^\d+$/u.test(appId) ? appId : "";
  if (!safeScript || !safeAppId || !origin || origin === "null") {
    return "";
  }
  // Keep the third-party script sandboxed away from host page cookies and form inputs.
  const src = JSON.stringify(safeScript).replaceAll("<", "\\u003c");
  const target = JSON.stringify(origin).replaceAll("<", "\\u003c");
  return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#121214;color:#fff;font:16px system-ui}.s{width:26px;height:26px;border-radius:50%;background:conic-gradient(transparent 15%,rgba(65,190,93,.25) 56%,#4cd97a 99%,transparent 99%);-webkit-mask-image:radial-gradient(farthest-side,transparent calc(100% - 2.5px),#000 calc(100% - 2px) calc(100% - .5px),transparent 100%);mask-image:radial-gradient(farthest-side,transparent calc(100% - 2.5px),#000 calc(100% - 2px) calc(100% - .5px),transparent 100%);animation:r 1s linear infinite}@keyframes r{to{transform:rotate(1turn)}}.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}@media (prefers-reduced-motion:reduce){.s{animation:none;border:2px solid rgba(76,217,122,.6);background:none;-webkit-mask-image:none;mask-image:none}}</style><div id="status"><span class="s" aria-hidden="true"></span><span class="sr">正在加载安全验证</span></div><script>
      const vendor = document.createElement('script');
      const status = document.getElementById('status');
      const fail = () => parent.postMessage({ accountCaptcha: true, ret: -1 }, ${target});
      vendor.src = ${src};
      vendor.onload = () => {
        try {
          new window.TencentCaptcha(${JSON.stringify(safeAppId)}, (result) => {
            parent.postMessage({ accountCaptcha: true, ret: result.ret, ticket: result.ticket, randstr: result.randstr }, ${target});
          }).show();
          status?.remove();
        } catch { fail(); }
      };
      vendor.onerror = fail;
      document.head.append(vendor);
    </script>`;
};

const TencentCaptchaFrame = ({
  appId,
  className,
  doc,
  onFail,
  onSuccess,
  scriptUrl,
  title = "豆瓣安全验证",
}: TencentCaptchaFrameProps) => {
  const frame = useRef<HTMLIFrameElement>(null);
  const safeAppId = /^\d+$/u.test(appId) ? appId : "";
  const origin = doc.location?.origin;
  const markup = useMemo(
    () => buildCaptchaMarkup(safeAppId, origin, scriptUrl),
    [origin, safeAppId, scriptUrl]
  );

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
      const { randstr, ret, ticket } = event.data as {
        randstr?: unknown;
        ret?: unknown;
        ticket?: unknown;
      };
      if (
        ret === 0 &&
        typeof ticket === "string" &&
        typeof randstr === "string" &&
        ticket &&
        randstr
      ) {
        onSuccess({ randstr, tc_app_id: safeAppId, ticket });
      } else {
        onFail();
      }
    };
    view?.addEventListener("message", receive);
    return () => view?.removeEventListener("message", receive);
  }, [doc, onFail, onSuccess, safeAppId]);

  if (!markup) {
    return null;
  }

  return (
    <iframe
      class={className}
      ref={frame}
      sandbox="allow-scripts"
      srcDoc={markup}
      title={title}
    />
  );
};

export {
  buildCaptchaMarkup,
  canRenderCaptcha,
  TencentCaptchaFrame,
  validateCaptchaUrl,
};
export type { CaptchaProof, TencentCaptchaFrameProps };
