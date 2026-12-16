import type { TargetedFocusEvent, TargetedKeyboardEvent } from "preact";
import { useRef, useState } from "preact/hooks";

import { normalizeInterestTags } from "./normalize-tags";

type InterestTagEditorProps = {
  disabled: boolean;
  draft: string;
  myTags: string[];
  onChange: (update: (tags: string[]) => string[]) => void;
  onDraftChange: (value: string) => void;
  popularTags: string[];
  tags: string[];
};

const TagSuggestionGroup = ({
  disabled,
  label,
  onBlur,
  onToggle,
  tags,
  value,
}: {
  disabled: boolean;
  label: string;
  onBlur: (event: TargetedFocusEvent<HTMLButtonElement>) => void;
  onToggle: (tag: string) => void;
  tags: string[];
  value: string[];
}) => (
  <div class="atv-interest-modal-suggest-row">
    <span>{label}</span>
    <div>
      {tags.map((tag) => (
        <button
          aria-pressed={value.includes(tag)}
          class={`atv-interest-modal-tag-suggestion${value.includes(tag) ? " is-selected" : ""}`}
          data-tag={tag}
          disabled={disabled}
          key={tag}
          onBlur={onBlur}
          onClick={() => onToggle(tag)}
          onMouseDown={(event) => event.preventDefault()}
          type="button"
        >
          {tag}
        </button>
      ))}
    </div>
  </div>
);

const InterestTagEditor = ({
  disabled,
  draft,
  myTags,
  onChange,
  onDraftChange,
  popularTags,
  tags,
}: InterestTagEditorProps) => {
  const editorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [isSuggestionTrayOpen, setIsSuggestionTrayOpen] = useState(false);
  const currentDraft = (): string => inputRef.current?.value ?? draft;
  const commitDraft = (): void => {
    const pendingDraft = currentDraft();
    onChange((currentTags) =>
      normalizeInterestTags([...currentTags, pendingDraft])
    );
    onDraftChange("");
  };
  const toggleTag = (tag: string): void => {
    const pendingDraft = currentDraft();
    onChange((currentTags) => {
      const committedTags = normalizeInterestTags([
        ...currentTags,
        pendingDraft,
      ]);
      return committedTags.includes(tag)
        ? committedTags.filter((current) => current !== tag)
        : [...committedTags, tag];
    });
    onDraftChange("");
  };
  const focusInput = (): void => {
    const input = inputRef.current;
    if (input) {
      input.focus({ preventScroll: true });
      input.setSelectionRange(input.value.length, input.value.length);
    }
  };
  const toggleSuggestion = (tag: string): void => {
    toggleTag(tag);
    focusInput();
  };
  const onKeyDown = (event: TargetedKeyboardEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    if (
      event.key === "Backspace" &&
      !event.isComposing &&
      input.value === "" &&
      input.selectionStart === 0 &&
      input.selectionEnd === 0 &&
      tags.length
    ) {
      event.preventDefault();
      onChange((currentTags) => currentTags.slice(0, -1));
      return;
    }
    if (event.key !== " " && event.key !== "Enter") {
      return;
    }
    event.preventDefault();
    commitDraft();
  };
  const closeSuggestionTrayOnExit = (relatedTarget: EventTarget | null) => {
    const NodeConstructor = editorRef.current?.ownerDocument.defaultView?.Node;
    if (
      !NodeConstructor ||
      !(relatedTarget instanceof NodeConstructor) ||
      !editorRef.current?.contains(relatedTarget)
    ) {
      setIsSuggestionTrayOpen(false);
    }
  };
  const onInputBlur = (event: TargetedFocusEvent<HTMLInputElement>) => {
    commitDraft();
    closeSuggestionTrayOnExit(event.relatedTarget);
  };
  const onTagBlur = (event: TargetedFocusEvent<HTMLButtonElement>) => {
    closeSuggestionTrayOnExit(event.relatedTarget);
  };

  return (
    <div ref={editorRef}>
      <div class="atv-interest-modal-tag-field">
        {tags.map((tag) => (
          <button
            aria-label={`移除标签：${tag}`}
            class="atv-interest-modal-tag is-current"
            disabled={disabled}
            key={tag}
            onBlur={onTagBlur}
            onClick={(event) => {
              const button = event.currentTarget;
              const { activeElement } = button.ownerDocument;
              toggleTag(tag);
              if (
                activeElement === inputRef.current ||
                activeElement === button
              ) {
                focusInput();
              }
            }}
            onMouseDown={(event) => event.preventDefault()}
            type="button"
          >
            {tag}
            <i aria-hidden="true">×</i>
          </button>
        ))}
        <input
          aria-label="输入标签"
          class="atv-interest-modal-tag-input"
          disabled={disabled}
          onBlur={onInputBlur}
          onFocus={() => setIsSuggestionTrayOpen(true)}
          onInput={(event) => onDraftChange(event.currentTarget.value)}
          onKeyDown={onKeyDown}
          placeholder={tags.length ? "添加标签" : "输入标签"}
          ref={inputRef}
          value={draft}
        />
      </div>
      {isSuggestionTrayOpen && (myTags.length > 0 || popularTags.length > 0) ? (
        <div class="atv-interest-modal-suggest">
          {myTags.length > 0 ? (
            <TagSuggestionGroup
              disabled={disabled}
              label="我的"
              onBlur={onTagBlur}
              onToggle={toggleSuggestion}
              tags={myTags}
              value={tags}
            />
          ) : null}
          {popularTags.length > 0 ? (
            <TagSuggestionGroup
              disabled={disabled}
              label="热门"
              onBlur={onTagBlur}
              onToggle={toggleSuggestion}
              tags={popularTags}
              value={tags}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

export { InterestTagEditor };
