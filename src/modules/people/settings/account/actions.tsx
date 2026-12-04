import { useEffect, useState } from "preact/hooks";

import {
  advanceDeletion,
  isInputType,
  loadAppGrants,
  revokeAppGrant,
  startDeletion,
} from "./forms";
import type { AppGrant, DeletionStep } from "./forms";
import type { Report, Run } from "./security";

const AppGrants = ({ report }: { report: Report }) => {
  const [items, setItems] = useState<AppGrant[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const grants = await loadAppGrants(controller.signal);
        if (!controller.signal.aborted) {
          setItems(grants);
        }
      } catch (error_) {
        if (!controller.signal.aborted) {
          setError(
            error_ instanceof Error ? error_.message : "无法加载应用授权。"
          );
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [attempt]);

  const revoke = async (item: AppGrant) => {
    if (pending || !items) {
      return;
    }
    const previous = items;
    setPending(true);
    setItems(previous.filter((value) => value.id !== item.id));
    try {
      setItems(await revokeAppGrant(item));
      report("已取消应用授权");
    } catch (error_) {
      setItems(previous);
      report(error_ instanceof Error ? error_.message : "取消授权失败。", true);
    }
    setPending(false);
  };

  return (
    <section class="atv-account-group">
      <h3 class="atv-settings-group-title">第三方应用授权</h3>
      <div
        class="atv-account-card atv-settings-card"
        aria-busy={pending || (!items && !error)}
      >
        {error ? (
          <div class="atv-account-row">
            <p role="alert">{error}</p>
            <button
              class="atv-account-button"
              onClick={() => {
                setError("");
                setAttempt(attempt + 1);
              }}
              type="button"
            >
              重试
            </button>
          </div>
        ) : null}
        {!error && !items ? (
          <>
            <output class="atv-sr-only">正在加载应用授权</output>
            {[0, 1].map((row) => (
              <div
                aria-hidden="true"
                class="atv-settings-skeleton-row"
                key={row}
              >
                <div class="atv-settings-skeleton-lines">
                  <span class="atv-skeleton-block atv-settings-skeleton-line" />
                  <span class="atv-skeleton-block atv-settings-skeleton-line is-short" />
                </div>
                <span class="atv-skeleton-block atv-settings-skeleton-pill" />
              </div>
            ))}
          </>
        ) : null}
        {items?.length === 0 && pending ? (
          <>
            <output class="atv-sr-only">正在取消应用授权</output>
            <div aria-hidden="true" class="atv-settings-skeleton-row">
              <div class="atv-settings-skeleton-lines">
                <span class="atv-skeleton-block atv-settings-skeleton-line" />
              </div>
              <span class="atv-skeleton-block atv-settings-skeleton-pill" />
            </div>
          </>
        ) : null}
        {items?.length === 0 && !pending ? (
          <div class="atv-account-row">
            <p>你还没有授权任何第三方应用。</p>
          </div>
        ) : null}
        {items?.map((item) => (
          <div class="atv-account-row" key={item.id}>
            <div class="atv-account-copy">
              <strong>{item.name}</strong>
            </div>
            <button
              aria-label={`取消 ${item.name} 的授权`}
              class="atv-account-button"
              disabled={pending}
              onClick={() => {
                void revoke(item);
              }}
              type="button"
            >
              取消授权
            </button>
          </div>
        ))}
      </div>
    </section>
  );
};

const Danger = ({
  busy,
  nickname,
  run,
}: {
  busy: boolean;
  nickname: string;
  run: Run;
}) => {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [step, setStep] = useState<DeletionStep | null>(null);
  const [result, setResult] = useState<"completed" | "unconfirmed" | null>(
    null
  );
  const toggle = () => {
    setOpen(!open);
    if (open && result === "unconfirmed") {
      setResult(null);
    }
    setConfirmation("");
    setStep(null);
  };

  return (
    <section class="atv-account-group">
      <h3 class="atv-settings-group-title">危险操作</h3>
      <div class="atv-account-card atv-settings-card is-danger">
        <div class="atv-account-row">
          <div class="atv-account-copy">
            <strong>注销豆瓣账号</strong>
            <p>注销后账号和相关数据将无法恢复，请谨慎操作。</p>
          </div>
          <button
            aria-expanded={open}
            class="atv-account-button is-danger"
            disabled={busy}
            onClick={toggle}
            type="button"
          >
            {open ? "收起" : "注销账号"}
          </button>
        </div>
        {open && result ? (
          <div class="atv-account-drawer">
            <p role={result === "completed" ? "status" : "alert"}>
              {result === "completed"
                ? "豆瓣已确认账号注销。"
                : "未能确认注销结果。请先核对豆瓣账号状态，再决定是否继续。"}
            </p>
          </div>
        ) : null}
        {open && !result ? (
          <div class="atv-account-drawer">
            <label class="atv-account-field">
              请输入当前昵称「{nickname}」以继续。
              <input
                autoComplete="off"
                disabled={busy || Boolean(step)}
                onInput={(event) => setConfirmation(event.currentTarget.value)}
                value={confirmation}
              />
            </label>
            {step ? (
              <NativeDeletionStep
                key={`${step.referer}|${step.action}`}
                step={step}
                disabled={busy || confirmation !== nickname}
                advance={(fields) =>
                  run(async () => {
                    const next = await advanceDeletion(step, fields);
                    if (typeof next === "string") {
                      setStep(null);
                      setResult(next);
                    } else {
                      setStep(next);
                    }
                  })
                }
              />
            ) : (
              <button
                class="atv-account-button is-danger"
                disabled={busy || !nickname || confirmation !== nickname}
                onClick={() => run(async () => setStep(await startDeletion()))}
                type="button"
              >
                继续注销账号
              </button>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
};

const NativeDeletionStep = ({
  step,
  disabled,
  advance,
}: {
  step: DeletionStep;
  disabled: boolean;
  advance: (fields: URLSearchParams) => void;
}) => {
  const [remaining, setRemaining] = useState(step.wait);
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (!step.wait) {
      return;
    }
    const deadline = Date.now() + step.wait * 1000;
    const timer = setInterval(
      () =>
        setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))),
      250
    );
    return () => clearInterval(timer);
  }, [step]);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (disabled || remaining > 0) {
          return;
        }
        const fields = new URLSearchParams(step.hidden);
        const values = new FormData(event.currentTarget);
        for (const [key, value] of values) {
          if (typeof value === "string") {
            fields.append(key, value);
          }
        }
        advance(fields);
      }}
    >
      {[...new Set(step.text)].map((text) => (
        <p key={text}>{text}</p>
      ))}
      <fieldset class="atv-account-fields" disabled={disabled}>
        {step.fields.map((field) => (
          <label
            class={`atv-account-field${field.type === "checkbox" ? " is-checkbox" : ""}`}
            key={field.name}
          >
            {field.type === "checkbox" ? (
              <input
                name={field.name}
                required={field.required}
                type="checkbox"
                value={field.value}
              />
            ) : null}
            {field.label}
            {field.options ? (
              <select
                defaultValue={field.value}
                name={field.name}
                onChange={
                  field.name === "reason"
                    ? (event) => setReason(event.currentTarget.value)
                    : undefined
                }
                required={field.required}
              >
                {field.type === "radio" ? (
                  <option value="">请选择</option>
                ) : null}
                {field.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : null}
            {field.type === "textarea" ? (
              <textarea
                defaultValue={field.value}
                name={field.name}
                required={field.required}
              />
            ) : null}
            {field.type === "password" ? (
              <input
                autoComplete="off"
                name={field.name}
                required={field.required}
                type="password"
              />
            ) : null}
            {isInputType(field.type) &&
            field.type !== "checkbox" &&
            field.type !== "password" ? (
              <input
                autoComplete="off"
                defaultValue={field.value}
                name={field.name}
                required={
                  field.required ||
                  (field.name === "other_reason" && reason === "0")
                }
                list={undefined}
                type={field.type}
              />
            ) : null}
          </label>
        ))}
        <button
          class="atv-account-button is-danger"
          disabled={remaining > 0}
          type="submit"
        >
          {step.submit}
          {remaining > 0 ? `（${remaining} 秒）` : ""}
        </button>
      </fieldset>
    </form>
  );
};

export { AppGrants, Danger };
