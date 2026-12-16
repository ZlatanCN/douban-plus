import type { ComponentChildren } from "preact";
import { useId, useLayoutEffect, useRef, useState } from "preact/hooks";

import { IconClose } from "@/shared/components/common/icons";

import "./photos.css";
import { SafeImage } from "@/shared/components/common/safe-image";

import type { AlbumPhoto } from "./types";

type AlbumPhotosProps = {
  children?: ComponentChildren;
  photos: AlbumPhoto[];
  active: string;
  disabled: boolean;
  onReorder: (photos: AlbumPhoto[]) => void;
  onSelect: (key: string) => void;
  onAdd: (files: File[]) => void;
  onRemove: (key: string) => void;
  onRetry: (key: string) => void;
  onPreview: (key: string) => void;
};

const PhotoStage = ({
  photo,
  disabled,
  onRemove,
  onPreview,
  onRetry,
}: Pick<AlbumPhotosProps, "disabled" | "onRemove" | "onPreview" | "onRetry"> & {
  photo: AlbumPhoto;
}) => {
  const [ready, setReady] = useState(false);
  const { key, file, status, error } = photo;
  return (
    <div class="atv-album-stage">
      <SafeImage
        alt=""
        src={photo.url}
        loading="eager"
        fallback={<span>无法预览 · {file.name}</span>}
        onLoad={() => setReady(true)}
      />
      {ready && (
        <button
          type="button"
          class="atv-album-preview"
          aria-label="查看完整照片"
          disabled={disabled}
          onClick={() => onPreview(key)}
        >
          <span class="atv-album-zoom" aria-hidden="true">
            <svg
              fill="none"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="1.65"
              viewBox="0 0 24 24"
              width="15"
              height="15"
            >
              <path d="M8 4H4v4m12-4h4v4m0 8v4h-4M4 16v4h4" />
            </svg>
          </span>
        </button>
      )}
      {status === "failed" && (
        <span class="atv-album-photo-error" role="alert">
          {error || "上传失败"}
        </span>
      )}
      <div class="atv-album-photo-actions">
        {status === "failed" && (
          <button
            type="button"
            disabled={disabled}
            title="重试"
            aria-label={`重试上传 ${file.name}`}
            onClick={() => onRetry(key)}
          >
            <svg
              aria-hidden="true"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" />
            </svg>
          </button>
        )}
        <button
          type="button"
          disabled={disabled}
          title="移除"
          aria-label={`移除 ${file.name}`}
          onClick={() => onRemove(key)}
        >
          <IconClose size={16} />
        </button>
      </div>
    </div>
  );
};

const describePhoto = (photo: AlbumPhoto) => {
  switch (photo.status) {
    case "queued": {
      return "等待上传";
    }
    case "uploading": {
      return `已上传 ${Math.round(photo.progress)}%`;
    }
    case "failed": {
      return photo.error || "上传失败";
    }
    default: {
      return "上传完成";
    }
  }
};

const badge = (photo: AlbumPhoto) => {
  if (photo.status === "failed") {
    return "失败";
  }
  if (photo.status === "queued") {
    return "0%";
  }
  if (photo.status === "uploading") {
    return `${Math.round(photo.progress)}%`;
  }
  return null;
};

const move = (photos: AlbumPhoto[], from: number, to: number) => {
  const next = [...photos];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

const insertionIndex = (strip: HTMLElement, x: number) => {
  for (const [index, thumb] of [...strip.children].entries()) {
    const rect = thumb.getBoundingClientRect();
    if (x < rect.left + rect.width / 2) {
      return index;
    }
  }
  return strip.children.length;
};

const AlbumPhotos = (props: AlbumPhotosProps) => {
  const { photos, disabled, onAdd, active, onSelect } = props;
  const current = photos.find((p) => p.key === active) ?? photos[0];
  const descriptionId = useId();
  const picker = useRef<HTMLInputElement>(null);
  const canAdd = !disabled && photos.length < 30;
  const add = (files: FileList | null) => {
    if (canAdd && files?.length) {
      onAdd([...files]);
    }
  };
  const [dragging, setDragging] = useState<string | null>(null);
  const [slot, setSlot] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const endDrag = () => {
    setDragging(null);
    setSlot(null);
    setOver(false);
  };
  const selected = useRef<HTMLButtonElement>(null);
  const position = current ? photos.indexOf(current) : -1;
  useLayoutEffect(() => {
    selected.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [current?.key, position]);
  const thumbs = (
    <div
      class="atv-album-strip"
      onDragOver={(event) => {
        if (!dragging || disabled) {
          return;
        }
        event.preventDefault();
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = "move";
        }
        const next = insertionIndex(event.currentTarget, event.clientX);
        const from = photos.findIndex((photo) => photo.key === dragging);
        setSlot(next === from || next === from + 1 ? null : next);
      }}
      onDragLeave={(event) => {
        if (
          !(
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          )
        ) {
          setSlot(null);
        }
      }}
      onDrop={(event) => {
        if (!dragging || disabled) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const from = photos.findIndex((photo) => photo.key === dragging);
        const index = insertionIndex(event.currentTarget, event.clientX);
        const to = index > from ? index - 1 : index;
        if (from !== -1 && from !== to) {
          props.onReorder(move(photos, from, to));
          onSelect(dragging);
        }
        endDrag();
      }}
    >
      {photos.map((photo, index) => {
        const label = badge(photo);
        return (
          <button
            key={photo.key}
            ref={photo === current ? selected : null}
            type="button"
            class="atv-album-thumb"
            data-dragging={dragging === photo.key}
            data-drop-before={slot === index}
            data-drop-after={
              slot === photos.length && index === photos.length - 1
            }
            draggable={!disabled && photos.length > 1}
            title={
              photos.length > 1
                ? "拖动排序，或按 Shift + 左右方向键移动"
                : undefined
            }
            onDragStart={(event) => {
              if (disabled || photos.length < 2) {
                event.preventDefault();
                return;
              }
              setDragging(photo.key);
              if (event.dataTransfer) {
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData(
                  "application/x-album-photo",
                  photo.key
                );
              }
            }}
            onDragEnd={endDrag}
            disabled={disabled}
            aria-label={`第 ${index + 1} 张`}
            aria-describedby={`${descriptionId}-${index}`}
            aria-pressed={photo === current}
            onKeyDown={(event) => {
              if (
                disabled ||
                photos.length < 2 ||
                event.altKey ||
                event.ctrlKey ||
                event.metaKey ||
                (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
              ) {
                return;
              }
              event.preventDefault();
              const delta = event.key === "ArrowLeft" ? -1 : 1;
              if (event.shiftKey) {
                const to = index + delta;
                if (to >= 0 && to < photos.length) {
                  props.onReorder(move(photos, index, to));
                  onSelect(photo.key);
                  const thumb = event.currentTarget;
                  queueMicrotask(() => thumb.focus({ preventScroll: true }));
                }
                return;
              }
              const next = (index + delta + photos.length) % photos.length;
              const target =
                event.currentTarget.parentElement?.children.item(next);
              if (target instanceof HTMLButtonElement) {
                target.focus();
                target.click();
              }
            }}
            onClick={() => onSelect(photo.key)}
          >
            <SafeImage
              key={photo.url}
              src={photo.url}
              alt=""
              fallback={<span>无法预览</span>}
            />
            <span hidden id={`${descriptionId}-${index}`}>
              {photo.file.name}，{describePhoto(photo)}
            </span>
            {label !== null && (
              <span class="atv-album-photo-badge">{label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
  return (
    <div
      class="atv-album-photos"
      data-over={over}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(canAdd && Boolean(event.dataTransfer?.types.includes("Files")));
      }}
      onDragLeave={(event) => {
        if (
          !(
            event.relatedTarget instanceof Node &&
            event.currentTarget.contains(event.relatedTarget)
          )
        ) {
          setOver(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        endDrag();
        if (!dragging) {
          add(event.dataTransfer?.files ?? null);
        }
      }}
    >
      <input
        hidden
        type="file"
        multiple
        accept=".jpg,.jpeg,.png,.gif,.bmp,.heic,.heif"
        ref={picker}
        disabled={!canAdd}
        onChange={(event) => {
          add(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      {current && (
        <>
          <PhotoStage
            key={current.url}
            photo={current}
            disabled={disabled}
            onRemove={props.onRemove}
            onPreview={props.onPreview}
            onRetry={props.onRetry}
          />
          <div class="atv-album-photo-row">
            {thumbs}
            {photos.length < 30 && (
              <button
                type="button"
                class="atv-people-icon-btn"
                aria-label="添加照片"
                title="添加照片"
                disabled={!canAdd}
                onClick={() => picker.current?.click()}
              >
                <svg
                  aria-hidden="true"
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                >
                  <path d="M12 5v14M5 12h14" />
                </svg>
              </button>
            )}
          </div>
          {props.children}
        </>
      )}
      {!current && (
        <div class="atv-album-empty-photos">
          <svg
            aria-hidden="true"
            width="36"
            height="36"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linejoin="round"
            stroke-linecap="round"
          >
            <path d="M11 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-8M15 5h6m-3-3v6M3 17l5-5 4 4 3-3 6 6" />
            <circle cx="8" cy="8" r="1.5" />
          </svg>
          <strong>拖放照片到这里</strong>
          <small>
            一次最多 30 张，每张不超过 10 MB
            <br />
            JPG、PNG、GIF、BMP、HEIC、HEIF
          </small>
          <button
            type="button"
            class="atv-people-pill-btn is-ghost"
            disabled={!canAdd}
            onClick={() => picker.current?.click()}
          >
            选择照片
          </button>
        </div>
      )}
    </div>
  );
};

export { AlbumPhotos };
