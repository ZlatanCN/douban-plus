import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "preact/hooks";

import { IconChevron } from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";

import { SettingsChoices } from "../choices";
import { loadRegions } from "./native";
import type { Place, Profile, Region } from "./native";

const domainPattern = /^[A-Za-z][A-Za-z0-9_-]{0,14}$/u;

const ProfileEditor = ({
  saved,
  draft,
  preview,
  busy,
  change,
  pickAvatar,
}: {
  saved: Profile;
  draft: Profile;
  preview: string;
  busy: boolean;
  change: (next: Partial<Profile>) => void;
  pickAvatar: (file: File) => void;
}) => {
  const id = useId();
  const nicknameError = !draft.nickname.trim();
  const domainError = Boolean(
    draft.domain && !saved.domain && !domainPattern.test(draft.domain)
  );
  return (
    <section class="atv-account-group">
      <h3 class="atv-settings-group-title">基本资料</h3>
      <fieldset class="atv-account-card atv-settings-card" disabled={busy}>
        <div class="atv-account-row atv-account-profile-avatar">
          <div class="atv-account-avatar">
            <SafeImage
              alt="头像预览"
              fallback={[...draft.nickname][0] ?? "豆"}
              src={preview || draft.avatar}
            />
            <div class="atv-account-copy">
              <strong>头像</strong>
              <p>上传图片后预览，保存后更新主页头像。</p>
            </div>
          </div>
          <label class="atv-account-button atv-account-upload">
            更换头像
            <input
              accept="image/*"
              aria-label="更换头像"
              type="file"
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                if (file) {
                  pickAvatar(file);
                }
                event.currentTarget.value = "";
              }}
            />
          </label>
        </div>
        <div class="atv-account-profile-grid">
          <div class="atv-account-profile-field">
            <label class="atv-account-copy" htmlFor={`${id}-nickname`}>
              昵称
            </label>
            <input
              aria-describedby={`${id}-nickname-hint${nicknameError ? ` ${id}-nickname-error` : ""}`}
              aria-invalid={nicknameError}
              id={`${id}-nickname`}
              name="nickname"
              onInput={(event) =>
                change({ nickname: event.currentTarget.value })
              }
              required
              value={draft.nickname}
            />
            <p id={`${id}-nickname-hint`}>
              昵称每 30 天可修改一次，创作者每 180 天可修改一次。
            </p>
            <output class="atv-account-error" id={`${id}-nickname-error`}>
              {nicknameError ? "请输入昵称。" : ""}
            </output>
          </div>
          <div class="atv-account-profile-field">
            <label class="atv-account-copy" htmlFor={`${id}-domain`}>
              个性域名
            </label>
            <div class="atv-account-domain">
              <span aria-hidden="true">people/</span>
              <input
                aria-describedby={`${id}-domain-hint${domainError ? ` ${id}-domain-error` : ""}`}
                aria-invalid={domainError}
                autoCapitalize="none"
                id={`${id}-domain`}
                maxLength={15}
                name="domain"
                onInput={(event) =>
                  change({ domain: event.currentTarget.value })
                }
                placeholder="暂未设置"
                readOnly={Boolean(saved.domain)}
                value={draft.domain}
              />
            </div>
            <p id={`${id}-domain-hint`}>
              {saved.domain
                ? "个性域名已设置。"
                : "字母开头，最多 15 个英文字母、数字、下划线或连字符，设置后不可修改。"}
            </p>
            <output class="atv-account-error" id={`${id}-domain-error`}>
              {domainError ? "域名格式有误" : ""}
            </output>
          </div>
        </div>
        <div class="atv-account-profile-grid">
          <PlaceRow
            label="常居地"
            value={draft.location}
            change={(location) => change({ location })}
          />
          <PlaceRow
            label="家乡"
            value={draft.hometown}
            change={(hometown) => change({ hometown })}
          />
          <div class="atv-account-profile-visibility">
            <span>家乡可见范围</span>
            <SettingsChoices
              label="家乡可见范围"
              mode="segment"
              onChange={(hometownScope) => change({ hometownScope })}
              options={[
                { label: "公开可见", value: "public" },
                { label: "仅同乡可见", value: "only_local" },
              ]}
              value={draft.hometownScope}
            />
          </div>
        </div>
        <div class="atv-account-row atv-account-profile-field atv-account-profile-birthday">
          <label class="atv-account-copy" htmlFor={`${id}-birthday`}>
            生日
          </label>
          <div class="atv-account-controls atv-account-birthday-controls">
            <div class="atv-account-controls">
              <input
                id={`${id}-birthday`}
                onInput={(event) =>
                  change({ birthday: event.currentTarget.value })
                }
                type="date"
                value={draft.birthday}
              />
              {draft.birthday ? (
                <button
                  aria-label="清除生日"
                  class="atv-account-button"
                  onClick={() => change({ birthday: "" })}
                  type="button"
                >
                  ×
                </button>
              ) : null}
            </div>
            <SettingsChoices
              label="生日可见范围"
              mode="segment"
              onChange={(birthdayScope) => change({ birthdayScope })}
              options={[
                { label: "公开可见", value: "public" },
                { label: "保密", value: "private" },
              ]}
              value={draft.birthdayScope}
            />
          </div>
        </div>
      </fieldset>
    </section>
  );
};

const PlaceRow = ({
  label,
  value,
  change,
}: {
  label: string;
  value: Place;
  change: (place: Place) => void;
}) => {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div class="atv-account-profile-field">
      <strong class="atv-account-copy">{label}</strong>
      <button
        aria-expanded={open}
        aria-label={`${label}：${value.name || "未设置"}`}
        class="atv-account-place-trigger"
        onClick={() => setOpen(!open)}
        ref={trigger}
        type="button"
      >
        {value.name || "未设置"}
      </button>
      {open ? (
        <RegionPicker
          onSelect={(region) => {
            change({ id: region.id, name: region.name });
            setOpen(false);
            trigger.current?.focus();
          }}
        />
      ) : null}
    </div>
  );
};

const RegionPicker = ({ onSelect }: { onSelect: (place: Place) => void }) => {
  const [root, setRoot] = useState("directly");
  const [path, setPath] = useState<Region[]>([]);
  const [regions, setRegions] = useState<Region[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [attempt, setAttempt] = useState(0);
  const category = useRef<HTMLSelectElement>(null);
  useLayoutEffect(() => category.current?.focus(), []);
  const current = path.at(-1);
  const regionId = current?.id ?? root;
  const children = current?.children;

  useEffect(() => {
    if (children?.length) {
      setRegions(children);
      setStatus("ready");
      return;
    }
    const controller = new AbortController();
    setRegions([]);
    setStatus("loading");
    const load = async () => {
      try {
        const list = await loadRegions(regionId, controller.signal);
        if (!controller.signal.aborted) {
          setRegions(list);
          setStatus("ready");
        }
      } catch {
        if (!controller.signal.aborted) {
          setStatus("error");
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [attempt, children, regionId]);

  return (
    <div class="atv-account-drawer">
      <div class="atv-account-controls">
        <div class="atv-account-region-category">
          <select
            aria-label="地区分类"
            ref={category}
            value={root}
            onChange={(event) => {
              setRoot(event.currentTarget.value);
              setPath([]);
            }}
          >
            <option value="directly">热门城市</option>
            <option value="china">中国大陆</option>
            <option value="world">国家和地区</option>
          </select>
          <IconChevron />
        </div>
        {current ? (
          <button
            class="atv-account-button"
            onClick={() => setPath(path.slice(0, -1))}
            type="button"
          >
            上一级
          </button>
        ) : null}
        {current?.habitable ? (
          <button
            class="atv-account-button"
            onClick={() => onSelect(current)}
            type="button"
          >
            选择{current.name}
          </button>
        ) : null}
      </div>
      {status === "loading" ? (
        <output>
          <LoadingSpinner size="inline" />
          <span class="atv-sr-only">正在加载地区</span>
        </output>
      ) : null}
      {status === "error" ? (
        <div class="atv-account-controls">
          <output>无法加载地区。</output>
          <button
            class="atv-account-button"
            onClick={() => setAttempt((value) => value + 1)}
            type="button"
          >
            重试
          </button>
        </div>
      ) : null}
      {status === "ready" && !regions.length ? <output>暂无地区</output> : null}
      {regions.length ? (
        <div class="atv-account-controls atv-account-region-options">
          {regions.map((region) => (
            <button
              class="atv-account-button"
              key={region.id}
              onClick={() => {
                if (region.habitable && !region.children.length) {
                  onSelect(region);
                } else {
                  setPath([...path, region]);
                }
              }}
              type="button"
            >
              {region.name}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export { domainPattern, ProfileEditor };
