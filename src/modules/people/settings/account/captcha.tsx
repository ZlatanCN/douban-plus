import { useCallback, useLayoutEffect, useRef, useState } from "preact/hooks";

import type { CaptchaProof } from "@/shared/components/captcha/tencent-captcha-frame";
import {
  canRenderCaptcha,
  TencentCaptchaFrame,
} from "@/shared/components/captcha/tencent-captcha-frame";

import type { AccountChallengeError } from "./native";

type PendingChallenge = {
  challenge: AccountChallengeError;
  resume: (proof: CaptchaProof) => void;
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
  const title = useRef<HTMLElement>(null);
  const [failed, setFailed] = useState(false);
  const { challenge, resume } = pending;
  const canRenderChallenge = canRenderCaptcha(
    challenge.appId,
    challenge.script,
    doc
  );

  useLayoutEffect(() => {
    title.current?.scrollIntoView?.({ block: "start", inline: "nearest" });
    title.current?.focus({ preventScroll: true });
  }, []);

  const handleFail = useCallback(() => {
    setFailed(true);
    title.current?.focus();
  }, []);

  return (
    <div class="atv-account-drawer atv-account-challenge">
      <strong ref={title} tabIndex={-1}>
        豆瓣安全验证
      </strong>
      <output>
        {failed || !canRenderChallenge ? "安全验证无法完成。" : ""}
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
      {canRenderChallenge && !failed ? (
        <TencentCaptchaFrame
          appId={challenge.appId}
          className="atv-account-challenge-frame"
          doc={doc}
          onFail={handleFail}
          onSuccess={resume}
          scriptUrl={challenge.script}
        />
      ) : null}
    </div>
  );
};

export { Captcha };
export type { CaptchaProof, PendingChallenge };
