import { BusyButtonContent } from "@/shared/components/common/loading-spinner";

import type {
  PhotoFavoriteAction,
  PhotoRecommendationForm as PhotoRecommendationFormData,
} from "./types";

type PhotoSocialActionsProps = {
  favoriteAction: PhotoFavoriteAction | null;
  favoritePending: boolean;
  message: string;
  onFavorite: () => void;
  onToggleRecommendation: () => void;
  recommendationForm: PhotoRecommendationFormData | null;
  recommendationOpen: boolean;
};

type PhotoRecommendationComposerProps = {
  draft: string;
  form: PhotoRecommendationFormData;
  isSubmitting: boolean;
  message: string;
  onCancel: () => void;
  onDraftChange: (value: string) => void;
  onSubmit: (content: string, syncToBroadcast: boolean) => Promise<void>;
  onSyncToBroadcastChange: (checked: boolean) => void;
  syncToBroadcast: boolean;
};

const numberFormatter = new Intl.NumberFormat("zh-CN");

const FavoriteIcon = ({ filled }: { filled: boolean }) => (
  <svg
    aria-hidden="true"
    fill={filled ? "currentColor" : "none"}
    height="16"
    viewBox="0 0 16 16"
    width="16"
  >
    <path
      d="M8 13.2 2.6 8.1a3.2 3.2 0 0 1 4.6-4.4L8 4.5l.8-.8a3.2 3.2 0 0 1 4.6 4.4L8 13.2Z"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="1.5"
    />
  </svg>
);

const RecommendationIcon = () => (
  <svg
    aria-hidden="true"
    fill="none"
    height="16"
    viewBox="0 0 16 16"
    width="16"
  >
    <path
      d="M8 10.5V2m0 0L4.8 5.2M8 2l3.2 3.2M3 8.5v4.8h10V8.5"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="1.5"
    />
  </svg>
);

const PhotoSocialActions = ({
  favoriteAction,
  favoritePending,
  message,
  onFavorite,
  onToggleRecommendation,
  recommendationForm,
  recommendationOpen,
}: PhotoSocialActionsProps) => {
  if (!favoriteAction && !recommendationForm) {
    return null;
  }

  return (
    <div class="atv-photo-social-actions">
      {favoriteAction ? (
        <button
          aria-label={`喜欢这张照片，${numberFormatter.format(favoriteAction.count)}人`}
          aria-pressed={favoriteAction.isLiked}
          class={`atv-social-action${favoriteAction.isLiked ? " is-liked" : ""}`}
          disabled={favoritePending}
          onClick={onFavorite}
          title={favoriteAction.isLiked ? "取消喜欢" : "喜欢这张照片"}
          type="button"
        >
          <FavoriteIcon filled={favoriteAction.isLiked} />
          <span class="atv-social-action-count">
            {numberFormatter.format(favoriteAction.count)}
          </span>
        </button>
      ) : null}
      {recommendationForm ? (
        <button
          aria-label={`推荐这张照片，${numberFormatter.format(recommendationForm.count)}人`}
          aria-expanded={recommendationOpen}
          class={`atv-social-action${recommendationOpen ? " is-open" : ""}`}
          onClick={onToggleRecommendation}
          title="推荐这张照片"
          type="button"
        >
          <RecommendationIcon />
          <span class="atv-social-action-count">
            {numberFormatter.format(recommendationForm.count)}
          </span>
        </button>
      ) : null}
      {message ? (
        <output aria-live="polite" class="atv-photo-social-message">
          {message}
        </output>
      ) : null}
    </div>
  );
};

const PhotoRecommendationComposer = ({
  draft,
  form,
  isSubmitting,
  message,
  onCancel,
  onDraftChange,
  onSubmit,
  onSyncToBroadcastChange,
  syncToBroadcast,
}: PhotoRecommendationComposerProps) => {
  const remaining = Math.max(0, form.maxLength - draft.length);

  return (
    <form
      aria-label="推荐图片"
      class="atv-photo-recommendation-composer"
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit(draft, syncToBroadcast);
      }}
    >
      <label class="atv-sr-only" htmlFor="atv-photo-recommendation-draft">
        写下推荐语
      </label>
      <textarea
        disabled={isSubmitting}
        id="atv-photo-recommendation-draft"
        maxLength={form.maxLength}
        onInput={(event) => onDraftChange(event.currentTarget.value)}
        placeholder="写下推荐这张照片的理由…"
        rows={3}
        value={draft}
      />
      <div class="atv-photo-recommendation-footer">
        <label class="atv-photo-recommendation-broadcast">
          <input
            checked={syncToBroadcast}
            disabled={isSubmitting}
            onChange={(event) =>
              onSyncToBroadcastChange(event.currentTarget.checked)
            }
            type="checkbox"
          />
          豆瓣广播
        </label>
        <span class="atv-photo-recommendation-count">
          还可输入 {remaining} 字
        </span>
        <div class="atv-photo-recommendation-buttons">
          <button disabled={isSubmitting} onClick={onCancel} type="button">
            取消
          </button>
          <button
            aria-busy={isSubmitting}
            class="atv-busy-btn"
            disabled={isSubmitting}
            type="submit"
          >
            <BusyButtonContent busy={isSubmitting} busyLabel="正在推荐图片">
              推荐
            </BusyButtonContent>
          </button>
        </div>
      </div>
      {message ? (
        <output aria-live="polite" class="atv-photo-social-message is-error">
          {message}
        </output>
      ) : null}
    </form>
  );
};

export { PhotoRecommendationComposer, PhotoSocialActions };
