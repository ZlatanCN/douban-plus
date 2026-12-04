import { useEffect, useState } from "preact/hooks";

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
}) => (
  <section class="atv-account-group">
    <h3>基本资料</h3>
    <fieldset class="atv-account-card" disabled={busy}>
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
          <div class="atv-account-copy">
            <strong>昵称</strong>
            <p>昵称每 30 天可修改一次，创作者每 180 天可修改一次。</p>
          </div>
          <input
            aria-label="昵称"
            onInput={(event) => change({ nickname: event.currentTarget.value })}
            value={draft.nickname}
          />
        </div>
        <div class="atv-account-profile-field">
          <div class="atv-account-copy">
            <strong>个性域名</strong>
            <p>
              {saved.domain
                ? "个性域名已设置。"
                : "字母开头，最多 15 个英文字母、数字、下划线或连字符，设置后不可修改。"}
            </p>
          </div>
          <div>
            <label class="atv-account-domain">
              <span>people/</span>
              <input
                aria-invalid={Boolean(
                  draft.domain &&
                  !domainPattern.test(draft.domain) &&
                  !saved.domain
                )}
                aria-label="个性域名"
                autoCapitalize="none"
                maxLength={15}
                onInput={(event) =>
                  change({ domain: event.currentTarget.value })
                }
                readOnly={Boolean(saved.domain)}
                value={draft.domain}
              />
            </label>
            {draft.domain &&
            !saved.domain &&
            !domainPattern.test(draft.domain) ? (
              <p class="atv-account-error">域名格式有误</p>
            ) : null}
          </div>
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
      <div class="atv-account-row atv-account-profile-birthday">
        <div class="atv-account-profile-field">
          <strong class="atv-account-copy">生日</strong>
          <div class="atv-account-controls">
            <input
              aria-label="生日"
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
    </fieldset>
  </section>
);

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
  return (
    <div class="atv-account-profile-field">
      <strong class="atv-account-copy">{label}</strong>
      <button
        aria-expanded={open}
        aria-label={`选择${label}`}
        class="atv-account-place-trigger"
        onClick={() => setOpen(!open)}
        type="button"
      >
        {value.name || "未设置"}
      </button>
      {open ? (
        <RegionPicker
          onSelect={(region) => {
            change({ id: region.id, name: region.name });
            setOpen(false);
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
  const [status, setStatus] = useState("");
  const current = path.at(-1);
  const regionId = current?.id ?? root;
  const children = current?.children;

  useEffect(() => {
    if (children?.length) {
      setRegions(children);
      setStatus("");
      return;
    }
    const controller = new AbortController();
    setRegions([]);
    setStatus("正在加载地区…");
    const load = async () => {
      try {
        const list = await loadRegions(regionId, controller.signal);
        if (!controller.signal.aborted) {
          setRegions(list);
          setStatus(list.length ? "" : "暂无地区");
        }
      } catch {
        if (!controller.signal.aborted) {
          setStatus("无法加载地区，请重新选择。");
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [children, regionId]);

  return (
    <div class="atv-account-drawer">
      <div class="atv-account-controls">
        <select
          aria-label="地区分类"
          value={root}
          onChange={(event) => {
            setRoot(event.currentTarget.value);
            setPath([]);
          }}
        >
          <option value="directly">直达链接</option>
          <option value="china">中国大陆</option>
          <option value="zone">国家和地区</option>
        </select>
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
      {status ? <output>{status}</output> : null}
      <div class="atv-account-controls">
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
    </div>
  );
};

export { domainPattern, ProfileEditor };
