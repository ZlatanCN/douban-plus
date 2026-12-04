import { useEffect, useState } from "preact/hooks";

import { gmGetResponse } from "@/shared/utils/request";

import type { ChallengeProof } from "./captcha";
import { accountOrigin, accountPost, loadAccount, settingsUrl } from "./native";
import type { Account } from "./native";

type Run = (task: (proof?: ChallengeProof) => Promise<void>) => void;
type Report = (message: string, error?: boolean) => void;
type Drawer = "password" | "phone" | "email" | "wechat" | "weibo";

const credentialRow = (
  label: string,
  description: string,
  badge: string,
  action: string
) => ({ action, badge, description, label });

const Security = ({
  account,
  doc,
  busy,
  run,
  report,
  refresh,
}: {
  account: Account;
  doc: Document;
  busy: boolean;
  run: Run;
  report: Report;
  refresh: () => Promise<Account>;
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
      account.phone ? "换绑手机" : "绑定手机"
    ),
    email: credentialRow(
      "绑定邮箱",
      "用于登录、找回密码和接收安全提醒。",
      account.email || "未绑定",
      account.email ? "更换邮箱" : "绑定邮箱"
    ),
    wechat: credentialRow(
      "微信账号",
      "使用微信快捷登录豆瓣。",
      account.wechat.bound ? "已绑定" : "未绑定",
      account.wechat.bound ? "解绑微信" : "绑定微信"
    ),
    weibo: credentialRow(
      "新浪微博",
      "使用微博快捷登录豆瓣。",
      account.weibo.bound ? "已绑定" : "未绑定",
      account.weibo.bound ? "解绑微博" : "绑定微博"
    ),
  };

  return (
    <section class="atv-account-group">
      <h3>安全凭据与第三方绑定</h3>
      <div class="atv-account-card">
        {(
          Object.entries(rows) as [Drawer, ReturnType<typeof credentialRow>][]
        ).map(([id, row]) => (
          <div class="atv-account-item" key={id}>
            <div class="atv-account-row">
              <div class="atv-account-copy">
                <strong>{row.label}</strong>{" "}
                <span class="atv-account-badge">{row.badge}</span>
                <p>{row.description}</p>
              </div>
              <button
                aria-expanded={drawer === id}
                class="atv-account-button"
                disabled={busy}
                onClick={() => setDrawer(drawer === id ? null : id)}
                type="button"
              >
                {drawer === id ? "收起" : row.action}
              </button>
            </div>
            {drawer === id ? (
              <fieldset class="atv-account-drawer" disabled={busy}>
                {id === "password" ? (
                  <PasswordForm account={account} finish={finish} run={run} />
                ) : null}
                {id === "email" || id === "phone" ? (
                  <VerificationForm
                    account={account}
                    channel={id}
                    finish={finish}
                    run={run}
                    report={report}
                  />
                ) : null}
                {id === "wechat" || id === "weibo" ? (
                  <ProviderForm
                    account={account}
                    doc={doc}
                    finish={finish}
                    provider={id}
                    run={run}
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
  run,
  finish,
}: {
  account: Account;
  run: Run;
  finish: (message: string) => Promise<void>;
}) => {
  const [old, setOld] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const valid =
    next.length >= 8 &&
    [/[A-Z]/u, /[a-z]/u, /\d/u, /[^\da-z\s]/iu].filter((rule) =>
      rule.test(next)
    ).length >= 3;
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
      <p>新密码不少于 8 位，至少包含大写字母、小写字母、数字、符号中的三种。</p>
      <div class="atv-account-fields">
        {account.hasPassword ? (
          <input
            aria-label="当前密码"
            autoComplete="current-password"
            onInput={(e) => setOld(e.currentTarget.value)}
            placeholder="当前密码"
            required
            type="password"
            value={old}
          />
        ) : null}
        <input
          aria-label="新密码"
          autoComplete="new-password"
          onInput={(e) => setNext(e.currentTarget.value)}
          placeholder="新密码"
          required
          type="password"
          value={next}
        />
        <input
          aria-label="确认新密码"
          autoComplete="new-password"
          onInput={(e) => setRepeat(e.currentTarget.value)}
          placeholder="确认新密码"
          required
          type="password"
          value={repeat}
        />
      </div>
      {repeat && repeat !== next ? (
        <p class="atv-account-error">两次输入的密码不一致。</p>
      ) : null}
      <button
        class="atv-account-button is-primary"
        disabled={!valid || repeat !== next || (account.hasPassword && !old)}
        type="submit"
      >
        {account.hasPassword ? "确认修改" : "设置密码"}
      </button>
    </form>
  );
};

const VerificationForm = ({
  account,
  channel,
  finish,
  run,
  report,
}: {
  account: Account;
  channel: "email" | "phone";
  finish: (message: string) => Promise<void>;
  run: Run;
  report: Report;
}) => {
  const isPhone = channel === "phone";
  const rebind = isPhone && Boolean(account.phone);
  const [oldPhone, setOldPhone] = useState("");
  const [stage, setStage] = useState(rebind ? "old" : "destination");
  const [area, setArea] = useState("+86");
  const [target, setTarget] = useState("");
  const [code, setCode] = useState("");
  const [deadline, setDeadline] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const referer = `${accountOrigin}/passport/${rebind ? "rebind_phone" : `bind_${channel}`}`;
  const prefix = rebind ? "rebind" : "bind";
  const codeStage = stage === "code";
  const targetLabel = isPhone ? "新手机号" : "邮箱地址";
  const destinationLabel = stage === "old" ? "原手机号" : targetLabel;
  const codeAction = codeStage ? "完成验证" : "获取验证码";
  const submitLabel = stage === "old" ? "下一步" : codeAction;
  const value = target.trim();
  const areaCode = area.trim();
  const targetValid = isPhone
    ? /^\+\d{1,4}$/u.test(areaCode) && /^\d{4,15}$/u.test(value)
    : /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value);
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

  const send = () =>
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

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (stage === "old" && targetValid) {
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
          send();
        } else if (stage === "code" && /^\d+$/u.test(code.trim())) {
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
      <div class="atv-account-fields">
        {stage === "code" ? (
          <>
            <p>
              验证码已发送至 {isPhone ? `${areaCode} ` : ""}
              {value}。
            </p>
            <input
              aria-label="验证码"
              autoComplete="one-time-code"
              inputMode="numeric"
              onInput={(event) => setCode(event.currentTarget.value)}
              placeholder="验证码"
              required
              value={code}
            />
          </>
        ) : (
          <>
            {isPhone ? (
              <input
                aria-label="国家或地区区号"
                autoComplete="tel-country-code"
                inputMode="tel"
                onInput={(event) => setArea(event.currentTarget.value)}
                required
                value={area}
              />
            ) : null}
            <input
              aria-label={destinationLabel}
              autoComplete={isPhone ? "tel-national" : "email"}
              onInput={(event) => setTarget(event.currentTarget.value)}
              placeholder={`输入${destinationLabel}`}
              required
              list={undefined}
              type={isPhone ? "tel" : "email"}
              value={target}
            />
          </>
        )}
      </div>
      <div class="atv-account-controls">
        <button
          class="atv-account-button is-primary"
          disabled={
            stage === "code" ? !/^\d+$/u.test(code.trim()) : !targetValid
          }
          type="submit"
        >
          {submitLabel}
        </button>
        {stage === "code" ? (
          <button
            class="atv-account-button"
            disabled={remaining > 0}
            onClick={send}
            type="button"
          >
            {remaining ? `${remaining} 秒后重新发送` : "重新发送"}
          </button>
        ) : null}
      </div>
    </form>
  );
};

const ProviderForm = ({
  account,
  doc,
  finish,
  provider,
  run,
}: {
  account: Account;
  doc: Document;
  finish: (message: string) => Promise<void>;
  provider: "wechat" | "weibo";
  run: Run;
}) => {
  const [confirm, setConfirm] = useState(false);
  const [opened, setOpened] = useState(false);
  const { bound } = account[provider];
  const name = provider === "wechat" ? "微信" : "微博";
  const slug = provider === "wechat" ? "wechat" : "sina";
  const entry = new URL(
    `/connect/${provider === "wechat" ? "wechat" : "sina_weibo"}/?from=douban-web`,
    accountOrigin
  );

  if (!bound) {
    return (
      <>
        <p>在{name}授权窗口完成确认后，返回这里检查绑定状态。</p>
        <div class="atv-account-controls">
          <a
            class="atv-account-button"
            href={entry.href}
            onClick={(event) => {
              event.preventDefault();
              doc.defaultView?.open(
                entry.href,
                "_blank",
                "noopener,noreferrer,popup"
              );
              setOpened(true);
            }}
            rel="noopener noreferrer"
            target="_blank"
          >
            打开{name}授权
          </a>
          {opened ? (
            <button
              class="atv-account-button is-primary"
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
              检查绑定状态
            </button>
          ) : null}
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
        class="atv-account-button is-danger"
        onClick={() => {
          if (!confirm) {
            setConfirm(true);
            return;
          }
          run(async () => {
            const { id } = account[provider];
            if (id !== (provider === "wechat" ? "110" : "104")) {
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
        {confirm ? "确认解绑" : "继续解绑"}
      </button>
    </>
  );
};

export { Security };
export type { Report, Run };
