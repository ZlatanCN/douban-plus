import { useState } from "preact/hooks";

import { IconPlus } from "@/shared/components/common/icons";

import { Picker } from "../presentation/picker";

const presets =
  "电影 音乐 读书 时尚 艺术 人文 建筑 设计 摄影 自然 历史 科学 健康 体育 教育 旅行 居家 美食 宠物 娱乐 趣味 财经 动漫 成长 情感 美女 同性 创意 科技 星座 时事 言论 汽车 自我管理".split(
    " "
  );
const validTag = (tag: string) =>
  /^[\u3400-\u4DB5\u4E00-\u9FCBA-Za-z0-9]+$/u.test(tag) &&
  tag.replaceAll(/[^A-Za-z0-9]/gu, "xx").length <= 8;

type Props = {
  anchor: HTMLButtonElement;
  close: () => void;
  tags: string[];
  change: (tags: string[]) => void;
};
const Categories = ({ anchor, close, tags, change }: Props) => {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const add = () => {
    const names = text
      .split(/[,，]/u)
      .map((t) => t.trim())
      .filter(Boolean);
    if (!names.length || !names.every(validTag)) {
      setError("仅限中文、字母和数字，最多 4 个汉字或 8 个字母、数字");
      return;
    }
    const next = [...new Set([...tags, ...names])];
    if (next.length > 4) {
      setError("最多选择 4 个分类");
      return;
    }
    change(next);
    setText("");
    setError("");
  };
  return (
    <Picker
      anchor={anchor}
      close={close}
      title="选择分类"
      count={`${tags.length} / 4`}
    >
      <div class="atv-interest-modal-tag-field">
        <input
          class="atv-interest-modal-tag-input"
          aria-label="自定义分类"
          placeholder="自定义分类，多个用逗号分隔"
          value={text}
          onInput={(e) => {
            setText(e.currentTarget.value);
            setError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.isComposing) {
              e.preventDefault();
              add();
            }
          }}
        />
        <button
          type="button"
          class="atv-modal-icon-button"
          disabled={!text.trim()}
          aria-label="添加分类"
          onClick={add}
        >
          <IconPlus />
        </button>
      </div>
      {error && <small role="alert">{error}</small>}
      <div class="atv-dl-choices">
        {[...tags.filter((t) => !presets.includes(t)), ...presets].map(
          (tag) => {
            const selected = tags.includes(tag);
            return (
              <button
                type="button"
                key={tag}
                class={`atv-interest-modal-tag-suggestion ${selected ? "is-selected" : ""}`}
                aria-pressed={selected}
                disabled={tags.length === 4 && !selected}
                onClick={() => {
                  setError("");
                  change(
                    selected ? tags.filter((t) => t !== tag) : [...tags, tag]
                  );
                }}
              >
                {tag}
              </button>
            );
          }
        )}
      </div>
    </Picker>
  );
};
export { Categories };
