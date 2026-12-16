import { useState } from "preact/hooks";

import { DrawerSelect } from "@/shared/components/common/drawer-select";

import "@/shared/styles/drawer-select.css";
import "@/shared/styles/interest-form.css";
import { AlbumChannels } from "./pickers";

import "./settings.css";
import type { AlbumMetadata, AlbumSession } from "./types";

type SettingsProps = {
  session: AlbumSession;
  value: AlbumMetadata;
  disabled: boolean;
  onChange: (patch: Partial<AlbumMetadata>) => void;
  onLogin: () => void;
};

const Switch = ({
  label,
  checked,
  disabled,
  onToggle,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onToggle: (input: HTMLInputElement) => void;
}) => (
  <label class="atv-album-row atv-interest-modal-switch">
    <span>{label}</span>
    <input
      aria-label={label}
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={(event) => onToggle(event.currentTarget)}
    />
    <span class="atv-interest-modal-switch-track" />
  </label>
);

const choices = (form: HTMLFormElement, name: string) =>
  [
    ...form.querySelectorAll<HTMLInputElement>(
      `input[type=radio][name=${name}]`
    ),
  ].map((input) => ({
    id: input.value,
    name:
      input.labels?.[0]?.textContent?.trim() ||
      input.nextSibling?.textContent?.trim() ||
      input.value,
  }));

const AlbumSettings = ({
  session,
  value,
  disabled,
  onChange,
  onLogin,
}: SettingsProps) => {
  const [statement, setStatement] = useState(false);
  const declaration = session.declaration.trim();
  const [query, setQuery] = useState("");
  const matches = session.albums.filter((album) =>
    album.name.toLowerCase().includes(query.trim().toLowerCase())
  );
  return (
    <aside class="atv-album-settings" aria-label="相册设置">
      <fieldset disabled={disabled}>
        <div class="atv-album-tabs">
          <button
            type="button"
            aria-pressed={!value.albumId}
            onClick={() => {
              if (value.albumId) {
                onChange({ albumId: "" });
              }
            }}
          >
            新建相册
          </button>
          <button
            type="button"
            disabled={!session.albums.length}
            aria-pressed={!!value.albumId}
            onClick={() => {
              setQuery("");
              const [first] = session.albums;
              if (first && !value.albumId) {
                setStatement(false);
                onChange({ albumId: first.id });
              }
            }}
          >
            已有相册
          </button>
        </div>
        {value.albumId ? (
          <>
            <input
              class="atv-album-box"
              type="search"
              aria-label="搜索相册"
              placeholder="搜索相册"
              value={query}
              onInput={(e) => setQuery(e.currentTarget.value)}
            />
            {query.trim() &&
              !matches.some((album) => album.id === value.albumId) && (
                <output class="atv-album-hint">
                  已选相册 ·{" "}
                  {
                    session.albums.find((album) => album.id === value.albumId)
                      ?.name
                  }
                </output>
              )}
            <div class="atv-album-options">
              {matches.map((album) => (
                <button
                  key={album.id}
                  type="button"
                  aria-pressed={album.id === value.albumId}
                  onClick={() => onChange({ albumId: album.id })}
                >
                  {album.name}
                </button>
              ))}
              {!matches.length && <output>没有匹配的相册</output>}
            </div>
          </>
        ) : (
          <>
            <label class="atv-album-field">
              <span>
                相册名称 <small>必填</small>
                <small>{value.name.length} / 20</small>
              </span>
              <input
                class="atv-album-box"
                aria-label="相册名称"
                required
                maxLength={20}
                placeholder="填写相册名称"
                value={value.name}
                onInput={(e) => onChange({ name: e.currentTarget.value })}
              />
            </label>
            <label class="atv-album-field">
              <span>
                相册描述<small>{value.intro.length} / 128</small>
              </span>
              <textarea
                class="atv-album-box"
                aria-label="相册描述"
                maxLength={128}
                placeholder="介绍一下这组照片…"
                value={value.intro}
                onInput={(e) => onChange({ intro: e.currentTarget.value })}
              />
            </label>
            <AlbumChannels
              key={String(disabled)}
              channels={value.channels}
              change={(channels) => onChange({ channels })}
              onLogin={onLogin}
            />
            {(["order", "privacy"] as const).map((name) => {
              const label = name === "order" ? "显示顺序" : "浏览权限";
              const options = choices(session.form, name);
              return (
                <div class="atv-album-row" key={name}>
                  {label}
                  <DrawerSelect
                    label={label}
                    active={false}
                    disabled={disabled || !options.length}
                    value={value[name]}
                    onChange={(next) => onChange({ [name]: next })}
                  >
                    {options.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.name}
                      </option>
                    ))}
                  </DrawerSelect>
                </div>
              );
            })}
            <Switch
              label="仅关注人可回应"
              checked={!!value.replyLimit}
              onToggle={(input) =>
                onChange({
                  replyLimit: input.checked
                    ? session.form.querySelector<HTMLInputElement>(
                        'input[name="reply_limit"]'
                      )?.value || "on"
                    : "",
                })
              }
            />
          </>
        )}
        {(!value.albumId ||
          !session.form.querySelector(
            '#new_album [name="need_watermark"]'
          )) && (
          <Switch
            label="照片水印"
            checked={value.watermark}
            onToggle={(input) => onChange({ watermark: input.checked })}
          />
        )}
        {!value.albumId && (
          <>
            <Switch
              label="原创内容"
              checked={value.original}
              disabled={!declaration && !value.original}
              onToggle={(input) => onChange({ original: input.checked })}
            />
            {declaration ? (
              <>
                <div class="atv-album-consent">
                  开启即表示已阅读并同意
                  <button
                    type="button"
                    class="atv-album-statement"
                    aria-expanded={statement}
                    onClick={(event) => {
                      setStatement(!statement);
                      if (!statement) {
                        const trigger = event.currentTarget;
                        requestAnimationFrame(() =>
                          trigger.scrollIntoView({ block: "start" })
                        );
                      }
                    }}
                  >
                    《豆瓣原创相册声明》
                  </button>
                </div>
                {statement && (
                  <p class="atv-album-declaration">{declaration}</p>
                )}
              </>
            ) : (
              <p class="atv-album-hint">
                未能获取豆瓣原创相册声明，暂时无法标记原创。
              </p>
            )}
          </>
        )}
      </fieldset>
    </aside>
  );
};

export { AlbumSettings };
