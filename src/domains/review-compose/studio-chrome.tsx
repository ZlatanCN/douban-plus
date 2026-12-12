import type { ComponentChildren } from "preact";

import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalCloseButton } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

import {
  IconFocus,
  IconFullscreen,
  IconOutline,
  IconPreview,
} from "./studio-icons";

const StudioHeaderClose = ({
  label,
  onClose,
}: {
  label: string;
  onClose?: (() => void) | undefined;
}) => {
  const close = useModalClose();
  return (
    <ModalCloseButton
      ariaLabel={label}
      className="atv-rc-close-btn"
      onClick={onClose ?? close}
      size={16}
    />
  );
};
type StudioChromeBarProps = {
  displayTitle: string;
  focusMode: boolean;
  fullscreenMode: boolean;
  onToggleFocus: () => void;
  onToggleFullscreen: () => void;
  onToggleOutline: () => void;
  onTogglePreview: () => void;
  outlineOpen: boolean;
  busy: boolean;
  actions?: ComponentChildren;
  official?: boolean;
  outlineLabel?: string;
  onClose?: () => void;
  poster: string;
  previewMode: boolean;
  savingDot: boolean;
  titleId: string;
  writeLabel: string;
};

const StudioPosterThumb = ({ poster }: { poster: string }) => (
  <div aria-hidden="true" class="atv-rc-poster">
    {poster ? <SafeImage alt="" fallback={null} src={poster} /> : null}
  </div>
);

const StudioChromeBar = ({
  displayTitle,
  focusMode,
  fullscreenMode,
  onToggleFocus,
  onToggleFullscreen,
  onToggleOutline,
  onTogglePreview,
  outlineOpen,
  busy,
  actions,
  official,
  outlineLabel = "长评大纲目录",
  onClose,
  poster,
  previewMode,
  savingDot,
  titleId,
  writeLabel,
}: StudioChromeBarProps) => (
  <div class="atv-rc-chrome">
    <div class="atv-rc-subject">
      {poster && <StudioPosterThumb poster={poster} />}
      <div class="atv-rc-subject-row">
        <span class="atv-rc-subject-title" id={titleId}>
          {displayTitle}
        </span>
        {official && <span class="atv-rc-kind-tag atv-dc-official">官方</span>}
        {writeLabel && <span class="atv-rc-kind-tag">{writeLabel}</span>}
        <span
          aria-hidden="true"
          class={`atv-rc-draft-dot${savingDot ? " is-saving" : ""}`}
          title="草稿已自动保存在本地"
        />
      </div>
    </div>

    <div class="atv-rc-chrome-right">
      {actions}
      <button
        aria-label="专注心流模式"
        aria-pressed={focusMode}
        class={`atv-rc-icon-btn${focusMode ? " is-active" : ""}`}
        onClick={onToggleFocus}
        title="专注心流（高亮当前段 + 自动居中）"
        type="button"
      >
        <IconFocus />
      </button>
      <button
        aria-label={outlineLabel}
        aria-pressed={outlineOpen}
        class={`atv-rc-icon-btn${outlineOpen ? " is-active" : ""}`}
        onClick={onToggleOutline}
        title={outlineLabel}
        type="button"
      >
        <IconOutline />
      </button>
      <button
        aria-label="排版预览"
        aria-pressed={previewMode}
        class={`atv-rc-icon-btn${previewMode ? " is-active" : ""}`}
        disabled={busy}
        onClick={onTogglePreview}
        title="排版预览"
        type="button"
      >
        <IconPreview />
      </button>
      <button
        aria-label={fullscreenMode ? "退出全屏" : "专注全屏"}
        aria-pressed={fullscreenMode}
        class={`atv-rc-icon-btn atv-rc-hide-mobile${fullscreenMode ? " is-active" : ""}`}
        onClick={onToggleFullscreen}
        title={fullscreenMode ? "退出全屏" : "专注全屏"}
        type="button"
      >
        <IconFullscreen />
      </button>
      <StudioHeaderClose onClose={onClose} label={`关闭${writeLabel}`} />
    </div>
  </div>
);

export { StudioChromeBar, StudioPosterThumb, StudioHeaderClose };
