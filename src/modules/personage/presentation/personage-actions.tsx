import { useEffect, useState } from "preact/hooks";

import { IconCheck } from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import { getCk } from "@/shared/utils/request";

import {
  readPersonageFollow,
  setPersonageFollow,
} from "../runtime/personage-social";

const Bookmark = ({ filled }: { filled: boolean }) => (
  <svg
    aria-hidden="true"
    fill={filled ? "currentColor" : "none"}
    height="16"
    viewBox="0 0 24 24"
    width="16"
  >
    <path
      d="M6 4h12v16l-6-4-6 4z"
      stroke="currentColor"
      stroke-linejoin="round"
      stroke-width="1.75"
    />
  </svg>
);

const PersonageActions = ({
  authRevision,
  following,
  id,
  onCollect,
  onLogin,
  collected,
}: {
  authRevision: number;
  following: boolean | undefined;
  id: string;
  onCollect?: () => void;
  onLogin: (action: string) => void;
  collected: boolean;
}) => {
  const [current, setCurrent] = useState<boolean>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const followed = current ?? following ?? false;
  const canFollow = following !== undefined;

  useEffect(() => {
    if (!authRevision || !canFollow || !getCk()) {
      return;
    }
    const controller = new AbortController();
    setPending(true);
    const refresh = async () => {
      const confirmed = await readPersonageFollow(id, controller.signal).catch(
        () => null
      );
      if (!controller.signal.aborted) {
        if (typeof confirmed === "boolean") {
          setCurrent(confirmed);
        }
        setPending(false);
      }
    };
    refresh();
    return () => controller.abort();
  }, [authRevision, canFollow, id]);

  const toggleFollow = async () => {
    if (!getCk()) {
      onLogin("关注人物");
      return;
    }
    setError("");
    setCurrent(!followed);
    setPending(true);
    try {
      await setPersonageFollow(id, !followed);
      const confirmed = await readPersonageFollow(id).catch(() => null);
      if (typeof confirmed === "boolean") {
        setCurrent(confirmed);
      }
    } catch {
      setCurrent(followed);
      setError(followed ? "取消关注失败，请重试" : "关注失败，请重试");
    }
    setPending(false);
  };

  return (
    <div class="atv-personage-actions">
      {canFollow ? (
        <button
          aria-busy={pending}
          class="atv-personage-action atv-personage-follow atv-busy-btn"
          data-following={followed}
          disabled={pending}
          onClick={toggleFollow}
          type="button"
        >
          <BusyButtonContent busy={pending} busyLabel="正在更新关注状态">
            {followed ? (
              <IconCheck width="16" height="16" />
            ) : (
              <svg
                aria-hidden="true"
                height="16"
                viewBox="0 0 16 16"
                width="16"
              >
                <path
                  d="M3.5 8h9M8 3.5v9"
                  fill="none"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-width="2"
                />
              </svg>
            )}
            <span>{followed ? "已关注" : "关注"}</span>
          </BusyButtonContent>
        </button>
      ) : null}
      {onCollect ? (
        <button
          aria-haspopup="dialog"
          class="atv-personage-action"
          onClick={onCollect}
          type="button"
        >
          <Bookmark filled={collected} />
          {collected ? "管理豆列" : "收藏到豆列"}
        </button>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
};

export { PersonageActions };
