import { useLayoutEffect, useRef, useState } from "preact/hooks";

import { IconUser } from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";
import type { AccountState } from "@/shared/hooks/use-account";

type AccountTriggerProps = {
  account: AccountState;
  onLogin: () => void;
  self?: boolean;
};

const AvatarFailure = ({ onFailure }: { onFailure: () => void }) => {
  useLayoutEffect(onFailure, [onFailure]);
  return null;
};

const fallbackIcon = (name?: string) => (name ? [...name][0] : <IconUser />);

const AccountTrigger = ({
  account: { profile, loading, onImageError },
  onLogin,
  self,
}: AccountTriggerProps) => {
  const link = useRef<HTMLAnchorElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [restoreFocus, setRestoreFocus] = useState(false);
  const [nudging, setNudging] = useState(false);
  const [image, setImage] = useState<"pending" | "ready" | "failed">("pending");
  const url = profile?.avatarUrl;
  useLayoutEffect(() => {
    setImage("pending");
  }, [url]);
  useLayoutEffect(() => {
    if (profile && restoreFocus) {
      setRestoreFocus(false);
      if (document.activeElement === document.body) {
        (link.current ?? button.current)?.focus({ preventScroll: true });
      }
    }
  }, [profile, restoreFocus]);

  const scrollToTop = () => {
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    window.scrollTo({ top: 0, behavior: reduced ? "instant" : "smooth" });
    setNudging(!reduced);
  };
  const name = profile?.name.trim();
  const avatar = url && image !== "failed";
  const busy = loading || Boolean(avatar && image === "pending");
  const fallback = fallbackIcon(name);
  const tooltip = self
    ? "回到顶部"
    : ["我的主页", name].filter(Boolean).join(" · ");
  const content = (
    <>
      {avatar && (
        <span class="atv-account-avatar-frame">
          <SafeImage
            key={url}
            src={url}
            alt=""
            loading="eager"
            onLoad={() => setImage("ready")}
            fallback={
              <AvatarFailure
                onFailure={() => {
                  setImage("failed");
                  onImageError();
                }}
              />
            }
          />
        </span>
      )}
      {busy && (
        <>
          <span class="atv-account-skeleton" aria-hidden="true" />
          <output class="atv-sr-only">正在加载个人资料</output>
        </>
      )}
      {!busy && !avatar && fallback}
      <span class="atv-account-tooltip" aria-hidden="true">
        {profile ? tooltip : "登录豆瓣"}
      </span>
    </>
  );
  const status = { "aria-busy": busy || undefined };
  if (!profile) {
    return (
      <button
        class="atv-account-trigger"
        {...status}
        type="button"
        aria-label={loading ? "我的主页" : "登录豆瓣"}
        aria-haspopup={loading ? undefined : "dialog"}
        disabled={loading}
        onClick={() => {
          setRestoreFocus(true);
          onLogin();
        }}
      >
        {content}
      </button>
    );
  }
  const appearance = avatar ? "is-avatar" : "is-fallback";
  if (self) {
    return (
      <button
        class={`atv-account-trigger ${appearance}${nudging ? " is-nudging" : ""}`}
        {...status}
        type="button"
        ref={button}
        aria-label="我的主页，回到顶部"
        aria-current="page"
        onClick={scrollToTop}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) {
            setNudging(false);
          }
        }}
      >
        {content}
      </button>
    );
  }
  return (
    <a
      class={`atv-account-trigger ${appearance}`}
      {...status}
      ref={link}
      href={profile.href}
      aria-label="进入我的主页"
    >
      {content}
    </a>
  );
};

export { AccountTrigger };
