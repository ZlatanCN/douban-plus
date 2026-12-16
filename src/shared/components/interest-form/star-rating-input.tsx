import { useRef } from "preact/hooks";

type StarRatingInputProps = {
  disabled?: boolean;
  onChange: (rating: number) => void;
  rating: number;
};

const STAR_PATH =
  "M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95z";
const RATING_WORDS = ["很差", "较差", "还行", "推荐", "力荐"];

const StarRatingInput = ({
  disabled = false,
  onChange,
  rating,
}: StarRatingInputProps) => {
  const firstStarRef = useRef<HTMLButtonElement>(null);
  const ratingWord = RATING_WORDS[rating - 1];

  return (
    <fieldset aria-label="我的评分（可选）" class="atv-interest-modal-rating">
      <div class="atv-interest-modal-field-header">
        <span>我的评分</span>
        {rating ? (
          <button
            class="atv-interest-modal-rating-clear"
            disabled={disabled}
            onClick={() => {
              onChange(0);
              firstStarRef.current?.focus({ preventScroll: true });
            }}
            type="button"
          >
            清除评分
          </button>
        ) : (
          <span>可选</span>
        )}
      </div>
      <div aria-label="评分（可选）" class="atv-interest-modal-stars">
        {RATING_WORDS.map((word, index) => {
          const value = index + 1;
          const full = value <= rating;
          const selected = value === rating;
          return (
            <button
              aria-label={`设为 ${value} 星评分`}
              aria-pressed={selected}
              class={`atv-interest-modal-star${full ? " is-full" : ""}`}
              disabled={disabled}
              key={word}
              onClick={() => onChange(selected ? 0 : value)}
              ref={index === 0 ? firstStarRef : null}
              type="button"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24">
                <path
                  d={STAR_PATH}
                  fill={full ? "currentColor" : "none"}
                  stroke="currentColor"
                  stroke-linejoin="round"
                  stroke-width={full ? 0 : 1.2}
                />
              </svg>
            </button>
          );
        })}
        <span
          class={`atv-interest-modal-rating-word${ratingWord ? " is-visible" : ""}`}
        >
          {ratingWord}
        </span>
      </div>
    </fieldset>
  );
};

export { StarRatingInput };
