import { useEffect, useId, useState } from "preact/hooks";

import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import { gmGetResponse } from "@/shared/utils/request";

import type { ChallengeProof } from "./captcha";
import { accountOrigin, accountPost, loadAccount, settingsUrl } from "./native";
import type { Account } from "./native";

type Run = (task: (proof?: ChallengeProof) => Promise<void>) => void;
type Report = (message: string, error?: boolean) => void;
type Drawer = "password" | "phone" | "email" | "wechat" | "weibo";

const providers = {
  wechat: { connect: "wechat", id: "110", name: "微信", slug: "wechat" },
  weibo: { connect: "sina_weibo", id: "104", name: "微博", slug: "sina" },
};

const credentialRow = (
  label: string,
  description: string,
  badge: string,
  action: string,
  bound = false
) => ({ action, badge, bound, description, label });

const Security = ({
  account,
  busy,
  run,
  report,
  refresh,
  submitting,
}: {
  account: Account;
  busy: boolean;
  run: Run;
  report: Report;
  refresh: () => Promise<Account>;
  submitting: boolean;
}) => {
  const [drawer, setDrawer] = useState<Drawer | null>(null);
  const finish = async (message: string) => {
    setDrawer(null);
    report(message);
    try {
      await refresh();
    } catch {
      report(`${message}。暂时无法刷新账号详情。`, true);
    }
  };
  const rows = {
    password: credentialRow(
      "登录密码",
      "建议定期更新密码，确保账号安全。",
      account.hasPassword ? "已设置" : "未设置",
      account.hasPassword ? "修改密码" : "设置密码"
    ),
    phone: credentialRow(
      "手机号",
      "用于安全验证和找回账号。",
      account.phone || "未绑定",
      account.phone ? "换绑手机" : "绑定手机",
      Boolean(account.phone)
    ),
    email: credentialRow(
      "绑定邮箱",
      "用于登录、找回密码和接收安全提醒。",
      account.email || "未绑定",
      "绑定邮箱",
      Boolean(account.email)
    ),
    wechat: credentialRow(
      "微信账号",
      "使用微信快捷登录豆瓣。",
      account.wechat.bound ? "已绑定" : "未绑定",
      account.wechat.bound ? "解绑微信" : "绑定微信",
      account.wechat.bound
    ),
    weibo: credentialRow(
      "新浪微博",
      "使用微博快捷登录豆瓣。",
      account.weibo.bound ? "已绑定" : "未绑定",
      account.weibo.bound ? "解绑微博" : "绑定微博",
      account.weibo.bound
    ),
  };

  return (
    <section class="atv-account-group">
      <h3 class="atv-settings-group-title">安全凭据与第三方绑定</h3>
      <div class="atv-account-card atv-settings-card">
        {(
          Object.entries(rows) as [Drawer, ReturnType<typeof credentialRow>][]
        ).map(([id, row]) => (
          <div class="atv-account-item" key={id}>
            <div class="atv-account-row">
              <div class="atv-account-copy">
                <strong>{row.label}</strong>{" "}
                <span
                  class={
                    row.bound
                      ? "atv-account-badge is-bound"
                      : "atv-account-badge"
                  }
                >
                  {row.badge}
                </span>
                <p>{row.description}</p>
              </div>
              {id === "email" && account.email ? null : (
                <button
                  aria-expanded={drawer === id}
                  class="atv-account-button"
                  disabled={busy}
                  onClick={() => setDrawer(drawer === id ? null : id)}
                  type="button"
                >
                  {drawer === id ? "收起" : row.action}
                </button>
              )}
            </div>
            {drawer === id ? (
              <fieldset class="atv-account-drawer" disabled={busy}>
                {id === "password" ? (
                  <PasswordForm
                    account={account}
                    finish={finish}
                    run={run}
                    submitting={submitting}
                  />
                ) : null}
                {id === "email" || id === "phone" ? (
                  <VerificationForm
                    account={account}
                    channel={id}
                    finish={finish}
                    report={report}
                    run={run}
                    submitting={submitting}
                  />
                ) : null}
                {id === "wechat" || id === "weibo" ? (
                  <ProviderForm
                    account={account}
                    finish={finish}
                    provider={id}
                    run={run}
                    submitting={submitting}
                  />
                ) : null}
              </fieldset>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
};

const PasswordForm = ({
  account,
  finish,
  run,
  submitting,
}: {
  account: Account;
  finish: (message: string) => Promise<void>;
  run: Run;
  submitting: boolean;
}) => {
  const [old, setOld] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const id = useId();
  const valid =
    next.length >= 8 &&
    [/[A-Z]/u, /[a-z]/u, /\d/u, /[^\da-z\s]/iu].filter((rule) =>
      rule.test(next)
    ).length >= 3;
  const weak = Boolean(next) && !valid;
  const mismatch = Boolean(repeat) && repeat !== next;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!valid || next !== repeat || (account.hasPassword && !old)) {
          return;
        }
        run(async (proof) => {
          const fields: Record<string, string> = account.hasPassword
            ? { new_password: next, origin_password: old }
            : { password: next };
          const action = account.hasPassword
            ? "update_password"
            : "set_password";
          const endpoint = account.hasPassword ? "basic" : "init_password";
          await accountPost(
            `update_password/${endpoint}`,
            account.ck,
            { ...fields, ...proof },
            `${accountOrigin}/passport/${action}`
          );
          await finish(account.hasPassword ? "密码已修改" : "密码已设置");
        });
      }}
    >
      <div class="atv-account-fields">
        {account.hasPassword ? (
          <label class="atv-account-field">
            当前密码
            <input
              autoComplete="current-password"
              name="current-password"
              onInput={(event) => setOld(event.currentTarget.value)}
              required
              type="password"
              value={old}
            />
          </label>
        ) : null}
        <label class="atv-account-field">
          新密码
          <input
            aria-describedby={`${id}-requirements`}
            aria-invalid={weak}
            autoComplete="new-password"
            name="new-password"
            onInput={(event) => setNext(event.currentTarget.value)}
            required
            type="password"
            value={next}
          />
        </label>
        <p
          class={weak ? "atv-account-error" : undefined}
          id={`${id}-requirements`}
        >
          {weak ? "密码复杂度不足。" : ""}至少 8
          位，包含大写字母、小写字母、数字、符号中的至少三种。
        </p>
        <label class="atv-account-field">
          确认新密码
          <input
            aria-describedby={mismatch ? `${id}-mismatch` : undefined}
            aria-invalid={mismatch}
            autoComplete="new-password"
            name="confirm-password"
            onInput={(event) => setRepeat(event.currentTarget.value)}
            required
            type="password"
            value={repeat}
          />
        </label>
        <output class="atv-account-error" id={`${id}-mismatch`}>
          {mismatch ? "两次输入的密码不一致。" : ""}
        </output>
      </div>
      <button
        aria-busy={submitting}
        class="atv-account-button is-primary atv-busy-btn"
        disabled={!valid || repeat !== next || (account.hasPassword && !old)}
        type="submit"
      >
        <BusyButtonContent
          busy={submitting}
          busyLabel={account.hasPassword ? "正在修改密码" : "正在设置密码"}
        >
          {account.hasPassword ? "确认修改" : "设置密码"}
        </BusyButtonContent>
      </button>
    </form>
  );
};

const VerificationFields = ({
  area,
  areaError,
  code,
  codeError,
  codeStage,
  destinationError,
  destinationLabel,
  id,
  isPhone,
  setArea,
  setCode,
  setTarget,
  target,
  destination,
}: {
  area: string;
  areaError: boolean;
  code: string;
  codeError: boolean;
  codeStage: boolean;
  destinationError: boolean;
  destinationLabel: string;
  id: string;
  isPhone: boolean;
  setArea: (value: string) => void;
  setCode: (value: string) => void;
  setTarget: (value: string) => void;
  target: string;
  destination: string;
}) => (
  <div class="atv-account-fields">
    {codeStage ? (
      <>
        <p id={`${id}-sent`}>验证码已发送至 {destination}。</p>
        <label class="atv-account-field">
          验证码
          <input
            aria-describedby={`${id}-sent${codeError ? ` ${id}-code-error` : ""}`}
            aria-invalid={codeError}
            autoComplete="one-time-code"
            inputMode="numeric"
            name="code"
            onInput={(event) => setCode(event.currentTarget.value)}
            required
            value={code}
          />
        </label>
        <output class="atv-account-error" id={`${id}-code-error`}>
          {codeError ? "验证码只能包含数字。" : ""}
        </output>
      </>
    ) : (
      <>
        {isPhone ? (
          <>
            <label class="atv-account-field">
              国家或地区区号
              <input
                aria-describedby={areaError ? `${id}-area-error` : undefined}
                aria-invalid={areaError}
                autoComplete="tel-country-code"
                inputMode="tel"
                name="area_code"
                onInput={(event) => setArea(event.currentTarget.value)}
                required
                value={area}
              />
            </label>
            <output class="atv-account-error" id={`${id}-area-error`}>
              {areaError ? "请输入以 + 开头的区号，例如 +86。" : ""}
            </output>
          </>
        ) : null}
        <label class="atv-account-field">
          {destinationLabel}
          <input
            aria-describedby={
              destinationError ? `${id}-destination-error` : undefined
            }
            aria-invalid={destinationError}
            {...(isPhone
              ? { autoComplete: "tel-national", name: "number", type: "tel" }
              : { autoComplete: "email", name: "email", type: "email" })}
            onInput={(event) => setTarget(event.currentTarget.value)}
            required
            value={target}
          />
        </label>
        <output class="atv-account-error" id={`${id}-destination-error`}>
          {destinationError ? `请输入有效的${destinationLabel}。` : ""}
        </output>
      </>
    )}
  </div>
);

const verificationMeta = ({
  area,
  code,
  isPhone,
  stage,
  target,
}: {
  area: string;
  code: string;
  isPhone: boolean;
  stage: string;
  target: string;
}) => {
  const codeStage = stage === "code";
  const targetLabel = isPhone ? "新手机号" : "邮箱地址";
  const destinationLabel = stage === "old" ? "原手机号" : targetLabel;
  const codeAction = codeStage ? "完成验证" : "获取验证码";
  const submitLabel = stage === "old" ? "下一步" : codeAction;
  const value = target.trim();
  const areaCode = area.trim();
  const areaValid = /^\+\d{1,4}$/u.test(areaCode);
  const destinationValid = isPhone
    ? /^\d{4,15}$/u.test(value)
    : /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value);
  const targetValid = destinationValid && (!isPhone || areaValid);
  const codeValid = /^\d+$/u.test(code.trim());
  return {
    areaCode,
    areaError: isPhone && !areaValid,
    codeError: Boolean(code.trim()) && !codeValid,
    codeStage,
    codeValid,
    destinationError: Boolean(value) && !destinationValid,
    destinationLabel,
    submitLabel,
    targetValid,
    value,
  };
};

const VerificationForm = ({
  account,
  channel,
  finish,
  report,
  run,
  submitting,
}: {
  account: Account;
  channel: "email" | "phone";
  finish: (message: string) => Promise<void>;
  report: Report;
  run: Run;
  submitting: boolean;
}) => {
  const id = useId();
  const isPhone = channel === "phone";
  const rebind = isPhone && Boolean(account.phone);
  const [oldPhone, setOldPhone] = useState("");
  const [stage, setStage] = useState(rebind ? "old" : "destination");
  const [activeTrigger, setActiveTrigger] = useState<"resend" | "submit">(
    "submit"
  );
  const [area, setArea] = useState("+86");
  const [target, setTarget] = useState("");
  const [code, setCode] = useState("");
  const [deadline, setDeadline] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const referer = `${accountOrigin}/passport/${rebind ? "unbind_phone" : `bind_${channel}`}`;
  const prefix = rebind ? "rebind" : "bind";
  const {
    areaCode,
    areaError,
    codeError,
    codeStage,
    codeValid,
    destinationError,
    destinationLabel,
    submitLabel,
    targetValid,
    value,
  } = verificationMeta({ area, code, isPhone, stage, target });
  const targetFields = (): Record<string, string> =>
    isPhone ? { area_code: areaCode, number: value } : { email: value };

  useEffect(() => {
    if (!deadline) {
      return;
    }
    const timer = setInterval(
      () =>
        setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))),
      1000
    );
    return () => clearInterval(timer);
  }, [deadline]);

  const send = (trigger: "resend" | "submit") => {
    setActiveTrigger(trigger);
    run(async (proof) => {
      await accountPost(
        `${prefix}/request_${channel}_code`,
        account.ck,
        { ...targetFields(), ...proof },
        referer
      );
      setRemaining(60);
      setDeadline(Date.now() + 60_000);
      setStage("code");
      report(isPhone ? "短信验证码已发送" : "邮箱验证码已发送");
    });
  };

  const submitBusy = submitting && activeTrigger === "submit";
  const resendBusy = submitting && activeTrigger === "resend";

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (stage === "old" && targetValid) {
          setActiveTrigger("submit");
          run(async (proof) => {
            await accountPost(
              "rebind/check_old_phone",
              account.ck,
              { ...targetFields(), ...proof },
              referer
            );
            setOldPhone(`${areaCode}${value}`);
            setTarget("");
            setStage("destination");
          });
        } else if (stage === "destination" && targetValid) {
          send("submit");
        } else if (codeStage && codeValid) {
          setActiveTrigger("submit");
          run(async (proof) => {
            await accountPost(
              `${prefix}/complete`,
              account.ck,
              {
                ...targetFields(),
                ...(rebind ? { old_phone: oldPhone } : {}),
                code: code.trim(),
                ...proof,
              },
              referer
            );
            await finish(isPhone ? "手机号绑定已更新" : "邮箱绑定已更新");
          });
        }
      }}
    >
      <VerificationFields
        area={area}
        areaError={areaError}
        code={code}
        codeError={codeError}
        codeStage={codeStage}
        destinationError={destinationError}
        destinationLabel={destinationLabel}
        id={id}
        isPhone={isPhone}
        setArea={setArea}
        setCode={setCode}
        setTarget={setTarget}
        target={target}
        destination={isPhone ? `${areaCode} ${value}` : value}
      />
      <div class="atv-account-controls">
        <button
          aria-busy={submitBusy}
          class="atv-account-button is-primary atv-busy-btn"
          disabled={codeStage ? !codeValid : !targetValid}
          type="submit"
        >
          <BusyButtonContent busy={submitBusy} busyLabel={`正在${submitLabel}`}>
            {submitLabel}
          </BusyButtonContent>
        </button>
        {codeStage ? (
          <>
            <button
              aria-busy={resendBusy}
              class="atv-account-button atv-busy-btn"
              disabled={remaining > 0}
              onClick={() => send("resend")}
              type="button"
            >
              <BusyButtonContent
                busy={resendBusy}
                busyLabel="正在重新发送验证码"
              >
                {remaining ? `${remaining} 秒后重新发送` : "重新发送"}
              </BusyButtonContent>
            </button>
            <button
              class="atv-account-button"
              onClick={() => {
                setCode("");
                setStage("destination");
              }}
              type="button"
            >
              {isPhone ? "修改手机号" : "修改邮箱"}
            </button>
          </>
        ) : null}
      </div>
    </form>
  );
};

const ProviderForm = ({
  account,
  finish,
  provider,
  run,
  submitting,
}: {
  account: Account;
  finish: (message: string) => Promise<void>;
  provider: keyof typeof providers;
  run: Run;
  submitting: boolean;
}) => {
  const [confirm, setConfirm] = useState(false);
  const { connect, id: expectedId, name, slug } = providers[provider];
  const entry = new URL(`/connect/${connect}/?from=douban-web`, accountOrigin);

  if (!account[provider].bound) {
    return (
      <>
        <p>在新标签页完成{name}授权，然后回到这里检查绑定状态。</p>
        <div class="atv-account-controls">
          <a
            class="atv-account-button"
            href={entry.href}
            rel="noopener noreferrer"
            target="_blank"
          >
            打开{name}授权
          </a>
          <button
            aria-busy={submitting}
            class="atv-account-button is-primary atv-busy-btn"
            onClick={() =>
              run(async () => {
                const current = await loadAccount();
                if (!current[provider].bound) {
                  throw new Error(`${name}尚未完成绑定。`);
                }
                await finish(`已绑定${name}账号`);
              })
            }
            type="button"
          >
            <BusyButtonContent
              busy={submitting}
              busyLabel={`正在检查${name}绑定状态`}
            >
              检查绑定状态
            </BusyButtonContent>
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <p>
        {confirm
          ? `确认解除${name}绑定？`
          : `解绑后将无法使用${name}快捷登录。`}
      </p>
      <button
        aria-busy={submitting}
        class="atv-account-button is-danger atv-busy-btn"
        onClick={() => {
          if (!confirm) {
            setConfirm(true);
            return;
          }
          run(async () => {
            const { id } = account[provider];
            if (id !== expectedId) {
              throw new Error("豆瓣未提供可识别的解绑方式。");
            }
            const url = new URL(`/passport/unbind_${slug}`, accountOrigin);
            url.search = new URLSearchParams({
              openid_type: id,
              redir: settingsUrl,
            }).toString();
            await gmGetResponse(url.href, settingsUrl);
            const current = await loadAccount();
            if (current[provider].bound) {
              throw new Error(`豆瓣未确认${name}解绑。`);
            }
            await finish(`已解绑${name}账号`);
          });
        }}
        type="button"
      >
        <BusyButtonContent busy={submitting} busyLabel={`正在解绑${name}`}>
          {confirm ? "确认解绑" : "继续解绑"}
        </BusyButtonContent>
      </button>
    </>
  );
};

export { Security };
export type { Report, Run };
