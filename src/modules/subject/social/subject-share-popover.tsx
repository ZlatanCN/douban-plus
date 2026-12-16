import { useEffect, useRef, useState } from "preact/hooks";

import type { SubjectShareTarget } from "@/modules/subject/extract/share";
import {
  IconCheck,
  IconClose,
  IconCopy,
  IconImage,
} from "@/shared/components/common/icons";
import { QrCodeSvg } from "@/shared/components/common/qr-code-svg";
import {
  IconQq,
  IconQzone,
  IconWeChat,
  IconWeibo,
} from "@/shared/components/common/social-icons";

import { buildShareChannelUrl } from "./subject-share-api";
import type { ShareChannel } from "./subject-share-api";

type SubjectSharePopoverProps = {
  kindLabel: string;
  onClose: () => void;
  onNotify: (message: string, isError?: boolean) => void;
  onOpenShareCard?: () => void;
  target: SubjectShareTarget;
  triggerElement?: HTMLButtonElement | null;
};

const CHANNELS: readonly {
  channel: ShareChannel;
  className: string;
  icon: typeof IconWeibo;
  label: string;
}[] = [
  { channel: "weibo", className: "is-weibo", icon: IconWeibo, label: "微博" },
  { channel: "qq", className: "is-qq", icon: IconQq, label: "QQ 好友" },
  {
    channel: "qzone",
    className: "is-qzone",
    icon: IconQzone,
    label: "QQ 空间",
  },
];

const SubjectSharePopover = ({
  kindLabel,
  onClose,
  onNotify,
  onOpenShareCard,
  target,
  triggerElement,
}: SubjectSharePopoverProps) => {
  const popoverRef = useRef<HTMLElement>(null);
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      const targetNode = event.target as Node | null;
      if (
        !targetNode ||
        popoverRef.current?.contains(targetNode) ||
        triggerElement?.contains(targetNode)
      ) {
        return;
      }
      onClose();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      onClose();
      triggerElement?.focus({ preventScroll: true });
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [onClose, triggerElement]);

  const handleCopy = async () => {
    if (!navigator.clipboard?.writeText) {
      onNotify("复制链接失败，请手动复制地址栏链接", true);
      return;
    }
    try {
      await navigator.clipboard.writeText(target.url);
      setCopied(true);
      onNotify("已复制作品链接");
    } catch {
      onNotify("复制链接失败，请手动复制地址栏链接", true);
    }
  };

  const handleChannelShare = (channel: ShareChannel, label: string) => {
    const href = buildShareChannelUrl(channel, target);
    window.open(href, "_blank", "noopener,noreferrer,width=640,height=560");
    onClose();
    onNotify(`已打开${label}分享窗口`);
  };

  return (
    <section
      aria-label="分享作品"
      class="atv-popover-surface atv-share-popover"
      ref={popoverRef}
    >
      <div class="atv-share-head">
        <span class="atv-share-title">分享这部{kindLabel}</span>
        <button
          aria-label="关闭分享面板"
          class="atv-popover-close"
          onClick={() => {
            onClose();
            triggerElement?.focus({ preventScroll: true });
          }}
          type="button"
        >
          <IconClose size={14} />
        </button>
      </div>
      <button
        aria-label={copied ? "已复制链接" : "复制作品链接"}
        class={`atv-share-copy-row${copied ? " is-copied" : ""}`}
        data-share-copy="true"
        onClick={() => {
          handleCopy();
        }}
        type="button"
      >
        <span class="atv-share-url">
          {target.url.replace(/^https?:\/\//u, "")}
        </span>
        <span aria-hidden="true" class="atv-share-copy-icon">
          {copied ? <IconCheck /> : <IconCopy />}
        </span>
      </button>
      <div class="atv-share-channels">
        {onOpenShareCard ? (
          <div class="atv-channel-wrap">
            <button
              aria-label="生成分享图"
              class="atv-share-channel-btn"
              onClick={() => {
                onClose();
                onOpenShareCard();
              }}
              type="button"
            >
              <IconImage />
            </button>
            <span class="atv-tooltip" role="tooltip">
              生成分享图
            </span>
          </div>
        ) : null}
        <div class="atv-channel-wrap">
          <button
            aria-expanded={qrOpen}
            aria-label="微信扫码分享"
            class={`atv-share-channel-btn is-wechat${qrOpen ? " is-active" : ""}`}
            onClick={() => setQrOpen((open) => !open)}
            type="button"
          >
            <IconWeChat width={18} height={18} />
          </button>
          <span class="atv-tooltip" role="tooltip">
            微信扫码
          </span>
        </div>
        {CHANNELS.map(({ channel, className, icon: Icon, label }) => (
          <div class="atv-channel-wrap" key={channel}>
            <button
              aria-label={`分享到${label}`}
              class={`atv-share-channel-btn ${className}`}
              onClick={() => handleChannelShare(channel, label)}
              type="button"
            >
              <Icon width={18} height={18} />
            </button>
            <span class="atv-tooltip" role="tooltip">
              {label}
            </span>
          </div>
        ))}
      </div>
      {qrOpen ? (
        <div class="atv-share-qr-tray">
          <div class="atv-share-qr-plate">
            <QrCodeSvg
              ariaLabel="微信扫码分享二维码"
              fallback={
                <span class="atv-subject-inline-error">
                  暂无法生成二维码，请复制上方链接
                </span>
              }
              foregroundColor="#111113"
              height="100%"
              value={target.url}
              width="100%"
            />
          </div>
          <span class="atv-share-qr-caption">微信扫一扫分享给好友</span>
        </div>
      ) : null}
    </section>
  );
};

export { SubjectSharePopover };
