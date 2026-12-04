import { useId } from "preact/hooks";

type Choice = { description?: string; label: string; value: string };

const SettingsChoices = ({
  label,
  value,
  options,
  onChange,
  mode,
  disabled = false,
}: {
  label: string;
  value: string | undefined;
  options: Choice[];
  onChange: (value: string) => void;
  mode: "segment" | "visibility" | "caution" | "card";
  disabled?: boolean;
}) => {
  const name = useId();
  const card = mode === "card";
  return (
    <div
      aria-disabled={disabled || undefined}
      aria-label={label}
      class={`atv-preferences-choices${card ? " atv-preferences-card" : " atv-preferences-segments"}`}
      role="radiogroup"
    >
      {options.map((option) => (
        <label
          class={
            card ? "atv-preferences-option-card" : "atv-preferences-option"
          }
          key={option.value}
        >
          <input
            aria-label={option.label}
            checked={value === option.value}
            class="atv-preferences-choice-input"
            disabled={disabled}
            name={name}
            onChange={() => onChange(option.value)}
            type="radio"
          />
          <span
            class={
              card
                ? "atv-preferences-option-copy"
                : `atv-preferences-option-label${mode === "caution" ? " is-caution" : ""}${mode === "visibility" && option.value === "2" ? " is-accent" : ""}`
            }
          >
            {card ? (
              <span class="atv-preferences-label">{option.label}</span>
            ) : (
              option.label
            )}
            {option.description ? (
              <span class="atv-preferences-description">
                {option.description}
              </span>
            ) : null}
          </span>
        </label>
      ))}
    </div>
  );
};

export { SettingsChoices };
