import type { RefObject } from "preact";
import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";

import {
  IconMaximize,
  IconReset,
  IconUpload,
} from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import {
  ModalSession,
  ModalShell,
  PosterModal,
} from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

import {
  DEFAULT_SHARE_PALETTE,
  defaultShareCardQuote,
  samplePosterPalette,
} from "./share-card-data";
import type { ShareCardPalette, ShareCardWork } from "./share-card-data";
import {
  copyShareCardImage,
  ensureShareCardFonts,
  loadPosterFile,
  loadPosterSource,
  saveShareCardImage,
} from "./share-card-media";
import type { LoadedPosterSource } from "./share-card-media";
import { renderShareCard } from "./share-card-renderer";
import type { ShareCardStyle } from "./share-card-renderer";
import { SubjectSocialHeader } from "./subject-social-header";

const MAX_QUOTE_LENGTH = 48;

type SubjectShareCardModalProps = {
  doc: Document;
  loggedIn: boolean;
  meta: string;
  onClose: () => void;
  onNotify: (message: string, isError?: boolean) => void;
  posterUrl: string | null;
  work: ShareCardWork;
};

const STYLE_OPTIONS: readonly {
  id: ShareCardStyle;
  label: string;
  thumbClass: string;
}[] = [
  { id: "noir", label: "电影画报", thumbClass: "is-noir" },
  { id: "gallery", label: "典藏白边", thumbClass: "is-gallery" },
  { id: "ticket", label: "暗夜票根", thumbClass: "is-ticket" },
];

const SKEL_FOOT_LONG_STYLE = { height: "14px", width: "65%" };
const SKEL_FOOT_SHORT_STYLE = { height: "11px", width: "82%" };

const ShareCardSkeleton = () => (
  <div aria-busy="true" class="atv-share-card-skeleton">
    <output class="atv-sr-only">正在生成高清分享图片</output>
    <div class="atv-skeleton-block atv-share-skel-poster" />
    <div class="atv-skeleton-block atv-share-skel-title" />
    <div class="atv-skeleton-block atv-share-skel-meta" />
    <div class="atv-skeleton-block atv-share-skel-card" />
    <div class="atv-share-skel-foot">
      <div class="atv-share-skel-foot-lines">
        <div class="atv-skeleton-block" style={SKEL_FOOT_LONG_STYLE} />
        <div class="atv-skeleton-block" style={SKEL_FOOT_SHORT_STYLE} />
      </div>
      <div class="atv-skeleton-block atv-share-skel-qr" />
    </div>
  </div>
);

const StyleSwatchGrid = ({
  onSelect,
  style,
}: {
  onSelect: (next: ShareCardStyle) => void;
  style: ShareCardStyle;
}) => (
  <div>
    <h3 class="atv-share-section-title">卡片风格</h3>
    <div class="atv-share-style-grid">
      {STYLE_OPTIONS.map((option) => (
        <button
          aria-pressed={style === option.id}
          class="atv-share-style-card"
          data-style={option.id}
          key={option.id}
          onClick={() => onSelect(option.id)}
          type="button"
        >
          <span
            aria-hidden="true"
            class={`atv-share-style-thumb ${option.thumbClass}`}
          />
          <span class="atv-share-style-label">{option.label}</span>
        </button>
      ))}
    </div>
  </div>
);

const ToggleRow = ({
  checked,
  disabled,
  hint,
  name,
  onChange,
}: {
  checked: boolean;
  disabled?: boolean;
  hint: string;
  name: string;
  onChange: (checked: boolean) => void;
}) => (
  <label class={`atv-share-toggle-row${disabled ? " is-disabled" : ""}`}>
    <span class="atv-share-toggle-copy">
      <span class="atv-share-toggle-name">{name}</span>
      <span class="atv-share-toggle-hint">{hint}</span>
    </span>
    <input
      checked={checked}
      class="atv-share-switch"
      disabled={disabled}
      onChange={(event) => onChange(event.currentTarget.checked)}
      type="checkbox"
    />
  </label>
);

const ShareCardPreviewStage = ({
  canvasRef,
  hasCustomPoster,
  loadingPoster,
  onResetPoster,
  onUploadFile,
  onZoom,
  palette,
  style,
}: {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  hasCustomPoster: boolean;
  loadingPoster: boolean;
  onResetPoster: () => void;
  onUploadFile: (file: File) => void;
  onZoom: () => void;
  palette: ShareCardPalette;
  style: ShareCardStyle;
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageStyle = useMemo(
    () =>
      ({
        "--atv-share-stage-glow": `${palette.glow}2e`,
      }) as Record<string, string>,
    [palette.glow]
  );

  return (
    <div class="atv-share-card-stage" style={stageStyle}>
      <div class="atv-share-stage-tools">
        <input
          accept="image/*"
          hidden
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) {
              onUploadFile(file);
            }
            event.currentTarget.value = "";
          }}
          ref={fileInputRef}
          type="file"
        />
        <button
          aria-label="上传自定义海报图片"
          class="atv-share-tool-btn"
          onClick={() => fileInputRef.current?.click()}
          title="上传自定义海报图片"
          type="button"
        >
          <IconUpload />
        </button>
        {hasCustomPoster ? (
          <button
            aria-label="恢复默认海报"
            class="atv-share-tool-btn"
            onClick={onResetPoster}
            title="恢复默认海报"
            type="button"
          >
            <IconReset />
          </button>
        ) : null}
        <button
          aria-label="放大查看高清成图"
          class="atv-share-tool-btn"
          disabled={loadingPoster}
          onClick={onZoom}
          title="放大查看高清成图"
          type="button"
        >
          <IconMaximize />
        </button>
      </div>

      <div
        class={`atv-share-card-frame${style === "ticket" ? " is-ticket" : ""}`}
      >
        <canvas
          class={`atv-share-card-canvas${loadingPoster ? " is-hidden" : ""}`}
          height={style === "ticket" ? 1560 : 1620}
          ref={canvasRef}
          width={1080}
        />
        {loadingPoster ? (
          <ShareCardSkeleton />
        ) : (
          <button
            aria-label="点击放大查看高清成图"
            class="atv-share-card-zoom-hit"
            onClick={onZoom}
            type="button"
          />
        )}
      </div>
    </div>
  );
};

type ShareCardModalContentProps = Omit<
  SubjectShareCardModalProps,
  "onClose"
> & {
  busyAction: "copy" | "save" | null;
  onSetBusyAction: (next: "copy" | "save" | null) => void;
  onZoom: (src: string) => void;
  titleId: string;
};

const ShareCardModalContent = ({
  busyAction,
  doc,
  loggedIn,
  meta,
  onNotify,
  onSetBusyAction,
  onZoom,
  posterUrl,
  titleId,
  work,
}: ShareCardModalContentProps) => {
  const close = useModalClose();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [style, setStyle] = useState<ShareCardStyle>("noir");
  const [showExternal, setShowExternal] = useState(true);
  const [showPersonal, setShowPersonal] = useState(true);
  const [showQr, setShowQr] = useState(true);
  const [customQuote, setCustomQuote] = useState<string | null>(null);
  const [loadingPoster, setLoadingPoster] = useState(Boolean(posterUrl));
  const [remotePoster, setRemotePoster] = useState<LoadedPosterSource | null>(
    null
  );
  const [customPoster, setCustomPoster] = useState<LoadedPosterSource | null>(
    null
  );
  const [fontRevision, setFontRevision] = useState(0);
  const [errorState, setErrorState] = useState<{
    message: string;
    onRetry?: () => void;
  } | null>(null);
  const uploadControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    const loadFonts = async (): Promise<void> => {
      await ensureShareCardFonts(doc);
      if (active) {
        setFontRevision((value) => value + 1);
      }
    };
    loadFonts();
    return () => {
      active = false;
    };
  }, [doc]);

  useEffect(() => {
    uploadControllerRef.current?.abort();
    setCustomPoster(null);
  }, [posterUrl]);

  useEffect(
    () => () => {
      uploadControllerRef.current?.abort();
    },
    []
  );

  useEffect(() => {
    if (!posterUrl) {
      setLoadingPoster(false);
      setRemotePoster(null);
      return;
    }
    const controller = new AbortController();
    let loadedRef: LoadedPosterSource | null = null;
    setLoadingPoster(true);

    const loadRemote = async (): Promise<void> => {
      const loaded = await loadPosterSource(posterUrl, controller.signal);
      if (controller.signal.aborted) {
        loaded?.dispose();
        return;
      }
      loadedRef = loaded;
      setRemotePoster(loaded);
      setLoadingPoster(false);
    };
    loadRemote();

    return () => {
      controller.abort();
      loadedRef?.dispose();
    };
  }, [posterUrl]);

  useEffect(
    () => () => {
      customPoster?.dispose();
    },
    [customPoster]
  );

  const activePoster = customPoster ?? remotePoster;
  const palette = useMemo(
    () =>
      samplePosterPalette(activePoster?.source ?? null, DEFAULT_SHARE_PALETTE),
    [activePoster]
  );

  const hasExternal = work.external.length > 0;
  const canPersonal = loggedIn && work.interest !== null;
  const useExternal = hasExternal && showExternal;
  const usePersonal = canPersonal && showPersonal;
  const displayedQuote =
    customQuote ?? defaultShareCardQuote(work, usePersonal);
  const personalHint =
    canPersonal && work.interest
      ? `展示「${work.interest.statusLabel}」星级与标记日期`
      : "未登录或未标记，已自动切换为作品导语";

  useEffect(() => {
    if (loadingPoster || !canvasRef.current) {
      return;
    }
    renderShareCard(canvasRef.current, {
      customQuote,
      palette,
      posterSource: activePoster?.source ?? null,
      showExternal: useExternal,
      showPersonal: usePersonal,
      showQr,
      style,
      work,
    });
  }, [
    activePoster,
    customQuote,
    fontRevision,
    loadingPoster,
    palette,
    showQr,
    style,
    useExternal,
    usePersonal,
    work,
  ]);

  const handleUploadFile = async (file: File) => {
    uploadControllerRef.current?.abort();
    const controller = new AbortController();
    uploadControllerRef.current = controller;
    setErrorState(null);
    try {
      const loaded = await loadPosterFile(file, controller.signal);
      if (controller.signal.aborted) {
        loaded.dispose();
        return;
      }
      setCustomPoster(loaded);
      onNotify("已载入自定义海报并自动适配氛围色");
    } catch (error_) {
      if (error_ instanceof DOMException && error_.name === "AbortError") {
        return;
      }
      setErrorState({
        message: "无法读取选择的图片文件，请换一张尝试",
      });
    }
  };

  const handleZoom = () => {
    if (loadingPoster || !canvasRef.current) {
      return;
    }
    setErrorState(null);
    try {
      onZoom(canvasRef.current.toDataURL("image/png"));
    } catch {
      setErrorState({
        message: "生成高清预览图失败，请重试",
        onRetry: handleZoom,
      });
    }
  };

  const handleCopyImage = async () => {
    if (busyAction || loadingPoster || !canvasRef.current) {
      return;
    }
    onSetBusyAction("copy");
    setErrorState(null);
    try {
      await copyShareCardImage(canvasRef.current);
      onNotify("已复制高清分享图，可直接粘贴发送");
    } catch (error_) {
      setErrorState({
        message:
          error_ instanceof Error
            ? error_.message
            : "当前浏览器环境禁止写入剪贴板图片，请点击「重试」或直接「保存图片」到本地。",
        onRetry: () => {
          handleCopyImage();
        },
      });
      onNotify("复制图片失败，可改用「保存图片」", true);
    }
    onSetBusyAction(null);
  };

  const handleSaveImage = async () => {
    if (busyAction || loadingPoster || !canvasRef.current) {
      return;
    }
    onSetBusyAction("save");
    setErrorState(null);
    try {
      await saveShareCardImage(
        canvasRef.current,
        `${work.title}-${style}-分享卡.png`
      );
      onNotify("已保存高清分享图");
    } catch {
      setErrorState({
        message: "保存分享图失败，请重试",
        onRetry: () => {
          handleSaveImage();
        },
      });
      onNotify("保存分享图失败", true);
    }
    onSetBusyAction(null);
  };

  const handleRetryError = () => {
    errorState?.onRetry?.();
  };

  const busyOrLoading = loadingPoster || busyAction !== null;

  return (
    <>
      <div class="atv-subject-sheet-handle" />
      <SubjectSocialHeader
        closeDisabled={busyAction !== null}
        closeLabel="关闭分享图弹窗"
        meta={meta}
        onClose={close}
        poster={posterUrl}
        title="生成分享图"
        titleId={titleId}
        workTitle={work.title}
      />
      <div class="atv-share-card-grid">
        <ShareCardPreviewStage
          canvasRef={canvasRef}
          hasCustomPoster={customPoster !== null}
          loadingPoster={loadingPoster}
          onResetPoster={() => {
            uploadControllerRef.current?.abort();
            setErrorState(null);
            setCustomPoster(null);
            onNotify("已恢复默认海报");
          }}
          onUploadFile={handleUploadFile}
          onZoom={handleZoom}
          palette={palette}
          style={style}
        />

        <div class="atv-share-card-controls">
          <div class="atv-share-controls-body">
            <StyleSwatchGrid onSelect={setStyle} style={style} />

            <div>
              <h3 class="atv-share-section-title">画面元素</h3>
              <div class="atv-share-toggle-list">
                <ToggleRow
                  checked={useExternal}
                  disabled={!hasExternal}
                  hint={
                    hasExternal
                      ? "附带 IMDb、烂番茄与 Metacritic"
                      : "当前作品暂无外网评分，已自动优化为单豆瓣布局"
                  }
                  name="多平台评分"
                  onChange={setShowExternal}
                />
                <ToggleRow
                  checked={usePersonal}
                  disabled={!canPersonal}
                  hint={personalHint}
                  name="我的观影印记"
                  onChange={(checked) => {
                    setShowPersonal(checked);
                    setCustomQuote(null);
                  }}
                />
                <ToggleRow
                  checked={showQr}
                  hint="底部嵌入豆瓣详情页二维码"
                  name="扫码入口"
                  onChange={setShowQr}
                />
              </div>
            </div>

            <div>
              <div class="atv-share-section-title">
                <label htmlFor="atv-share-card-quote">一句寄语</label>
                <span class="atv-share-card-counter">
                  {displayedQuote.length}/{MAX_QUOTE_LENGTH}
                </span>
              </div>
              <textarea
                class="atv-subject-textarea"
                id="atv-share-card-quote"
                maxLength={MAX_QUOTE_LENGTH}
                onInput={(event) =>
                  setCustomQuote(
                    event.currentTarget.value.slice(0, MAX_QUOTE_LENGTH)
                  )
                }
                placeholder="写一句想安利给朋友的话（留空自动隐藏引语）"
                rows={3}
                value={displayedQuote}
              />
            </div>

            {!loadingPoster && activePoster === null ? (
              <div class="atv-share-card-notice">
                海报图片未能载入，已自动切换为纯排印典藏封面，仍可直接保存或复制高清图。
              </div>
            ) : null}

            {errorState ? (
              <div class="atv-share-card-error" role="alert">
                <span>{errorState.message}</span>
                {errorState.onRetry ? (
                  <button
                    class="atv-subject-modal-btn is-ghost"
                    disabled={busyOrLoading}
                    onClick={handleRetryError}
                    type="button"
                  >
                    重试
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <footer class="atv-subject-social-footer atv-share-card-footer">
            <button
              aria-busy={busyAction === "copy"}
              class="atv-subject-modal-btn is-ghost atv-busy-btn"
              data-card-copy="true"
              disabled={busyOrLoading}
              onClick={() => {
                handleCopyImage();
              }}
              type="button"
            >
              <BusyButtonContent
                busy={busyAction === "copy"}
                busyLabel="正在复制图片"
              >
                复制图片
              </BusyButtonContent>
            </button>
            <button
              aria-busy={busyAction === "save"}
              class="atv-subject-modal-btn is-primary atv-busy-btn"
              data-card-save="true"
              disabled={busyOrLoading}
              onClick={() => {
                handleSaveImage();
              }}
              type="button"
            >
              <BusyButtonContent
                busy={busyAction === "save"}
                busyLabel="正在保存图片"
              >
                保存图片
              </BusyButtonContent>
            </button>
          </footer>
        </div>
      </div>
    </>
  );
};

/** Publishing-grade film share card generator & high-DPI PNG exporter modal. */
const SubjectShareCardModal = ({
  onClose,
  work,
  ...rest
}: SubjectShareCardModalProps) => {
  const titleId = useId();
  const [busyAction, setBusyAction] = useState<"copy" | "save" | null>(null);
  const zoomRequest = useModalRequest<string>();

  const zoomModal = zoomRequest.active ? (
    <ModalSession request={zoomRequest.active}>
      <PosterModal
        alt={`${work.title} 高清分享图片预览`}
        ariaLabel="高清分享图预览"
        onClose={zoomRequest.handleClose}
        src={zoomRequest.active.value}
      />
    </ModalSession>
  ) : null;

  return (
    <ModalShell
      ariaLabelledBy={titleId}
      className="atv-modal-overlay atv-subject-social-overlay"
      focusSurface
      id="atv-subject-share-card-modal"
      onClose={onClose}
      overlayContent={zoomModal}
      preventClose={busyAction !== null || Boolean(zoomRequest.active)}
      surfaceClassName="atv-modal atv-subject-social-surface atv-share-card-surface"
      surfaceInert={Boolean(zoomRequest.active)}
    >
      <ShareCardModalContent
        {...rest}
        busyAction={busyAction}
        onSetBusyAction={setBusyAction}
        onZoom={zoomRequest.handleOpen}
        titleId={titleId}
        work={work}
      />
    </ModalShell>
  );
};

export { SubjectShareCardModal };
export type { SubjectShareCardModalProps };
