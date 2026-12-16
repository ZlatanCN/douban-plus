import type { JSX } from "preact";
import { useId } from "preact/hooks";

type VisibilityAndPublishingProps = {
  disabled: boolean;
  isPrivate: boolean;
  onChange: (value: { isPrivate: boolean; shareToBroadcast: boolean }) => void;
  pending?: boolean;
  shareToBroadcast: boolean;
};

const PublishingSkeleton = () => (
  <div aria-hidden="true" class="atv-interest-modal-switch">
    <span class="atv-skeleton-block atv-interest-modal-switch-text-skeleton" />
    <span class="atv-skeleton-block atv-interest-modal-switch-track-skeleton" />
  </div>
);

const PublishingControl = ({
  disabled,
  onChange,
  shareToBroadcast,
}: Pick<
  VisibilityAndPublishingProps,
  "disabled" | "onChange" | "shareToBroadcast"
>) => (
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
);

const VisibilityAndPublishing = ({
  disabled,
  isPrivate,
  onChange,
  pending = false,
  shareToBroadcast,
}: VisibilityAndPublishingProps) => {
  const name = useId();
  let publishing: JSX.Element | null = null;
  if (!isPrivate) {
    publishing = pending ? (
      <PublishingSkeleton />
    ) : (
      <PublishingControl
        disabled={disabled}
        onChange={onChange}
        shareToBroadcast={shareToBroadcast}
      />
    );
  }
  return (
    <fieldset class="atv-interest-modal-visibility">
      <legend class="atv-interest-modal-field-header">谁可以看到</legend>
      <div class="atv-interest-modal-visibility-cards">
        <label class="atv-interest-modal-visibility-card">
          <input
            class="atv-sr-only"
            checked={!isPrivate}
            data-vis="public"
            disabled={disabled}
            name={name}
            onChange={() => onChange({ isPrivate: false, shareToBroadcast })}
            type="radio"
          />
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
        </label>
        <label class="atv-interest-modal-visibility-card">
          <input
            class="atv-sr-only"
            checked={isPrivate}
            data-vis="private"
            disabled={disabled}
            name={name}
            onChange={() =>
              onChange({ isPrivate: true, shareToBroadcast: false })
            }
            type="radio"
          />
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
        </label>
      </div>
      {publishing}
    </fieldset>
  );
};

export { VisibilityAndPublishing };
