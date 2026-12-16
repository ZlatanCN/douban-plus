import { useState } from "preact/hooks";

import { IconClose } from "@/shared/components/common/icons";
import { BusyButtonContent } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";

import type {
  ReviewComposeBlock,
  ReviewComposeDocument,
  ReviewComposeSession,
} from "./domain";
import { IconRefresh, IconStar } from "./studio-icons";
import { STAR_VERDICTS } from "./use-review-compose";

const StarRatingControl = ({
  onToggle,
  prefix,
  rating,
}: {
  onToggle: (star: number) => void;
  prefix: string;
  rating: number;
}) => (
  <fieldset
    aria-label="评分（点击选中，再点已选星级取消）"
    class="atv-rc-star-group"
  >
    {[1, 2, 3, 4, 5].map((star) => {
      const lit = star <= rating;
      const isCurrent = star === rating;
      const verdict = STAR_VERDICTS[star] ?? "";
      const tip = isCurrent ? `${verdict}（再次点击取消）` : verdict;
      return (
        <button
          aria-label={`${star}星 ${tip}`}
          aria-pressed={isCurrent}
          class={`atv-rc-star-btn${lit ? " is-lit" : ""}`}
          data-star={star}
          data-star-prefix={prefix}
          key={star}
          onClick={() => onToggle(star)}
          title={tip}
          type="button"
        >
          <IconStar filled={lit} />
        </button>
      );
    })}
    <span class={`atv-rc-verdict${rating ? "" : " is-empty"}`}>
      {rating ? STAR_VERDICTS[rating] : "未评分"}
    </span>
  </fieldset>
);

const OriginalStatement = ({ review = false }: { review?: boolean }) => (
  <div class="atv-rc-statement-drawer">
    <p>
      {review
        ? "《豆瓣原创评论声明》是豆瓣用户对其独立完成创作的针对书籍、电影、音乐等进行评论的文字作品（不包括改编、翻译、注释、整理、汇编他人已有作品而产生的新作品，以及大量摘抄引用被评论的书籍原文、影视台词、唱片歌词等的评论）的声明。豆瓣用户在发起原创声明后，其作品会被标识为豆瓣原创评论。"
        : "《豆瓣原创声明》是豆瓣用户对其独立完成创作的作品（不包括改编、翻译、注释、整理、汇编他人已有作品而产生的新作品等）的声明。豆瓣用户在发起原创声明后，其作品会被标识为豆瓣原创作品。"}
    </p>
    <p>
      豆瓣不允许用户发布如下内容并进行原创声明：
      <br />
      1. 抄袭、剽窃、歪曲、篡改他人作品的内容；
      <br />
      2. 色情、激进时政、意识形态、暴力、不实信息等方面的内容；
      <br />
      3.
      违反法律法规、侵犯第三方合法权益，及违反《豆瓣使用协议》《豆瓣社区指导原则》等的内容；
      <br />
      4. 其他豆瓣认为不适宜公开发布的内容。
    </p>
    <p>
      针对违反{review ? "《豆瓣原创评论声明》" : "《豆瓣原创声明》"}
      的用户，根据情节严重程度，豆瓣有权予以处罚。处罚方式包括取消原创声明资格、禁言3天至30天等。
    </p>
  </div>
);
const SettingsPopover = ({
  captchaImage,
  captchaInput,
  captchaRequired,
  doc,
  noun,
  onCaptchaInputChange,
  onClose,
  onPublish,
  onRefreshCaptcha,
  onStarToggle,
  onUpdateDoc,
  open,
  publishLabel,
  session,
  submitting = false,
}: {
  captchaImage: string;
  captchaInput: string;
  captchaRequired: boolean;
  doc: ReviewComposeDocument;
  noun: string;
  onCaptchaInputChange: (val: string) => void;
  onClose: () => void;
  onPublish: () => void;
  onRefreshCaptcha: () => void;
  onStarToggle: (star: number) => void;
  onUpdateDoc: (patch: Partial<ReviewComposeDocument>) => void;
  open: boolean;
  publishLabel: string;
  session: ReviewComposeSession;
  submitting?: boolean;
}) => {
  const [statementOpen, setStatementOpen] = useState(false);

  if (!open) {
    return null;
  }

  return (
    <section
      aria-label="评论设置"
      class="atv-rc-popover atv-rc-settings-popover"
    >
      <div class="atv-rc-popover-head">
        <h3 class="atv-rc-popover-title">评论设置</h3>
        <button
          aria-label="收起设置"
          class="atv-rc-icon-btn"
          onClick={onClose}
          type="button"
        >
          <IconClose size={14} />
        </button>
      </div>

      {session.subject.isReleased ? (
        <div class="atv-rc-setting-row">
          <span class="atv-rc-setting-kicker">
            评价 {session.subject.title}
          </span>
          <StarRatingControl
            onToggle={onStarToggle}
            prefix="popover"
            rating={doc.rating}
          />
        </div>
      ) : null}

      <div class="atv-rc-setting-row">
        <span class="atv-rc-setting-kicker">剧透提示</span>
        <label class="atv-rc-check-row">
          <input
            checked={doc.spoiler}
            onChange={(event) =>
              onUpdateDoc({ spoiler: event.currentTarget.checked })
            }
            type="checkbox"
          />
          <span>{session.spoilerLabel}（发布后自动添加剧透警示）</span>
        </label>
      </div>

      <div class="atv-rc-setting-row">
        <span class="atv-rc-setting-kicker">版权声明</span>
        <label class="atv-rc-check-row">
          <input
            checked={doc.original}
            onChange={(event) =>
              onUpdateDoc({ original: event.currentTarget.checked })
            }
            type="checkbox"
          />
          <span>
            这是我的原创内容，我已阅读并同意{" "}
            <button
              class="atv-rc-inline-link-btn"
              onClick={() => setStatementOpen((prev) => !prev)}
              type="button"
            >
              《豆瓣原创评论声明》
            </button>
          </span>
        </label>
        {statementOpen ? <OriginalStatement review /> : null}
      </div>

      <div class="atv-rc-setting-row">
        <span class="atv-rc-setting-kicker">内容说明</span>
        <label class="atv-rc-check-row">
          <input
            checked={doc.aiGenerated}
            onChange={(event) =>
              onUpdateDoc({ aiGenerated: event.currentTarget.checked })
            }
            type="checkbox"
          />
          <span>包含人工智能生成内容</span>
        </label>
      </div>

      {session.canDonate ? (
        <div class="atv-rc-setting-row">
          <span class="atv-rc-setting-kicker">赞赏设置</span>
          <label class="atv-rc-check-row">
            <input
              checked={doc.donate}
              onChange={(event) =>
                onUpdateDoc({ donate: event.currentTarget.checked })
              }
              type="checkbox"
            />
            <span>接受读者赞赏</span>
          </label>
        </div>
      ) : null}

      {captchaRequired ? (
        <div class="atv-rc-captcha-box">
          <span class="atv-rc-setting-kicker atv-rc-captcha-kicker">
            安全验证
          </span>
          <div class="atv-rc-captcha-row">
            {captchaImage ? (
              <SafeImage
                alt="安全验证码"
                className="atv-rc-captcha-img"
                fallback={
                  <span class="atv-rc-captcha-placeholder" aria-hidden="true" />
                }
                loading="eager"
                src={captchaImage}
              />
            ) : (
              <span class="atv-rc-captcha-placeholder" aria-hidden="true" />
            )}
            <input
              aria-label="输入安全验证码"
              class="atv-rc-field-input"
              id="atv-review-captcha-input"
              maxLength={8}
              onInput={(event) =>
                onCaptchaInputChange(event.currentTarget.value)
              }
              placeholder="输入验证码"
              type="text"
              value={captchaInput}
            />
            <button
              aria-label="刷新验证码"
              class="atv-rc-icon-btn is-surface"
              onClick={onRefreshCaptcha}
              title="换一张"
              type="button"
            >
              <IconRefresh />
            </button>
          </div>
        </div>
      ) : null}

      <div class="atv-rc-settings-footer">
        <span class="atv-rc-settings-saved-note">全部设置随草稿自动保存</span>
        <button
          aria-busy={submitting}
          class="atv-rc-btn-primary is-compact atv-busy-btn"
          disabled={submitting}
          onClick={onPublish}
          type="button"
        >
          <BusyButtonContent
            busy={submitting}
            busyLabel={`正在提交${noun}`}
            tone="current"
          >
            {publishLabel}
          </BusyButtonContent>
        </button>
      </div>
    </section>
  );
};

const ShortcutsPopover = ({
  onClose,
  open,
}: {
  onClose: () => void;
  open: boolean;
}) => {
  if (!open) {
    return null;
  }
  const rows = [
    ["空行呼出快捷插入菜单", "/"],
    ["一 / 二 / 三级标题", "## / ### / #### + 空格"],
    ["切换引用块", "> + 空格"],
    ["插入分隔线", "--- + ↵"],
    ["划词加粗 / 链接", "⌘B / ⌘K"],
    ["段内软换行", "Shift + ↵"],
    ["撤销 / 重做", "⌘Z / ⌘⇧Z"],
    ["直接粘贴或拖入截图", "⌘V / Drag"],
  ] as const;
  return (
    <section
      aria-label="码字快捷键"
      class="atv-rc-popover atv-rc-shortcuts-popover"
    >
      <div class="atv-rc-popover-head">
        <h3 class="atv-rc-popover-title">免切鼠标 · 码字捷径</h3>
        <button
          aria-label="关闭快捷键说明"
          class="atv-rc-icon-btn"
          onClick={onClose}
          type="button"
        >
          <IconClose size={14} />
        </button>
      </div>
      {rows.map(([label, key]) => (
        <div class="atv-rc-shortcut-row" key={label}>
          <span>{label}</span>
          <span class="atv-rc-kbd">{key}</span>
        </div>
      ))}
    </section>
  );
};

const WordStatsPopover = ({
  blocks,
  charCount,
  open,
  paragraphCount,
  review = true,
}: {
  review?: boolean;
  blocks: readonly ReviewComposeBlock[];
  charCount: number;
  open: boolean;
  paragraphCount: number;
}) => {
  if (!open) {
    return null;
  }
  const minutes = Math.max(1, Math.ceil(charCount / 350));
  const images = blocks.filter((b) => b.type === "image").length;
  const videos = blocks.filter((b) => b.type === "video").length;
  const subjects = blocks.filter((b) => b.type === "subject").length;
  return (
    <section
      aria-label="写作进度与阅读节奏"
      class="atv-rc-popover atv-rc-word-popover"
    >
      <div class="atv-rc-setting-kicker">写作进度与阅读节奏</div>
      <div class="atv-rc-word-stat-big">
        <strong>{charCount} 字</strong>
        <span>预计 {minutes} 分钟读完</span>
      </div>
      {review && (
        <p class="atv-rc-submodal-hint">
          {charCount >= 140
            ? "已达到豆瓣长评 140 字发布标准"
            : `距离 140 字发布标准还差 ${140 - charCount} 字`}
        </p>
      )}
      <div class="atv-rc-word-stat-grid">
        <div class="atv-rc-word-stat-cell">
          <strong>{paragraphCount}</strong>
          <span>段落</span>
        </div>
        <div class="atv-rc-word-stat-cell">
          <strong>{images}</strong>
          <span>图片</span>
        </div>
        <div class="atv-rc-word-stat-cell">
          <strong>{videos}</strong>
          <span>视频</span>
        </div>
        <div class="atv-rc-word-stat-cell">
          <strong>{subjects}</strong>
          <span>书影音</span>
        </div>
      </div>
    </section>
  );
};

export {
  OriginalStatement,
  SettingsPopover,
  ShortcutsPopover,
  StarRatingControl,
  WordStatsPopover,
};
