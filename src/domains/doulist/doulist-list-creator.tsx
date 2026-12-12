import { useEffect, useRef, useState } from "preact/hooks";

import { IconImage } from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";

const cropCover = async (image: HTMLImageElement, position: number) => {
  const { naturalHeight: height, naturalWidth: width } = image;
  const square = Math.min(width, height);
  const canvas = document.createElement("canvas");
  const size = Math.min(square, 800);
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context || !size) {
    throw new Error("无法读取这张封面");
  }
  context.fillStyle = "white";
  context.fillRect(0, 0, size, size);
  context.drawImage(
    image,
    ((width - square) * position) / 100,
    ((height - square) * position) / 100,
    square,
    square,
    0,
    0,
    size,
    size
  );
  // oxlint-disable-next-line promise/avoid-new -- canvas.toBlob reports its result through a callback.
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(
      (value) => {
        resolve(value);
      },
      "image/jpeg",
      0.8
    );
  });
  if (!blob) {
    throw new Error("无法生成封面");
  }
  return new File([blob], "cover.jpg", { type: blob.type });
};

const DoulistListCreator = ({
  kind = "豆列",
  busy,
  onCancel,
  onCreate,
}: {
  kind?: "文集" | "豆列";
  busy: boolean;
  onCancel: () => void;
  onCreate: (title: string, cover: File | null) => Promise<void>;
}) => {
  const [title, setTitle] = useState("");
  const [cover, setCover] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [imageReady, setImageReady] = useState(false);
  const [imageSize, setImageSize] = useState({ height: 0, width: 0 });
  const [position, setPosition] = useState(50);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    titleInput.current?.focus();
  }, []);

  useEffect(() => {
    const url = cover ? URL.createObjectURL(cover) : "";
    setPreview(url);
    return () => {
      if (url) {
        URL.revokeObjectURL(url);
      }
    };
  }, [cover]);

  const changeCover = (file: File | null) => {
    setCover(file);
    setImageReady(false);
    setImageSize({ height: 0, width: 0 });
    setPosition(50);
    setError("");
  };

  const missingCover = kind === "文集" && !cover;
  const submit = async (event: SubmitEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const name = title.trim();
    if (!name || missingCover || submitting || busy || (cover && !imageReady)) {
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const avatar =
        cover && image.current
          ? await cropCover(image.current, position)
          : null;
      await onCreate(name, avatar);
    } catch (error_) {
      setError(
        error_ instanceof Error ? error_.message : `创建${kind}失败，请重试`
      );
      setSubmitting(false);
    }
  };

  const canMove = imageReady && imageSize.width !== imageSize.height;
  const backgroundPosition =
    imageSize.width > imageSize.height
      ? `${position}% 50%`
      : `50% ${position}%`;

  return (
    <form class="atv-discussion-list-creator" onSubmit={submit}>
      <input
        aria-label={`${kind}名称`}
        class="atv-discussion-collection-input"
        disabled={submitting}
        maxLength={20}
        onInput={(event) => setTitle(event.currentTarget.value)}
        placeholder={`给${kind}起个名字`}
        ref={titleInput}
        required
        value={title}
      />
      <input
        accept="image/*"
        hidden
        onChange={(event) => {
          const input = event.currentTarget;
          const file = input.files?.[0];
          if (file) {
            changeCover(file);
          }
          input.value = "";
        }}
        ref={fileInput}
        type="file"
      />
      <div class="atv-discussion-cover-tools">
        <button
          class="atv-discussion-collection-secondary"
          disabled={submitting}
          onClick={() => fileInput.current?.click()}
          type="button"
        >
          <IconImage height="16" width="16" /> {cover ? "更换封面" : "添加封面"}
          {missingCover && "（必填）"}
        </button>
        {cover ? (
          <button
            class="atv-discussion-collection-secondary"
            disabled={submitting}
            onClick={() => changeCover(null)}
            type="button"
          >
            移除封面
          </button>
        ) : null}
      </div>
      {preview ? (
        <div class="atv-discussion-cover-crop">
          <img
            alt={`${kind}封面裁剪预览`}
            key={preview}
            onError={() => setError("无法读取这张封面，请更换图片")}
            onLoad={(event) => {
              setImageReady(true);
              setImageSize({
                height: event.currentTarget.naturalHeight,
                width: event.currentTarget.naturalWidth,
              });
            }}
            ref={image}
            src={preview}
            style={{ objectPosition: backgroundPosition }}
          />
          {canMove ? (
            <label>
              裁剪位置
              <input
                disabled={submitting}
                max="100"
                min="0"
                onInput={(event) =>
                  setPosition(event.currentTarget.valueAsNumber)
                }
                type="range"
                value={position}
              />
            </label>
          ) : null}
        </div>
      ) : null}
      {error ? (
        <output class="atv-discussion-collection-error">{error}</output>
      ) : null}
      <div class="atv-discussion-collection-buttons">
        <button
          class="atv-discussion-collection-secondary"
          disabled={submitting}
          onClick={onCancel}
          type="button"
        >
          返回
        </button>
        <button
          aria-busy={submitting}
          class="atv-discussion-collection-primary atv-busy-btn"
          disabled={
            !title.trim() ||
            missingCover ||
            submitting ||
            busy ||
            Boolean(cover && !imageReady)
          }
          type="submit"
        >
          <BusyButtonContent busy={submitting} busyLabel={`正在创建${kind}`}>
            创建
          </BusyButtonContent>
        </button>
      </div>
    </form>
  );
};

export { DoulistListCreator };
