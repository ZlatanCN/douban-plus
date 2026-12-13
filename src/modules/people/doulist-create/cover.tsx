import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { coverPosition, cropCover } from "@/domains/doulist";
import {
  IconClose,
  IconImage,
  IconUpload,
} from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";

import "./cover.css";

type CoverProps = {
  disabled: boolean;
  onChange: (file: File | null) => void;
  /** Block submission until a usable crop is ready or the selection is removed. */
  onBusy: (busy: boolean) => void;
};

const DoulistCover = ({ disabled, onChange, onBusy }: CoverProps) => {
  const input = useRef<HTMLInputElement>(null);
  const image = useRef<HTMLImageElement>(null);
  const revision = useRef(0);
  const cropTimer = useRef<number | undefined>(undefined);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [position, setPosition] = useState(50);
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null
  );

  useLayoutEffect(
    () => () => {
      revision.current += 1;
      window.clearTimeout(cropTimer.current);
      if (preview) {
        URL.revokeObjectURL(preview);
      }
    },
    [preview]
  );

  const invalidate = () => {
    // oxlint-disable-next-line react/immutability -- Only the latest asynchronous crop may update the preview.
    revision.current += 1;
  };
  const select = (file: File | null) => {
    if (disabled) {
      return;
    }
    invalidate();
    onBusy(Boolean(file));
    onChange(null);
    setPosition(50);
    setSize(null);
    setError("");
    try {
      if (file?.type && !file.type.startsWith("image/")) {
        setError("请选择图片文件");
        setPreview("");
        return;
      }
      setPreview(file ? URL.createObjectURL(file) : "");
    } catch {
      setPreview("");
      setError("无法读取这张图片");
    }
  };

  const crop = async (source: HTMLImageElement, next: number) => {
    invalidate();
    const { current } = revision;
    try {
      const file = await cropCover(source, next, "png");
      if (revision.current !== current) {
        return;
      }
      onChange(file);
      onBusy(false);
    } catch {
      if (revision.current !== current) {
        return;
      }
      onChange(null);
      setPreview("");
      setError("无法生成封面");
    }
  };

  const move = (next: number) => {
    const source = image.current;
    if (!source || disabled) {
      return;
    }
    invalidate();
    onBusy(true);
    setPosition(next);
    window.clearTimeout(cropTimer.current);
    // oxlint-disable-next-line react/immutability -- Cancel pending range updates on replacement or unmount.
    cropTimer.current = window.setTimeout(() => {
      void crop(source, next);
    }, 120);
  };

  const choose = () => input.current?.click();
  const selected = Boolean(preview || error);
  return (
    <section
      class="atv-doulist-cover"
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => {
        event.preventDefault();
        const file = event.dataTransfer?.files[0];
        if (file) {
          select(file);
        }
      }}
    >
      <input
        accept="image/*"
        disabled={disabled}
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) {
            select(file);
          }
        }}
        ref={input}
        type="file"
      />
      <div class="atv-doulist-cover-square">
        <button
          aria-label={selected ? "更换封面" : "上传封面"}
          class="atv-doulist-cover-art"
          disabled={disabled}
          onClick={choose}
          type="button"
        >
          {preview ? (
            <>
              {/* oxlint-disable-next-line douban-plus/prefer-safe-image -- Local object URL is the canvas source. */}
              <img
                alt="豆列封面裁剪预览"
                key={preview}
                onError={(event) => {
                  if (event.currentTarget !== image.current) {
                    return;
                  }
                  invalidate();
                  onBusy(true);
                  onChange(null);
                  setPreview("");
                  setError("无法读取这张图片");
                }}
                onLoad={(event) => {
                  const source = event.currentTarget;
                  if (source !== image.current) {
                    return;
                  }
                  setSize({
                    width: source.naturalWidth,
                    height: source.naturalHeight,
                  });
                  void crop(source, position);
                }}
                ref={image}
                src={preview}
                style={{
                  objectPosition: size
                    ? coverPosition(size.width, size.height, position)
                    : "center",
                }}
              />
            </>
          ) : (
            <>
              <IconImage height={32} width={32} />
              <span>{error ? "更换封面" : "添加封面"}</span>
              <small>{error ? "请更换图片或移除封面" : "可选，支持拖放"}</small>
            </>
          )}
        </button>
        {preview && !size && <LoadingSpinner size="media" />}
        {selected && (
          <div class="atv-doulist-cover-actions">
            <button
              aria-label="更换图片"
              disabled={disabled}
              onClick={choose}
              title="更换封面"
              type="button"
            >
              <IconUpload />
            </button>
            <button
              aria-label="移除封面"
              disabled={disabled}
              onClick={() => select(null)}
              title="移除封面"
              type="button"
            >
              <IconClose size={16} />
            </button>
          </div>
        )}
      </div>
      {error && <small role="alert">{error}</small>}
      {preview && size && size.width !== size.height && (
        <label>
          裁剪位置
          <input
            aria-label="裁剪位置"
            disabled={disabled}
            max="100"
            min="0"
            onInput={(event) => move(event.currentTarget.valueAsNumber)}
            type="range"
            value={position}
          />
        </label>
      )}
      {!error && (!size || size.width === size.height) && (
        <small>{preview ? "正方形封面" : "不添加封面也可以创建"}</small>
      )}
    </section>
  );
};

export { DoulistCover };
