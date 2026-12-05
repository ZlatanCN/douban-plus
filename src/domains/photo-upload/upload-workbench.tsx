import type { RefObject } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

import {
  IconCheck,
  IconChevron,
  IconClose,
  IconFilmPlaceholder,
} from "@/shared/components/common/icons";
import {
  BusyButtonContent,
  LoadingSpinner,
} from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalCloseButton } from "@/shared/components/modal/modal-close-button";

import { uploadImageAccept } from "./use-photo-upload";
import type { PhotoUploadModel } from "./use-photo-upload";

const FILE_LIMIT = 10;
const DESCRIPTION_LIMIT = 140;
const MIN_SHORT_EDGE = 400;

const phaseHeadings = {
  annotate: ["填写图片信息", "选择分类与国家/地区，便于豆瓣相册归档检索"],
  complete: ["上传完成", "图片已提交至豆瓣审核队列"],
  error: ["上传图片", "电影相册"],
  loading: ["上传图片", "海报 / 剧照 / 壁纸"],
  select: ["选择要上传的图片", "支持拖拽或本地选取，单次最多上传 10 张"],
  unauthenticated: ["上传图片", "需要豆瓣账号权限"],
};

const guide = [
  ["海报", "官方宣传海报、蓝光/流媒体封面或高质量衍生海报。"],
  ["官方剧照", "拍摄期间公开的官方剧照、人物造型与场景图。"],
  ["截图", "正片或官方预告片清晰无水印画面。"],
  ["幕后图片", "工作照、拍摄现场照与概念稿。"],
  ["宣传/活动照", "发布会、首映礼与路演现场。"],
  ["二次创作", "以影片或角色为主题的原创绘画与合成作品。"],
  ["壁纸", "适配桌面或移动屏幕的高分辨率剧照/海报。"],
];

const glyphs = {
  alert: "M12 8v5m0 3.5h.01 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  lock: "M6 11h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Zm2 0V7a4 4 0 0 1 8 0v4",
  plus: "M12 5v14M5 12h14",
  retry: "M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6",
  trash: "M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6",
  upload:
    "M12 16V5m-4.5 4.5L12 5l4.5 4.5M4 17v1.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V17",
};

const UploadIcon = ({
  name,
  size,
}: {
  name: keyof typeof glyphs;
  size: number;
}) => (
  <svg
    aria-hidden="true"
    fill="none"
    height={size}
    stroke="currentColor"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-width="1.75"
    viewBox="0 0 24 24"
    width={size}
  >
    <path d={glyphs[name]} />
  </svg>
);

type UploadWorkbenchProps = {
  model: PhotoUploadModel;
  title: string;
  titleId: string;
  poster?: string;
  year?: string;
  fallbackHref: string;
  onClose: () => void;
  onPreview: (src: string, label: string, origin: HTMLElement) => void;
};

type UploadFile = PhotoUploadModel["files"][number];
type Entry = PhotoUploadModel["entries"][number];
type Preview = UploadWorkbenchProps["onPreview"];

const isPending = ({ status }: UploadFile) =>
  status === "checking" || status === "uploading" || status === "removing";

const isLowResolution = ({ width, height }: UploadFile) =>
  width > 0 && height > 0 && Math.min(width, height) < MIN_SHORT_EDGE;

const formatSize = (bytes: number) => {
  const megabyte = 1024 * 1024;
  return bytes >= megabyte
    ? `${(bytes / megabyte).toFixed(1)} MB`
    : `${Math.ceil(bytes / 1024)} KB`;
};

const getEntryErrors = (entry: Entry) => ({
  country: entry.country === "add" && !entry.customCountry.trim(),
  description: entry.description.length > DESCRIPTION_LIMIT,
  type:
    !entry.type ||
    !entry.typeGroups.some(({ options }) =>
      options.some(({ value }) => value === entry.type)
    ),
});

const isEntryComplete = (entry: Entry) =>
  !Object.values(getEntryErrors(entry)).some(Boolean);

const UploadRail = ({
  model,
  title,
  poster,
  year,
  ready,
  canAdvance,
  filled,
}: Pick<UploadWorkbenchProps, "model" | "title" | "poster" | "year"> & {
  ready: number;
  canAdvance: boolean;
  filled: number;
}) => {
  const { phase, busy, entries, files } = model;
  const currentPhaseStep = {
    annotate: 2,
    complete: 3,
    error: 1,
    loading: 1,
    select: 1,
    unauthenticated: 1,
  };
  const step = currentPhaseStep[phase];
  const steps = [
    {
      count: files.length ? `${ready}/${FILE_LIMIT}` : "",
      label: "选择图片",
      onClick: !busy && phase === "annotate" ? model.back : undefined,
    },
    {
      count: step === 2 ? `${filled}/${entries.length}` : "",
      label: "标注信息",
      onClick: canAdvance ? model.next : undefined,
    },
  ];

  return (
    <aside class="atv-upload-rail">
      <div class="atv-upload-subject">
        <div class="atv-upload-subject-poster">
          <SafeImage
            alt=""
            fallback={<IconFilmPlaceholder />}
            loading="eager"
            src={poster}
          />
        </div>
        <div class="atv-upload-subject-meta">
          <div class="atv-upload-subject-title" title={title}>
            {title}
          </div>
          <div class="atv-upload-subject-sub">
            {year ? `${year} · ` : ""}作品相册
          </div>
        </div>
      </div>
      <div class="atv-upload-rail-body">
        <div class="atv-upload-rail-label">上传流程</div>
        <nav aria-label="上传步骤" class="atv-upload-steps">
          {steps.map(({ count, label, onClick }, index) => (
            <button
              aria-current={step === index + 1 ? "step" : undefined}
              class={`atv-upload-step${step > index + 1 ? " is-done" : ""}`}
              disabled={!onClick}
              key={label}
              onClick={onClick}
              type="button"
            >
              <span aria-hidden="true" class="atv-upload-step-num">
                {step > index + 1 ? (
                  <IconCheck height={12} width={12} />
                ) : (
                  index + 1
                )}
              </span>
              <span class="atv-upload-step-label">{label}</span>
              {count ? (
                <span class="atv-upload-step-count">{count}</span>
              ) : null}
            </button>
          ))}
        </nav>
        <div class="atv-upload-rail-foot">
          <ul aria-label="图片规格要求" class="atv-upload-spec-list">
            <li class="atv-upload-spec-item">
              <span>支持格式</span>
              <strong>JPG/PNG/WebP/GIF/BMP</strong>
            </li>
            <li class="atv-upload-spec-item">
              <span>单张上限</span>
              <strong>≤ 15 MB</strong>
            </li>
            <li class="atv-upload-spec-item">
              <span>建议分辨率</span>
              <strong>短边 ≥ 400 px</strong>
            </li>
          </ul>
          <details class="atv-upload-guide-details">
            <summary>
              收录规范 <IconChevron />
            </summary>
            <div class="atv-upload-guide-body">
              {guide.map(([label, description]) => (
                <p class="atv-upload-guide-row" key={label}>
                  <b>{label}：</b>
                  {description}
                </p>
              ))}
            </div>
          </details>
        </div>
      </div>
    </aside>
  );
};

const Dropzone = ({
  count,
  disabled,
  addFiles,
}: {
  count: number;
  disabled: boolean;
  addFiles: PhotoUploadModel["addFiles"];
}) => {
  const input = useRef<HTMLInputElement>(null);
  const [dragDepth, setDragDepth] = useState(0);
  const dragging = dragDepth > 0;

  return (
    <>
      <input
        accept={uploadImageAccept}
        disabled={disabled}
        hidden
        multiple
        onChange={(event) => {
          const picker = event.currentTarget;
          addFiles([...(picker.files ?? [])]);
          picker.value = "";
        }}
        ref={input}
        type="file"
      />
      <button
        class={`atv-upload-dropzone${count ? " is-compact" : ""}${dragging && !disabled ? " is-dragover" : ""}`}
        disabled={disabled}
        onClick={() => input.current?.click()}
        onDragEnter={(event) => {
          if (event.dataTransfer?.types.includes("Files")) {
            event.preventDefault();
            setDragDepth((depth) => depth + 1);
          }
        }}
        onDragLeave={() => {
          setDragDepth((depth) => Math.max(0, depth - 1));
        }}
        onDragOver={(event) => {
          if (event.dataTransfer?.types.includes("Files")) {
            event.preventDefault();
            event.dataTransfer.dropEffect = disabled ? "none" : "copy";
          }
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragDepth(0);
          if (!disabled) {
            addFiles([...(event.dataTransfer?.files ?? [])]);
          }
        }}
        type="button"
      >
        {count ? (
          <>
            <span class="atv-upload-dropzone-compact-lead">
              <span class="atv-upload-dropzone-compact-icon">
                <UploadIcon name="plus" size={16} />
              </span>
              <span class="atv-upload-dropzone-compact-copy">
                <strong>
                  {count >= FILE_LIMIT ? "已达图片上限" : "继续添加图片"}
                </strong>
                <span>
                  {count >= FILE_LIMIT
                    ? "移除图片后可继续添加"
                    : "拖拽至此处或点击选取本地文件"}
                </span>
              </span>
            </span>
            <span class="atv-upload-dropzone-slots">
              {count} / {FILE_LIMIT}
            </span>
          </>
        ) : (
          <>
            <span
              aria-hidden="true"
              class="atv-upload-vf-corner atv-upload-vf-tl"
            />
            <span
              aria-hidden="true"
              class="atv-upload-vf-corner atv-upload-vf-tr"
            />
            <span
              aria-hidden="true"
              class="atv-upload-vf-corner atv-upload-vf-bl"
            />
            <span
              aria-hidden="true"
              class="atv-upload-vf-corner atv-upload-vf-br"
            />
            <span class="atv-upload-dropzone-inner">
              <span class="atv-upload-dropzone-icon">
                <UploadIcon name="upload" size={20} />
              </span>
              <span class="atv-upload-dropzone-heading">
                {dragging ? (
                  "松开以添加到待上传列表"
                ) : (
                  <>
                    拖入海报、剧照或壁纸，或 <em>浏览本地文件</em>
                  </>
                )}
              </span>
              <span class="atv-upload-dropzone-hint">
                支持同时拖入多张图片，也可直接粘贴剪贴板图片
              </span>
            </span>
          </>
        )}
      </button>
    </>
  );
};

const ProgressBar = ({
  value,
  dock = false,
}: {
  value: number;
  dock?: boolean;
}) => (
  <progress
    aria-label={dock ? "总上传进度" : "上传进度"}
    class={dock ? "atv-upload-dock-bar" : "atv-upload-progress-track"}
    max={100}
    value={value}
  />
);

const PreviewThumb = ({
  src,
  label,
  onPreview,
  className,
}: {
  src: string;
  label: string;
  onPreview: Preview;
  className: string;
}) => (
  <button
    aria-label={`预览 ${label}`}
    class={className}
    disabled={!src}
    onClick={(event) => onPreview(src, label, event.currentTarget)}
    type="button"
  >
    <SafeImage alt="" src={src} />
  </button>
);

const ContactTile = ({
  file,
  model,
  onPreview,
}: {
  file: UploadFile;
  model: PhotoUploadModel;
  onPreview: Preview;
}) => {
  const { status, width, height, name, src, key, size, error } = file;
  const failed = status === "failed";
  const pending = isPending(file);
  const lowResolution = !pending && !failed && isLowResolution(file);
  const progress = Math.round(file.progress);
  const pendingLabels = {
    checking: "正在检查图片",
    failed: "",
    ready: "",
    removing: "正在移除图片",
    uploading: "正在上传图片",
  };
  const badge = lowResolution ? "短边 < 400px" : `${width}×${height}`;
  let cardState = "";
  let badgeTone = lowResolution ? " is-warn" : "";
  if (pending) {
    cardState = " is-uploading";
  } else if (failed) {
    cardState = " is-error";
    badgeTone = " is-err";
  } else if (lowResolution) {
    cardState = " is-warning";
  }

  return (
    <article class={`atv-upload-sheet-card${cardState}`}>
      <div class="atv-upload-sheet-media">
        <PreviewThumb
          className="atv-upload-sheet-preview"
          label={name}
          onPreview={onPreview}
          src={src}
        />
        {pending ? (
          <div class="atv-upload-sheet-progress">
            <LoadingSpinner size="inline" />
            {status === "uploading" ? <ProgressBar value={progress} /> : null}
            {status === "uploading" ? (
              <span aria-hidden="true" class="atv-upload-sheet-pct">
                {progress}%
              </span>
            ) : null}
            <span class="atv-sr-only">{pendingLabels[status]}</span>
          </div>
        ) : (
          <span class={`atv-upload-sheet-badge${badgeTone}`}>
            {failed ? "上传失败" : badge}
          </span>
        )}
        <div class="atv-upload-sheet-actions">
          {failed ? (
            <button
              aria-label={`重试上传 ${name}`}
              class="atv-upload-tile-icon-btn"
              disabled={model.busy}
              onClick={() => model.retryFile(key)}
              title="重试"
              type="button"
            >
              <UploadIcon name="retry" size={13} />
            </button>
          ) : null}
          <button
            aria-label={`移除 ${name}`}
            class="atv-upload-tile-icon-btn"
            disabled={model.busy || status === "removing"}
            onClick={() => model.remove(key)}
            title="移除"
            type="button"
          >
            <IconClose size={16} />
          </button>
        </div>
      </div>
      <div
        class={`atv-upload-sheet-foot${failed ? " atv-upload-sheet-error-row" : ""}`}
      >
        <span class="atv-upload-sheet-name" title={error || name}>
          {error || (failed ? "上传失败" : name)}
        </span>
        <span class="atv-upload-sheet-size">{formatSize(size)}</span>
      </div>
    </article>
  );
};

const ErrorBanner = ({ children }: { children: string }) => (
  <div class="atv-upload-error-banner" role="alert">
    <UploadIcon name="alert" size={20} />
    <span>{children}</span>
  </div>
);

const Selection = ({
  model,
  onPreview,
}: {
  model: PhotoUploadModel;
  onPreview: Preview;
}) => (
  <div class="atv-upload-step-view">
    {model.error ? <ErrorBanner>{model.error}</ErrorBanner> : null}
    <Dropzone
      addFiles={model.addFiles}
      count={model.files.length}
      disabled={model.busy || model.files.length >= FILE_LIMIT}
    />
    {model.files.length ? (
      <div class="atv-upload-contact-sheet">
        {model.files.map((file) => (
          <ContactTile
            file={file}
            key={file.key}
            model={model}
            onPreview={onPreview}
          />
        ))}
      </div>
    ) : null}
  </div>
);

const EntryCountrySelect = ({
  entry,
  model,
}: {
  entry: Entry;
  model: PhotoUploadModel;
}) => {
  const { id, country, countries } = entry;
  const { busy, updateEntry } = model;
  if (!countries.length) {
    return null;
  }
  return (
    <label class="atv-upload-field">
      <span class="atv-upload-field-label">国家 / 地区</span>
      <select
        class="atv-upload-select"
        disabled={busy}
        onChange={(event) =>
          updateEntry(id, { country: event.currentTarget.value })
        }
        value={country}
      >
        {countries.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
};

const fieldErrorId = (invalid: boolean, field: string, id: string) =>
  invalid ? `atv-upload-${field}-error-${id}` : undefined;

const EntryFields = ({
  entry,
  model,
  index,
  onPreview,
  file,
}: {
  entry: Entry;
  model: PhotoUploadModel;
  index: number;
  onPreview: Preview;
  file: UploadFile | undefined;
}) => {
  const { busy, entries, updateEntry, validation } = model;
  const { id, type, country, customCountry, description } = entry;
  const errors = getEntryErrors(entry);
  const invalidType = validation && errors.type;
  const invalidCountry = validation && errors.country;
  const invalidDescription = validation && errors.description;
  const hasError = [invalidType, invalidCountry, invalidDescription].some(
    Boolean
  );
  const label = entry.name || `第 ${index + 1} 张图片`;
  const wide = file && file.width >= file.height;

  return (
    <article
      aria-label={label}
      class={`atv-upload-meta-card${hasError ? " has-error" : ""}`}
    >
      <PreviewThumb
        className={`atv-upload-meta-thumb${wide ? " is-wide" : ""}`}
        label={label}
        onPreview={onPreview}
        src={file?.src || entry.src}
      />
      <div class="atv-upload-meta-fields">
        <div class="atv-upload-meta-card-head">
          <span class="atv-upload-meta-index">
            图片 {index + 1} / {entries.length}
          </span>
          {file ? (
            <span class="atv-upload-meta-dims">
              {file.width} × {file.height} · {formatSize(file.size)}
            </span>
          ) : null}
        </div>
        <div class="atv-upload-meta-select-row">
          <label class="atv-upload-field">
            <span class="atv-upload-field-label">图片类型</span>
            <select
              aria-describedby={fieldErrorId(invalidType, "type", id)}
              aria-invalid={invalidType || undefined}
              aria-required="true"
              class="atv-upload-select"
              disabled={busy}
              onChange={(event) =>
                updateEntry(id, { type: event.currentTarget.value })
              }
              value={type}
            >
              {entry.typeGroups.some(({ options }) =>
                options.some(({ value }) => value === "")
              ) ? null : (
                <option value="">请选择类型</option>
              )}
              {entry.typeGroups.map((group) =>
                group.label ? (
                  <optgroup key={group.label} label={group.label}>
                    {group.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </optgroup>
                ) : (
                  group.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))
                )
              )}
            </select>
            {invalidType ? (
              <span
                class="atv-upload-inline-error"
                id={`atv-upload-type-error-${id}`}
              >
                请选择这张图片的分类
              </span>
            ) : null}
          </label>
          <EntryCountrySelect entry={entry} model={model} />
        </div>
        {country === "add" ? (
          <label class="atv-upload-field">
            <span class="atv-upload-field-label">添加国家 / 地区</span>
            <input
              aria-describedby={fieldErrorId(invalidCountry, "country", id)}
              aria-invalid={invalidCountry || undefined}
              aria-required="true"
              class="atv-upload-text-input"
              disabled={busy}
              onInput={(event) =>
                updateEntry(id, { customCountry: event.currentTarget.value })
              }
              type="text"
              value={customCountry}
            />
            {invalidCountry ? (
              <span
                class="atv-upload-inline-error"
                id={`atv-upload-country-error-${id}`}
              >
                请输入国家或地区
              </span>
            ) : null}
          </label>
        ) : null}
        <label class="atv-upload-field">
          <span class="atv-upload-field-label">
            <span>图片说明（选填）</span>
            <span class="atv-upload-field-count">
              {description.length} / {DESCRIPTION_LIMIT}
            </span>
          </span>
          <textarea
            aria-describedby={fieldErrorId(
              invalidDescription,
              "description",
              id
            )}
            aria-invalid={invalidDescription || undefined}
            class="atv-upload-textarea"
            disabled={busy}
            onInput={(event) =>
              updateEntry(id, { description: event.currentTarget.value })
            }
            maxLength={DESCRIPTION_LIMIT}
            placeholder="补充版本、出处或场景说明…"
            value={description}
          />
          {invalidDescription ? (
            <span
              class="atv-upload-inline-error"
              id={`atv-upload-description-error-${id}`}
            >
              图片说明不得超过 {DESCRIPTION_LIMIT} 字
            </span>
          ) : null}
        </label>
      </div>
    </article>
  );
};

const Annotation = ({
  model,
  filled,
  onPreview,
  galleryHref,
}: {
  model: PhotoUploadModel;
  galleryHref: string;
  filled: number;
  onPreview: Preview;
}) => {
  const { entries, files, busy, validation } = model;
  const groups = (entries[0]?.typeGroups ?? [])
    .map(({ label, options }) => ({
      label,
      options: options.filter(
        ({ value }) =>
          value &&
          entries.every((entry) =>
            entry.typeGroups.some((group) =>
              group.options.some((option) => option.value === value)
            )
          )
      ),
    }))
    .filter(({ options }) => options.length);
  const readyFiles = files.filter(({ status }) => status === "ready");
  const error =
    model.error ||
    (validation && filled < entries.length
      ? "请补全或修正标记的图片信息后提交。"
      : "");

  return (
    <div class="atv-upload-step-view">
      {error ? <ErrorBanner>{error}</ErrorBanner> : null}
      {model.error && galleryHref ? (
        <a
          class="atv-upload-native-link"
          href={galleryHref}
          target="_blank"
          rel="noreferrer"
        >
          核对豆瓣图集
        </a>
      ) : null}
      {groups.length ? (
        <fieldset aria-label="批量设置图片类型" class="atv-upload-batch-bar">
          <div class="atv-upload-batch-head">
            <span class="atv-upload-batch-title">批量设为类型</span>
            <span class="atv-upload-batch-hint">
              一键同步至全部 {entries.length} 张图片
            </span>
          </div>
          {groups.map(({ label, options }) => (
            <div class="atv-upload-batch-group" key={label}>
              {label ? (
                <span class="atv-upload-batch-hint">{label}</span>
              ) : null}
              <div class="atv-upload-pill-group">
                {options.map(({ value, label: optionLabel }) => (
                  <button
                    aria-pressed={entries.every(
                      (entry) => entry.type === value
                    )}
                    class="atv-upload-type-pill"
                    disabled={busy}
                    key={value}
                    onClick={() => model.setBatchType(value)}
                    type="button"
                  >
                    {optionLabel}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </fieldset>
      ) : null}
      <div class="atv-upload-meta-list">
        {entries.map((entry, index) => (
          <EntryFields
            entry={entry}
            file={readyFiles[index]}
            index={index}
            key={entry.id}
            model={model}
            onPreview={onPreview}
          />
        ))}
      </div>
    </div>
  );
};

const UploadDock = ({
  model,
  ready,
  filled,
  pending,
  canAdvance,
}: {
  model: PhotoUploadModel;
  ready: number;
  filled: number;
  pending: boolean;
  canAdvance: boolean;
}) => {
  const { busy, files, phase, entries, validation } = model;
  if (phase === "annotate") {
    const missing = entries.length - filled;
    let summary = `${entries.length} 张信息完整，可提交`;
    if (busy) {
      summary = `共 ${entries.length} 张图片`;
    } else if (missing) {
      summary = `还有 ${missing} 张信息待完善`;
    }
    const status = missing ? "" : " is-ready";
    const hasError = validation && missing > 0;
    return (
      <footer class="atv-upload-dock">
        <div aria-live="polite" class="atv-upload-dock-status">
          <span
            aria-hidden="true"
            class={`atv-upload-dock-dot${hasError ? " is-error" : status}`}
          />
          <span>{summary}</span>
        </div>
        <div class="atv-upload-dock-actions">
          <button
            class="atv-upload-pill-btn"
            disabled={busy}
            onClick={() => model.back()}
            type="button"
          >
            上一步
          </button>
          <button
            aria-busy={busy}
            class="atv-upload-pill-btn is-primary atv-busy-btn"
            disabled={busy}
            type="submit"
          >
            <BusyButtonContent busy={busy} busyLabel="正在提交图片信息">
              提交图片
            </BusyButtonContent>
          </button>
        </div>
      </footer>
    );
  }

  if (phase !== "select") {
    return null;
  }

  const failed = files.filter(({ status }) => status === "failed").length;
  const lowResolution = files.filter(
    (file) => file.status === "ready" && isLowResolution(file)
  ).length;
  let summary = ready ? `已就绪 ${ready} / ${FILE_LIMIT} 张` : "等待选择图片";
  if (pending || failed) {
    summary = `${ready} / ${files.length}${failed ? ` · ${failed} 张失败` : ""}`;
  } else if (lowResolution) {
    summary = `已就绪 ${ready} 张 · ${lowResolution} 张分辨率偏低`;
  }
  let status = ready ? " is-ready" : "";
  if (failed) {
    status = " is-error";
  } else if (lowResolution) {
    status = " is-warn";
  }
  const progress = pending
    ? Math.round(
        files.reduce((sum, file) => sum + file.progress, 0) / files.length
      )
    : 0;

  return (
    <footer class="atv-upload-dock">
      <div class="atv-upload-dock-status">
        {pending ? (
          <>
            <LoadingSpinner size="inline" />
            <ProgressBar dock value={progress} />
            <span class="atv-sr-only">正在处理图片</span>
          </>
        ) : (
          <span aria-hidden="true" class={`atv-upload-dock-dot${status}`} />
        )}
        <span>{summary}</span>
      </div>
      <div class="atv-upload-dock-actions">
        {files.length && !pending ? (
          <button
            aria-label="清空全部已选图片"
            class="atv-upload-pill-btn is-icon-only"
            disabled={busy}
            onClick={() => model.clear()}
            title="清空列表"
            type="button"
          >
            <UploadIcon name="trash" size={14} />
          </button>
        ) : null}
        <button
          aria-busy={busy}
          class="atv-upload-pill-btn is-primary atv-busy-btn"
          disabled={!canAdvance}
          onClick={() => model.next()}
          type="button"
        >
          <BusyButtonContent busy={busy} busyLabel="正在载入图片信息">
            下一步
          </BusyButtonContent>
        </button>
      </div>
    </footer>
  );
};

const BoundaryState = ({
  model,
  title,
  fallbackHref,
  onClose,
}: Pick<
  UploadWorkbenchProps,
  "model" | "title" | "fallbackHref" | "onClose"
>) => {
  const { phase } = model;
  if (phase === "loading") {
    return (
      <div class="atv-upload-skeleton">
        <output class="atv-sr-only">正在载入上传表单</output>
        <div
          aria-hidden="true"
          class="atv-skeleton-block atv-upload-skeleton-block"
        />
        <div aria-hidden="true" class="atv-upload-skeleton-sheet">
          <div class="atv-skeleton-block atv-upload-skeleton-block" />
          <div class="atv-skeleton-block atv-upload-skeleton-block" />
          <div class="atv-skeleton-block atv-upload-skeleton-block" />
        </div>
      </div>
    );
  }

  if (phase === "complete") {
    return (
      <div class="atv-upload-center-state">
        <div class="atv-upload-state-badge-icon is-success">
          <IconCheck height={22} width={22} />
        </div>
        <h3>
          {model.entries.length
            ? `已提交 ${model.entries.length} 张图片`
            : "图片已提交"}
        </h3>
        <p>
          豆瓣审核通过后将展示在《{title}
          》全部图片相册中，你可以继续补充更多剧照。
        </p>
        <div class="atv-upload-center-actions">
          <button
            class="atv-upload-pill-btn"
            onClick={() => model.reset()}
            type="button"
          >
            继续上传
          </button>
          <button
            class="atv-upload-pill-btn is-primary"
            onClick={onClose}
            type="button"
          >
            完成
          </button>
        </div>
      </div>
    );
  }

  const unauthenticated = phase === "unauthenticated";
  return (
    <div class="atv-upload-center-state">
      <div
        class={`atv-upload-state-badge-icon${unauthenticated ? "" : " is-error"}`}
      >
        <UploadIcon name={unauthenticated ? "lock" : "alert"} size={22} />
      </div>
      <h3>
        {unauthenticated ? "登录后即可上传电影图片" : "上传通道暂时无法连接"}
      </h3>
      <p role={unauthenticated ? undefined : "alert"}>
        {unauthenticated
          ? `上传的海报、剧照与壁纸将归属到你的豆瓣账号，并展示在《${title}》相册中。`
          : model.error || "未能读取豆瓣相册上传凭证，请检查网络后重试。"}
      </p>
      <div class="atv-upload-center-actions">
        {fallbackHref ? (
          <a
            class={`atv-upload-pill-btn${unauthenticated ? " is-primary" : ""}`}
            href={fallbackHref}
            rel="noopener noreferrer"
            target="_blank"
          >
            {unauthenticated ? "登录豆瓣" : "前往豆瓣原页"}
          </a>
        ) : null}
        <button
          class={`atv-upload-pill-btn${unauthenticated && fallbackHref ? "" : " is-primary"}`}
          onClick={() => model.retry()}
          type="button"
        >
          {unauthenticated ? "重新检查登录" : "重新加载"}
        </button>
      </div>
    </div>
  );
};

const useUploadWorkbenchFocus = (
  layout: RefObject<HTMLElement | null>,
  heading: RefObject<HTMLHeadingElement | null>,
  { phase, busy, addFiles, focusInvalid }: PhotoUploadModel
) => {
  useEffect(() => {
    if (phase !== "loading") {
      heading.current?.focus({ preventScroll: true });
    }
  }, [heading, phase]);

  useEffect(() => {
    if (focusInvalid) {
      layout.current
        ?.querySelector<HTMLElement>('[aria-invalid="true"]')
        ?.focus();
    }
  }, [focusInvalid, layout]);

  useEffect(() => {
    const dialog = layout.current?.closest("dialog");
    if (!dialog || phase !== "select" || busy) {
      return;
    }
    const paste = (event: ClipboardEvent) => {
      if (
        !(event.target instanceof Element) ||
        event.target.closest("dialog") !== dialog
      ) {
        return;
      }
      const images = [...(event.clipboardData?.files ?? [])].filter((file) =>
        file.type.startsWith("image/")
      );
      if (images.length) {
        event.preventDefault();
        addFiles(images);
      }
    };
    dialog.addEventListener("paste", paste);
    return () => dialog.removeEventListener("paste", paste);
  }, [addFiles, busy, layout, phase]);
};

const UploadWorkbench = ({
  model,
  title,
  titleId,
  poster,
  year,
  fallbackHref,
  onClose,
  onPreview,
}: UploadWorkbenchProps) => {
  const { files, phase, busy, entries } = model;
  const ready = files.filter(({ status }) => status === "ready").length;
  const filled = entries.filter(isEntryComplete).length;
  const pending = files.some(isPending);
  const canAdvance =
    phase === "select" && !busy && ready > 0 && ready === files.length;
  const [heading, subtitle] = phaseHeadings[phase];
  const layout = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  useUploadWorkbenchFocus(layout, headingRef, model);
  let content = (
    <BoundaryState
      fallbackHref={fallbackHref}
      model={model}
      onClose={onClose}
      title={title}
    />
  );
  if (phase === "select") {
    content = <Selection model={model} onPreview={onPreview} />;
  } else if (phase === "annotate") {
    content = (
      <Annotation
        filled={filled}
        galleryHref={fallbackHref.replace(/mupload$/u, "all_photos")}
        model={model}
        onPreview={onPreview}
      />
    );
  }

  return (
    <section class="atv-photo-upload-layout" ref={layout}>
      <span aria-hidden="true" class="atv-upload-top-accent" />
      <UploadRail
        canAdvance={canAdvance}
        filled={filled}
        model={model}
        {...(poster ? { poster } : {})}
        ready={ready}
        title={title}
        {...(year ? { year } : {})}
      />
      <form
        class="atv-upload-main"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (phase === "annotate" && !busy) {
            model.submit();
          }
        }}
      >
        <header class="atv-upload-header">
          <div>
            <h2
              class="atv-upload-title"
              id={titleId}
              ref={headingRef}
              tabIndex={-1}
            >
              {heading}
            </h2>
            <p class="atv-upload-subtitle">{subtitle}</p>
          </div>
          <ModalCloseButton
            ariaLabel="关闭图片上传"
            className="atv-photo-upload-close"
            disabled={phase === "annotate" && busy}
            onClick={onClose}
          />
        </header>
        <div
          aria-busy={phase === "loading" || undefined}
          class="atv-upload-canvas"
          key={phase}
        >
          {content}
        </div>
        <UploadDock
          canAdvance={canAdvance}
          filled={filled}
          model={model}
          pending={pending}
          ready={ready}
        />
      </form>
    </section>
  );
};

export { UploadWorkbench };
