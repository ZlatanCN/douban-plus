type VisibilityAndPublishingProps = {
  disabled: boolean;
  isPrivate: boolean;
  onChange: (value: { isPrivate: boolean; shareToBroadcast: boolean }) => void;
  shareToBroadcast: boolean;
};

const VisibilityAndPublishing = ({
  disabled,
  isPrivate,
  onChange,
  shareToBroadcast,
}: VisibilityAndPublishingProps) => (
  <fieldset class="atv-interest-modal-visibility">
    <legend class="atv-interest-modal-field-header">谁可以看到</legend>
    <div class="atv-interest-modal-visibility-cards">
      <button
        aria-pressed={!isPrivate}
        class={`atv-interest-modal-visibility-card${isPrivate ? "" : " is-active"}`}
        data-vis="public"
        disabled={disabled}
        onClick={() => onChange({ isPrivate: false, shareToBroadcast })}
        type="button"
      >
        <strong>
          <svg
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            viewBox="0 0 24 24"
          >
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c3.5 4 3.5 14 0 18M12 3c-3.5 4-3.5 14 0 18" />
          </svg>
          公开
        </strong>
        <small>出现在我的主页</small>
      </button>
      <button
        aria-pressed={isPrivate}
        class={`atv-interest-modal-visibility-card${isPrivate ? " is-active" : ""}`}
        data-vis="private"
        disabled={disabled}
        onClick={() => onChange({ isPrivate: true, shareToBroadcast: false })}
        type="button"
      >
        <strong>
          <svg
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            stroke-width="1.5"
            viewBox="0 0 24 24"
          >
            <rect height="9.5" rx="2" width="14" x="5" y="10.5" />
            <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
          </svg>
          仅自己
        </strong>
        <small>不公开这条标记</small>
      </button>
    </div>
    {isPrivate ? null : (
      <label class="atv-interest-modal-switch">
        <span>同步发布到豆瓣动态</span>
        <input
          aria-checked={shareToBroadcast}
          checked={shareToBroadcast}
          disabled={disabled}
          onChange={(event) =>
            onChange({
              isPrivate: false,
              shareToBroadcast: event.currentTarget.checked,
            })
          }
          role="switch"
          type="checkbox"
        />
        <i aria-hidden="true" class="atv-interest-modal-switch-track" />
      </label>
    )}
  </fieldset>
);

export { VisibilityAndPublishing };
