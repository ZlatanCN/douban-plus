import { useEffect, useRef, useState } from "preact/hooks";

import { IconClose } from "@/shared/components/common/icons";
import {
  BusyButtonContent,
  LoadingSpinner,
} from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";

import type { SubjectSuggestItem } from "./domain";
import { validateVideoPageUrl } from "./draft-serializer";
import type { ActiveSubmodal } from "./use-review-compose";

const SUBJECT_TABS = [
  ["", "全部"],
  ["movie", "影视"],
  ["book", "图书"],
  ["music", "音乐"],
  ["game", "游戏"],
  ["drama", "舞台剧"],
  ["event", "同城活动"],
] as const;

const SUBJECT_TYPE_LABELS: Record<string, string> = {
  book: "图书",
  drama: "舞台剧",
  event: "同城活动",
  game: "游戏",
  movie: "电影",
  music: "音乐",
  tv: "电视剧",
};

const VideoInsertDialog = ({
  onClose,
  onInsert,
}: {
  onClose: () => void;
  onInsert: (url: string) => Promise<void>;
}) => {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = async (event: Event) => {
    event.preventDefault();
    if (busy) {
      return;
    }
    const currentUrl = inputRef.current?.value ?? url;
    const validation = validateVideoPageUrl(currentUrl);
    if (validation) {
      setError(validation);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onInsert(currentUrl.trim());
      setBusy(false);
      onClose();
    } catch (error_) {
      setBusy(false);
      setError(
        error_ instanceof Error
          ? error_.message
          : "错误: INTERNAL SERVER ERROR, 稍后重试"
      );
    }
  };

  return (
    <div class="atv-rc-submodal">
      <div class="atv-rc-submodal-hd">
        <h3>插入视频</h3>
        <button
          aria-label="关闭"
          class="atv-rc-icon-btn"
          onClick={onClose}
          type="button"
        >
          <IconClose size={14} />
        </button>
      </div>
      <form
        onSubmit={(event) => {
          handleSubmit(event);
        }}
      >
        <div class="atv-rc-submodal-bd">
          <input
            aria-label="视频播放页地址"
            class={`atv-rc-field-input${error ? " is-err" : ""}`}
            onInput={(event) => {
              setUrl(event.currentTarget.value);
              setError("");
            }}
            placeholder="请输入视频播放页地址"
            ref={inputRef}
            type="text"
            value={url}
          />
          <p class="atv-rc-submodal-hint">
            目前支持豆瓣话题视频，豆瓣电影预告片，以及腾讯视频、优酷、土豆、搜狐视频等多家网站视频。
          </p>
          {error ? <div class="atv-rc-submodal-err">{error}</div> : null}
        </div>
        <div class="atv-rc-submodal-ft">
          <span class="atv-rc-submodal-hint">将解析为富媒体视频卡片</span>
          <div class="atv-rc-submodal-actions">
            <button
              class="atv-rc-btn-ghost is-compact"
              onClick={onClose}
              type="button"
            >
              取消
            </button>
            <button
              aria-busy={busy}
              class="atv-rc-btn-primary is-compact atv-busy-btn"
              disabled={busy}
              type="submit"
            >
              <BusyButtonContent
                busy={busy}
                busyLabel="正在解析视频"
                tone="current"
              >
                确定
              </BusyButtonContent>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

const SubjectSearchDialog = ({
  onClose,
  onPick,
  onSearch,
}: {
  onClose: () => void;
  onPick: (item: SubjectSuggestItem) => void;
  onSearch: (
    query: string,
    type: string,
    signal: AbortSignal
  ) => Promise<SubjectSuggestItem[]>;
}) => {
  const [tab, setTab] = useState("");
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<SubjectSuggestItem[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading"
  );
  const [errorMsg, setErrorMsg] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    setErrorMsg("");
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const result = await onSearch(query, tab, controller.signal);
          if (!controller.signal.aborted) {
            setItems(result);
            setStatus("ready");
          }
        } catch (error) {
          if (!controller.signal.aborted) {
            setErrorMsg(error instanceof Error ? error.message : "搜索失败");
            setStatus("error");
          }
        }
      })();
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [onSearch, query, tab]);

  return (
    <div class="atv-rc-submodal is-wide">
      <div class="atv-rc-submodal-hd">
        <h3>插入书影音等</h3>
        <button
          aria-label="关闭"
          class="atv-rc-icon-btn"
          onClick={onClose}
          type="button"
        >
          <IconClose size={14} />
        </button>
      </div>
      <div class="atv-rc-submodal-bd">
        <input
          aria-label="搜索书影音条目"
          class="atv-rc-field-input"
          onInput={(event) => setQuery(event.currentTarget.value)}
          placeholder="搜索书名、片名、唱片、游戏、舞台剧、活动或链接..."
          ref={inputRef}
          type="text"
          value={query}
        />
        <div class="atv-rc-subject-tabs" role="tablist">
          {SUBJECT_TABS.map(([key, label]) => (
            <button
              aria-selected={tab === key}
              class={`atv-rc-subject-tab${tab === key ? " is-active" : ""}`}
              key={key}
              onClick={() => setTab(key)}
              role="tab"
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
        <div class="atv-rc-subject-results">
          {status === "loading" ? (
            <output class="atv-rc-subject-loading">
              <LoadingSpinner size="panel" tone="accent" />
              <span class="atv-sr-only">正在搜索书影音条目</span>
            </output>
          ) : null}
          {status === "error" ? (
            <div class="atv-rc-submodal-err">{errorMsg}</div>
          ) : null}
          {status === "ready" && items.length === 0 ? (
            <p class="atv-rc-subject-empty">暂无搜索结果</p>
          ) : null}
          {status === "ready"
            ? items.map((item) => (
                <button
                  class="atv-rc-subject-result-item"
                  key={`${item.type}-${item.id}`}
                  onClick={() => {
                    onPick(item);
                    onClose();
                  }}
                  type="button"
                >
                  <div class={`atv-rc-subject-cover type-${item.type}`}>
                    <SafeImage
                      alt=""
                      fallback={item.title.slice(0, 2)}
                      src={item.cover}
                    />
                  </div>
                  <div class="atv-rc-subject-info">
                    <div class="atv-rc-subject-head">
                      <span class="atv-rc-subject-name">{item.title}</span>
                      <span class="atv-rc-subject-type">
                        {SUBJECT_TYPE_LABELS[item.type] ?? item.type}
                      </span>
                    </div>
                    <div class="atv-rc-subject-summary">{item.summary}</div>
                  </div>
                  <span class="atv-rc-subject-score">
                    {item.rating?.value ? item.rating.value.toFixed(1) : ""}
                  </span>
                </button>
              ))
            : null}
        </div>
      </div>
      <div class="atv-rc-submodal-ft">
        <span class="atv-rc-submodal-hint">点击卡片即插入正文</span>
        <button
          class="atv-rc-btn-ghost is-compact"
          onClick={onClose}
          type="button"
        >
          关闭
        </button>
      </div>
    </div>
  );
};

const LinkInsertDialog = ({
  hasLink,
  initialText,
  initialUrl,
  onApply,
  onClose,
  onUnlink,
}: {
  hasLink: boolean;
  initialText: string;
  initialUrl: string;
  onApply: (text: string, url: string) => void;
  onClose: () => void;
  onUnlink: () => void;
}) => {
  const [text, setText] = useState(initialText);
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const trimmedUrl = url.trim();
  let normalizedHref = "";
  if (trimmedUrl) {
    normalizedHref = /^https?:\/\//iu.test(trimmedUrl)
      ? trimmedUrl
      : `https://${trimmedUrl}`;
  }

  const handleSubmit = (event: Event) => {
    event.preventDefault();
    if (!url.trim()) {
      setError("请填写链接");
      return;
    }
    onApply(text.trim(), normalizedHref);
    onClose();
  };

  return (
    <div class="atv-rc-submodal">
      <div class="atv-rc-submodal-hd">
        <h3>插入链接</h3>
        <button
          aria-label="关闭"
          class="atv-rc-icon-btn"
          onClick={onClose}
          type="button"
        >
          <IconClose size={14} />
        </button>
      </div>
      <form onSubmit={handleSubmit}>
        <div class="atv-rc-submodal-bd">
          <input
            aria-label="链接文字"
            class="atv-rc-field-input"
            onInput={(event) => setText(event.currentTarget.value)}
            placeholder="链接文字（留空则显示网址）"
            type="text"
            value={text}
          />
          <div class="atv-rc-link-row">
            <input
              aria-label="链接地址"
              class={`atv-rc-field-input${error ? " is-err" : ""}`}
              onInput={(event) => {
                setUrl(event.currentTarget.value);
                setError("");
              }}
              placeholder="https://..."
              ref={inputRef}
              type="text"
              value={url}
            />
            {normalizedHref ? (
              <a
                class="atv-rc-banner-btn"
                href={normalizedHref}
                rel="noopener noreferrer"
                target="_blank"
              >
                打开
              </a>
            ) : null}
          </div>
          {error ? <div class="atv-rc-submodal-err">{error}</div> : null}
        </div>
        <div class="atv-rc-submodal-ft">
          {hasLink ? (
            <button
              class="atv-rc-btn-ghost is-compact"
              onClick={() => {
                onUnlink();
                onClose();
              }}
              type="button"
            >
              取消链接
            </button>
          ) : (
            <span />
          )}
          <div class="atv-rc-submodal-actions">
            <button
              class="atv-rc-btn-ghost is-compact"
              onClick={onClose}
              type="button"
            >
              取消
            </button>
            <button class="atv-rc-btn-primary is-compact" type="submit">
              确定
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

const StudioSubmodal = ({
  onApplyLink,
  onClearDraft,
  onClose,
  onConfirmDeleteIntro,
  onInsertSubject,
  onInsertVideo,
  onSearchSubjects,
  onUnlink,
  submodal,
}: {
  onApplyLink: (text: string, url: string) => void;
  onClearDraft: () => void;
  onClose: () => void;
  onConfirmDeleteIntro: () => void;
  onInsertSubject: (item: SubjectSuggestItem) => void;
  onInsertVideo: (url: string) => Promise<void>;
  onSearchSubjects: (
    query: string,
    type: string,
    signal: AbortSignal
  ) => Promise<SubjectSuggestItem[]>;
  onUnlink: () => void;
  submodal: ActiveSubmodal;
}) => {
  if (!submodal) {
    return null;
  }
  return (
    <div
      class="atv-rc-submodal-scrim"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
    >
      {submodal.kind === "video" ? (
        <VideoInsertDialog onClose={onClose} onInsert={onInsertVideo} />
      ) : null}
      {submodal.kind === "subject" ? (
        <SubjectSearchDialog
          onClose={onClose}
          onPick={onInsertSubject}
          onSearch={onSearchSubjects}
        />
      ) : null}
      {submodal.kind === "link" ? (
        <LinkInsertDialog
          hasLink={submodal.hasLink}
          initialText={submodal.initialText}
          initialUrl={submodal.initialUrl}
          onApply={onApplyLink}
          onClose={onClose}
          onUnlink={onUnlink}
        />
      ) : null}
      {submodal.kind === "confirm-intro" ? (
        <div class="atv-rc-submodal is-confirm">
          <div class="atv-rc-submodal-hd">
            <h3>提示</h3>
            <button
              aria-label="关闭"
              class="atv-rc-icon-btn"
              onClick={onClose}
              type="button"
            >
              <IconClose size={14} />
            </button>
          </div>
          <div class="atv-rc-submodal-bd">
            <p class="atv-rc-confirm-text">
              确定删除导语？已输入的导语内容将被清空。
            </p>
          </div>
          <div class="atv-rc-submodal-ft is-end">
            <button
              class="atv-rc-btn-ghost is-compact"
              onClick={onClose}
              type="button"
            >
              取消
            </button>
            <button
              class="atv-rc-btn-danger is-compact"
              onClick={onConfirmDeleteIntro}
              type="button"
            >
              删除
            </button>
          </div>
        </div>
      ) : null}
      {submodal.kind === "confirm-clear" ? (
        <div class="atv-rc-submodal is-confirm">
          <div class="atv-rc-submodal-hd">
            <h3>清空草稿</h3>
            <button
              aria-label="关闭"
              class="atv-rc-icon-btn"
              onClick={onClose}
              type="button"
            >
              <IconClose size={14} />
            </button>
          </div>
          <div class="atv-rc-submodal-bd">
            <p class="atv-rc-confirm-text">
              确定清空当前标题、导语与全部正文内容？
            </p>
          </div>
          <div class="atv-rc-submodal-ft is-end">
            <button
              class="atv-rc-btn-ghost is-compact"
              onClick={onClose}
              type="button"
            >
              取消
            </button>
            <button
              class="atv-rc-btn-danger is-compact"
              onClick={onClearDraft}
              type="button"
            >
              清空
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export { StudioSubmodal, SUBJECT_TYPE_LABELS };
