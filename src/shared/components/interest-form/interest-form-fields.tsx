import type { CSSProperties, JSX } from "preact";

import { StarRatingInput } from "./star-rating-input";
import { InterestTagEditor } from "./tag-editor";
import type {
  InterestFormSource,
  InterestFormState,
  InterestState,
} from "./types";
import { VisibilityAndPublishing } from "./visibility-and-publishing";

type InterestFormFieldsProps = {
  disabled: boolean;
  form: InterestFormState;
  onFormChange: (patch: Partial<InterestFormState>) => void;
  onRetry?: () => void;
  onTagDraftChange: (value: string) => void;
  onTagsChange: (update: (tags: string[]) => string[]) => void;
  source: InterestFormSource;
  state: InterestState;
  tagDraft: string;
};

const statusEntries = (
  hasWatching: boolean,
  currentStatus?: InterestFormState["status"]
): { label: string; value: InterestFormState["status"] }[] => [
  { label: "想看", value: "wish" },
  ...(hasWatching || currentStatus === "do"
    ? [{ label: "在看", value: "do" as const }]
    : []),
  { label: "看过", value: "collect" },
];

const STATUS_ICON_PATHS = {
  collect: "M5 12.6l4.6 4.6L19 7.2",
  do: "M8.4 5.6 18 12l-9.6 6.4z",
  wish: "M6.5 3.6h11a1 1 0 0 1 1 1v15.6l-6.5-3.9-6.5 3.9V4.6a1 1 0 0 1 1-1z",
};

const InterestFormSkeleton = () => (
  <output
    aria-label="正在读取完整标记"
    aria-live="polite"
    class="atv-interest-modal-tag-skeleton"
  >
    <span aria-hidden="true" class="atv-skeleton-block" />
    <span aria-hidden="true" class="atv-skeleton-block" />
    <span aria-hidden="true" class="atv-skeleton-block" />
  </output>
);

const InterestFormFields = ({
  disabled,
  form,
  onFormChange,
  onRetry,
  onTagDraftChange,
  onTagsChange,
  source,
  state,
  tagDraft,
}: InterestFormFieldsProps) => {
  const statuses = statusEntries(state.hasWatching, form.status);
  const activeStatusIndex = statuses.findIndex(
    (entry) => entry.value === form.status
  );
  const remainingCommentLength = 350 - form.comment.length;
  let commentCountClass = "atv-interest-modal-comment-count";
  if (remainingCommentLength <= 0) {
    commentCountClass += " is-limit";
  } else if (remainingCommentLength <= 50) {
    commentCountClass += " is-warning";
  }

  let tagField: JSX.Element;
  if (source.kind === "loading") {
    tagField = <InterestFormSkeleton />;
  } else if (source.kind === "error") {
    tagField = (
      <div class="atv-interest-modal-source-error" role="alert">
        <span>{source.message}</span>
        {onRetry ? (
          <button onClick={onRetry} type="button">
            重试
          </button>
        ) : null}
      </div>
    );
  } else {
    tagField = (
      <InterestTagEditor
        disabled={disabled}
        draft={tagDraft}
        myTags={source.snapshot.myTags}
        onChange={onTagsChange}
        onDraftChange={onTagDraftChange}
        popularTags={source.snapshot.popularTags}
        tags={form.tags}
      />
    );
  }

  return (
    <>
      <fieldset
        aria-label="标记状态"
        class="atv-interest-modal-status"
        style={
          {
            "--atv-interest-status-count": statuses.length,
            "--atv-interest-status-index": activeStatusIndex,
          } as CSSProperties
        }
      >
        <div aria-hidden="true" class="atv-interest-modal-status-thumb" />
        {statuses.map((entry) => (
          <button
            aria-pressed={entry.value === form.status}
            class={`atv-interest-modal-status-btn${entry.value === form.status ? " is-active" : ""}`}
            data-status={entry.value}
            disabled={disabled}
            key={entry.value}
            onClick={() => onFormChange({ status: entry.value })}
            type="button"
          >
            <svg
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              stroke-width="1.6"
              viewBox="0 0 24 24"
            >
              <path
                d={STATUS_ICON_PATHS[entry.value]}
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>
            {entry.label}
          </button>
        ))}
      </fieldset>
      {form.status === "collect" ? (
        <StarRatingInput
          disabled={disabled}
          onChange={(rating) => onFormChange({ rating })}
          rating={form.rating}
        />
      ) : null}
      <section
        aria-labelledby="atv-interest-modal-tags-label"
        class="atv-interest-modal-tags"
      >
        <div class="atv-interest-modal-field-header">
          <span id="atv-interest-modal-tags-label">标签</span>
          <span>空格分隔</span>
        </div>
        {tagField}
      </section>
      <section class="atv-interest-modal-comment-block">
        <div class="atv-interest-modal-field-header">
          <label htmlFor="atv-interest-modal-comment">短评</label>
          <span
            class={commentCountClass}
          >{`还可输入 ${remainingCommentLength} 字`}</span>
        </div>
        <textarea
          class="atv-interest-modal-comment"
          disabled={disabled}
          id="atv-interest-modal-comment"
          maxLength={350}
          onInput={(event) =>
            onFormChange({ comment: event.currentTarget.value })
          }
          placeholder="写一句此刻的想法…"
          rows={3}
          value={form.comment}
        />
      </section>
      <VisibilityAndPublishing
        disabled={disabled}
        isPrivate={form.isPrivate}
        onChange={onFormChange}
        pending={source.kind !== "ready"}
        shareToBroadcast={form.shareToBroadcast}
      />
    </>
  );
};

export { InterestFormFields, statusEntries };
