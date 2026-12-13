import { useState } from "preact/hooks";

import { IconChevron } from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";
import { DraftConfirmation } from "@/shared/components/modal/draft-confirmation";
import { ModalCloseButton } from "@/shared/components/modal/modal-close-button";
import { useModalClose } from "@/shared/components/modal/modal-close-context";
import { ModalShell } from "@/shared/components/modal/modal-shell";
import { PosterModal } from "@/shared/components/modal/poster-modal";

import { AlbumPhotos } from "./photos";
import { PhotoDetails } from "./pickers";
import { AlbumSettings } from "./settings";
import type { AlbumPhoto } from "./types";
import { useAlbum } from "./use-album";

import "./modal.css";

type Props = {
  open: boolean;
  owner: string;
  onClose: () => void;
  onLogin: (resume: () => void) => void;
  onSaved: () => void;
};
type Model = ReturnType<typeof useAlbum>;
const Skeleton = () => (
  <div class="atv-album-body" aria-busy="true">
    <div class="atv-album-placeholder">
      <div />
      <div />
    </div>
    <div class="atv-album-placeholder">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} />
      ))}
    </div>
  </div>
);

const AlbumFooter = ({ model, close }: { model: Model; close: () => void }) => {
  const { photos, error, failed, pending, busy } = model;
  const progress = Math.round(
    photos.reduce((sum, p) => sum + p.progress, 0) / (photos.length || 1)
  );
  return (
    <div class="atv-album-footer">
      <div class="atv-album-feedback">
        {error ? <span role="alert">{error}</span> : null}
        {failed > 0 ? (
          <div>
            <span>{failed} 张失败</span>
            <button
              type="button"
              class="atv-people-pill-btn is-ghost"
              disabled={!!busy}
              onClick={() => model.retry()}
            >
              重试
            </button>
          </div>
        ) : null}
        {pending && (
          <div>
            <progress aria-label="上传进度" max={100} value={progress} />
            {progress}%
          </div>
        )}
        {!failed && !pending && !error && (
          <span>
            最多 30 张<span class="atv-album-limit">单张不超过 10 MB</span>
          </span>
        )}
      </div>
      <button
        type="button"
        class="atv-interest-modal-footer-text-button"
        disabled={!!busy}
        onClick={close}
      >
        取消
      </button>
      <button
        type="button"
        class="atv-interest-modal-footer-primary"
        disabled={!!busy || pending || !!failed}
        aria-label="保存"
        onClick={() => model.save()}
      >
        <BusyButtonContent busy={busy === "save"} busyLabel="正在保存">
          保存
        </BusyButtonContent>
      </button>
    </div>
  );
};

const Confirm = ({
  model,
  back,
  finish,
}: {
  model: Model;
  back: () => void;
  finish: (keep: boolean) => void;
}) => (
  <ModalShell
    id="atv-album-confirm"
    ariaLabel="关闭前保留草稿？"
    className="atv-modal-overlay"
    surfaceClassName="atv-album-confirm"
    onClose={back}
    preventClose={!!model.busy}
  >
    <DraftConfirmation
      title="关闭前保留草稿？"
      hint="草稿仅在当前页面保留，刷新后会丢失。放弃编辑将移除本次上传的临时照片。"
      error={model.error}
      blocked={!!model.busy}
      discarding={model.busy === "delete"}
      onCancel={back}
      discardLabel="放弃编辑"
      onDiscard={() => model.discard(() => finish(false))}
      saveLabel="保留草稿"
      onSave={() => finish(true)}
    />
  </ModalShell>
);

const AlbumHeader = ({
  model,
  request,
  pages,
}: {
  model: Model;
  request: () => void;
  pages: boolean;
}) => {
  const { photos, photo, busy } = model;
  const index = photo ? photos.indexOf(photo) : 0;
  const move = (step: number) => {
    const target = photos[(index + step + photos.length) % photos.length];
    if (target) {
      model.select(target.key);
    }
  };
  return (
    <div class="atv-album-head">
      <h2>发照片 / 相册</h2>
      <span class="atv-drawer-total">{photos.length || ""}</span>
      {pages && photo && (
        <div class="atv-album-pages">
          <button
            type="button"
            class="atv-modal-icon-button"
            disabled={photos.length < 2 || !!busy}
            aria-label="上一张"
            onClick={() => move(-1)}
          >
            <IconChevron />
          </button>
          <span>
            {index + 1} / {photos.length}
          </span>
          <button
            type="button"
            class="atv-modal-icon-button"
            disabled={photos.length < 2 || !!busy}
            aria-label="下一张"
            onClick={() => move(1)}
          >
            <IconChevron />
          </button>
        </div>
      )}
      <ModalCloseButton
        ariaLabel="关闭发照片"
        disabled={!!busy}
        onClick={request}
      />
    </div>
  );
};

const Editor = ({
  model,
  onLogin,
  close,
  preview,
}: {
  model: Model;
  onLogin: Props["onLogin"];
  close: () => boolean;
  preview: (key: string) => void;
}) => {
  const dismiss = useModalClose();
  const request = () => {
    if (!close()) {
      dismiss();
    }
  };
  const { session, photos, photo, metadata, busy, saved, login } = model;
  const ready = session && metadata && !login;
  return (
    <>
      <AlbumHeader
        model={model}
        request={request}
        pages={Boolean(ready && !saved)}
      />
      {login && (
        <div class="atv-album-center">
          <h2>登录后发布照片</h2>
          <button
            class="atv-interest-modal-footer-primary"
            type="button"
            onClick={() => onLogin(model.reload)}
          >
            登录豆瓣
          </button>
        </div>
      )}
      {!session &&
        !login &&
        (model.error ? (
          <div class="atv-album-center">
            <span role="alert">{model.error}</span>
            <button
              class="atv-people-pill-btn is-ghost"
              type="button"
              onClick={() => model.reload()}
            >
              重试
            </button>
          </div>
        ) : (
          <Skeleton />
        ))}
      {ready && saved && (
        <div class="atv-album-center" aria-live="polite">
          <SafeImage src={photos[0]?.url} alt="" />
          <h2>
            已保存到「
            {session.albums.find((item) => item.id === metadata.albumId)
              ?.name ?? metadata.name}
            」
          </h2>
          <span>{photos.length} 张照片</span>
          <div>
            <button
              type="button"
              class="atv-people-pill-btn is-ghost"
              onClick={() => preview(photos[0]?.key ?? "")}
            >
              查看照片
            </button>
            <button
              class="atv-interest-modal-footer-primary"
              type="button"
              onClick={request}
            >
              完成
            </button>
          </div>
        </div>
      )}
      {ready && !saved && (
        <>
          <div class="atv-album-body" inert={!!busy}>
            <AlbumPhotos
              photos={photos}
              active={photo?.key ?? ""}
              disabled={!!busy}
              onReorder={(value) => model.reorder(value)}
              onSelect={(value) => model.select(value)}
              onAdd={(value) => model.add(value)}
              onRemove={(value) => model.remove(value)}
              onRetry={(value) => model.retry(value)}
              onPreview={preview}
            >
              {photo && (
                <PhotoDetails
                  key={photo.key}
                  photo={photo}
                  disabled={!!busy}
                  onPhoto={(value) => model.edit(value)}
                />
              )}
            </AlbumPhotos>
            <AlbumSettings
              session={session}
              value={metadata}
              disabled={!!busy}
              onChange={(value) => model.change(value)}
              onLogin={() => model.requireLogin()}
            />
          </div>
          <AlbumFooter model={model} close={request} />
        </>
      )}
    </>
  );
};

const AlbumComposer = ({ open, owner, onSaved, onLogin, onClose }: Props) => {
  const model = useAlbum(open, owner, onSaved);
  const [confirm, setConfirm] = useState(false);
  const [preview, setPreview] = useState<AlbumPhoto | null>(null);
  const [trigger, setTrigger] = useState<Element | null>(null);
  if (!open) {
    return null;
  }
  const finish = (keep: boolean) => {
    if (!keep) {
      model.reset();
    }
    setConfirm(false);
    onClose();
  };
  const close = () => {
    if (model.busy) {
      return true;
    }
    if (model.dirty) {
      setTrigger(document.activeElement);
      setConfirm(true);
      return true;
    }
    return false;
  };
  const back = () => {
    setConfirm(false);
    setPreview(null);
    requestAnimationFrame(() => {
      if (trigger instanceof HTMLElement) {
        trigger.focus({ preventScroll: true });
      }
    });
  };
  return (
    <ModalShell
      id="atv-album-modal"
      ariaLabel="发照片 / 相册"
      className="atv-modal-overlay"
      surfaceClassName="atv-album-surface"
      onClose={() => finish(false)}
      onRequestClose={close}
      preventClose={!!model.busy}
      surfaceInert={!!preview || confirm}
      overlayContent={
        <>
          {preview && (
            <PosterModal
              src={preview.url}
              alt={preview.description || preview.file.name}
              ariaLabel="照片预览"
              onClose={back}
            />
          )}
          {confirm && <Confirm model={model} back={back} finish={finish} />}
        </>
      }
    >
      <Editor
        model={model}
        close={close}
        onLogin={onLogin}
        preview={(key) => {
          setTrigger(document.activeElement);
          setPreview(model.photos.find((item) => item.key === key) ?? null);
        }}
      />
    </ModalShell>
  );
};
export { AlbumComposer };
