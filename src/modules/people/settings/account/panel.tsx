import { useEffect, useRef, useState } from "preact/hooks";

import { BusyButtonContent } from "@/shared/components/common/loading-spinner";

import { AppGrants, Danger } from "./actions";
import { Captcha } from "./captcha";
import type { ChallengeProof, PendingChallenge } from "./captcha";
import {
  AccountChallengeError,
  accountPost,
  loadAccount,
  profileFields,
  saveAvatar,
  uploadAvatar,
} from "./native";
import type { Account, Profile } from "./native";
import { domainPattern, ProfileEditor } from "./profile";
import { Security } from "./security";
import type { Report, Run } from "./security";

type AccountSettingsPanelProps = {
  doc: Document;
  onProfileChanged: () => void;
  report: Report;
};

type AccountActionScope = "danger" | "profile" | "security";

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "豆瓣暂时无法完成操作，请稍后重试。";

const AccountSettingsPanel = ({
  doc,
  onProfileChanged,
  report,
}: AccountSettingsPanelProps) => {
  const [account, setAccount] = useState<Account | null>(null);
  const [draft, setDraft] = useState<Profile | null>(null);
  const [avatar, setAvatar] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [activeAction, setActiveAction] = useState<AccountActionScope | null>(
    null
  );
  const [pending, setPending] = useState<PendingChallenge | null>(null);
  const mounted = useRef(true);
  const locked = useRef(false);
  const busy = activeAction !== null;

  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react/immutability -- Track the active account request through unmount.
    mounted.current = true;
    const load = async () => {
      try {
        const next = await loadAccount(controller.signal);
        if (!controller.signal.aborted) {
          setAccount(next);
          setDraft(next.profile);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(errorMessage(error));
        }
      }
    };
    void load();
    return () => {
      // eslint-disable-next-line react/immutability -- Discard results for the closed panel.
      mounted.current = false;
      controller.abort();
    };
  }, [loadAttempt]);

  useEffect(() => {
    if (!avatar) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(avatar);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatar]);

  const release = () => {
    // eslint-disable-next-line react/immutability -- Release the write guard after the request settles.
    locked.current = false;
    if (mounted.current) {
      setActiveAction(null);
    }
  };

  const runScoped =
    (scope: AccountActionScope): Run =>
    (task) => {
      if (locked.current) {
        return;
      }
      // eslint-disable-next-line react/immutability -- Prevent duplicate submissions before the next render.
      locked.current = true;
      setActiveAction(scope);
      const execute = async (proof?: ChallengeProof) => {
        try {
          await task(proof);
        } catch (error) {
          if (!mounted.current) {
            return;
          }
          if (error instanceof AccountChallengeError) {
            setPending({
              challenge: error,
              resume: (result) => {
                setPending(null);
                void execute(result);
              },
            });
            return;
          }
          report(errorMessage(error), true);
        }
        release();
      };
      void execute();
    };
  const runProfile = runScoped("profile");
  const runSecurity = runScoped("security");
  const runDanger = runScoped("danger");

  const refresh = async () => {
    const next = await loadAccount();
    if (mounted.current) {
      setAccount(next);
    }
    return next;
  };

  if (!(account && draft)) {
    return (
      <div class="atv-account-panel">
        <div class="atv-account-card atv-settings-card">
          {loadError ? (
            <div class="atv-account-row">
              <p role="alert">{loadError}</p>
              <button
                class="atv-account-button"
                onClick={() => {
                  setLoadError("");
                  setLoadAttempt(loadAttempt + 1);
                }}
                type="button"
              >
                重试
              </button>
            </div>
          ) : (
            <div aria-busy="true" class="atv-settings-skeleton">
              <output class="atv-sr-only">正在加载账号资料</output>
              <div aria-hidden="true" class="atv-settings-skeleton-row">
                <div class="atv-settings-skeleton-media">
                  <span class="atv-skeleton-block atv-settings-skeleton-avatar" />
                  <div class="atv-settings-skeleton-lines">
                    <span class="atv-skeleton-block atv-settings-skeleton-line" />
                    <span class="atv-skeleton-block atv-settings-skeleton-line is-short" />
                  </div>
                </div>
                <span class="atv-skeleton-block atv-settings-skeleton-pill" />
              </div>
              <div aria-hidden="true" class="atv-settings-skeleton-grid">
                <span class="atv-skeleton-block atv-settings-skeleton-input" />
                <span class="atv-skeleton-block atv-settings-skeleton-input" />
                <span class="atv-skeleton-block atv-settings-skeleton-input" />
                <span class="atv-skeleton-block atv-settings-skeleton-input" />
              </div>
              {[0, 1, 2].map((row) => (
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
            </div>
          )}
        </div>
      </div>
    );
  }

  const savedFields = profileFields(account.profile, account.profile);
  const draftFields = profileFields(account.profile, draft);
  const profileChanged =
    JSON.stringify(savedFields) !== JSON.stringify(draftFields);
  const changed = profileChanged || Boolean(avatar);
  const idleStatus = changed ? "有未保存的资料更改" : "资料已同步";
  const busyStatus = pending ? "请完成豆瓣安全验证" : "正在保存账号设置";
  const valid =
    Boolean(draft.nickname.trim()) &&
    (Boolean(account.profile.domain) ||
      !draft.domain ||
      domainPattern.test(draft.domain));
  const save = () => {
    if (!changed || !valid) {
      return;
    }
    let confirmed = account;
    let profileSaved = false;
    let uploadedAvatar = "";
    let challenged = "";
    const publish = (profile: Profile) => {
      confirmed = { ...confirmed, profile };
      if (mounted.current) {
        setAccount(confirmed);
        onProfileChanged();
      }
    };
    runProfile(async (proof) => {
      try {
        if (profileChanged && !profileSaved) {
          await accountPost("user/update_profile", account.ck, {
            ...draftFields,
            ...(challenged === "profile" ? proof : undefined),
          });
          profileSaved = true;
          publish({ ...draft, nickname: draftFields.pf_name });
        }
        if (avatar && mounted.current) {
          if (!uploadedAvatar) {
            uploadedAvatar = await uploadAvatar(
              account.ck,
              avatar,
              challenged === "upload" ? proof : undefined
            );
          }
          await saveAvatar(
            account.ck,
            uploadedAvatar,
            doc,
            challenged === "avatar" ? proof : undefined
          );
          publish({ ...confirmed.profile, avatar: uploadedAvatar });
        }
      } catch (error) {
        if (error instanceof AccountChallengeError) {
          if (profileChanged && !profileSaved) {
            challenged = "profile";
          } else {
            challenged = uploadedAvatar ? "avatar" : "upload";
          }
          throw error;
        }
        if (profileSaved) {
          throw new Error(
            `基本资料已保存，头像更新失败。${errorMessage(error)}`,
            { cause: error }
          );
        }
        throw error;
      }
      if (!mounted.current) {
        return;
      }
      try {
        const next = await refresh();
        if (mounted.current) {
          setDraft(next.profile);
          setAvatar(null);
          report("资料已保存");
        }
      } catch {
        if (mounted.current) {
          setDraft(confirmed.profile);
          setAvatar(null);
          report("资料已保存，暂时无法刷新豆瓣资料。", true);
        }
      }
    });
  };

  return (
    <>
      <div class="atv-account-panel">
        <ProfileEditor
          busy={busy}
          change={(next) => setDraft({ ...draft, ...next })}
          draft={draft}
          pickAvatar={(file) => {
            if (
              !file.type.startsWith("image/") ||
              file.size > 12 * 1024 * 1024
            ) {
              report("请选择不超过 12 MB 的图片。", true);
              return;
            }
            setAvatar(file);
          }}
          preview={preview}
          saved={account.profile}
        />
        <Security
          account={account}
          busy={busy}
          refresh={refresh}
          report={report}
          run={runSecurity}
          submitting={activeAction === "security" && !pending}
        />
        {pending ? (
          <Captcha
            cancel={() => {
              setPending(null);
              release();
            }}
            doc={doc}
            pending={pending}
          />
        ) : null}
        <AppGrants report={report} />
        <Danger
          busy={busy}
          nickname={account.profile.nickname}
          run={runDanger}
        />
      </div>
      <footer
        class={`atv-account-settings-dock atv-progress-rail${busy ? " is-loading" : ""}`}
      >
        <output class="atv-sr-only">{busy ? busyStatus : ""}</output>
        <output class="atv-settings-status" data-dirty={changed}>
          {idleStatus}
        </output>
        <div class="atv-account-controls">
          {changed ? (
            <button
              class="atv-people-pill-btn is-ghost is-compact"
              disabled={busy}
              onClick={() => {
                setDraft(account.profile);
                setAvatar(null);
              }}
              type="button"
            >
              撤销
            </button>
          ) : null}
          <button
            aria-busy={activeAction === "profile" && !pending}
            class="atv-people-pill-btn is-primary is-compact atv-busy-btn"
            disabled={busy || !changed || !valid}
            onClick={save}
            type="button"
          >
            <BusyButtonContent
              busy={activeAction === "profile" && !pending}
              busyLabel="正在保存资料更改"
            >
              保存更改
            </BusyButtonContent>
          </button>
        </div>
      </footer>
    </>
  );
};

export { AccountSettingsPanel };
export type { AccountSettingsPanelProps };
