import { useState } from "preact/hooks";

import { IconFilmPlaceholder } from "@/shared/components/common/icons";

import type { SearchPreview } from "./search-preview";
import type { SearchSuggestion } from "./search-suggestions-api";

type SearchSuggestionRowProps = {
  active: boolean;
  index: number;
  onActivate: (index: number) => void;
  onOpen: (suggestion: SearchSuggestion) => void;
  preview: SearchPreview | null | undefined;
  suggestion: SearchSuggestion;
};

const identityText = (suggestion: SearchSuggestion): string => {
  if (suggestion.kind === "celebrity") {
    return "影人";
  }
  return [
    "影视",
    suggestion.year,
    suggestion.episode ? `共 ${suggestion.episode} 集` : null,
  ]
    .filter(Boolean)
    .join(" · ");
};

const SearchSuggestionRow = ({
  active,
  index,
  onActivate,
  onOpen,
  preview,
  suggestion,
}: SearchSuggestionRowProps) => {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const creditsLabel = suggestion.kind === "celebrity" ? "代表作" : "主创";
  const previewLoading = active && preview === undefined;

  return (
    <button
      aria-describedby={active ? `atv-search-preview-${index}` : undefined}
      aria-label={`${suggestion.title}，${identityText(suggestion)}`}
      aria-selected={active}
      class={`atv-global-search-option${active ? " is-active" : ""}`}
      id={`atv-search-suggestion-${suggestion.id.replace(":", "-")}`}
      onClick={() => (active ? onOpen(suggestion) : onActivate(index))}
      onPointerDown={(event) => {
        if (event.pointerType === "mouse") {
          event.preventDefault();
        }
      }}
      onPointerMove={(event) => {
        if (
          !active &&
          event.pointerType === "mouse" &&
          (event.movementX || event.movementY)
        ) {
          onActivate(index);
        }
      }}
      // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Rich rows cannot be native option elements.
      role="option"
      tabIndex={-1}
      type="button"
    >
      <span aria-hidden="true" class="atv-global-search-thumbnail">
        {suggestion.imageUrl && failedImage !== suggestion.imageUrl ? (
          <img
            alt=""
            loading="lazy"
            onError={() => setFailedImage(suggestion.imageUrl)}
            src={suggestion.imageUrl}
          />
        ) : (
          <IconFilmPlaceholder />
        )}
      </span>
      <span class="atv-global-search-copy">
        <span class="atv-global-search-headline">
          <span class="atv-global-search-title">{suggestion.title}</span>
          {preview?.rating ? (
            <span
              aria-label={`豆瓣评分 ${preview.rating.toFixed(1)}`}
              class="atv-global-search-rating"
            >
              {preview.rating.toFixed(1)}
            </span>
          ) : null}
        </span>
        <span class="atv-global-search-identity">
          <span class="atv-global-search-kind">
            {suggestion.kind === "celebrity" ? "影人" : "影视"}
          </span>
          {suggestion.year ? (
            <span class="atv-global-search-year">{suggestion.year}</span>
          ) : null}
          {suggestion.episode ? (
            <span class="atv-global-search-episode">
              共 {suggestion.episode} 集
            </span>
          ) : null}
          {suggestion.originalTitle ? (
            <span class="atv-global-search-original">
              {suggestion.originalTitle}
            </span>
          ) : null}
        </span>
        <span aria-hidden={!active} class="atv-global-search-preview">
          <span
            class="atv-global-search-preview-body"
            id={`atv-search-preview-${index}`}
          >
            {previewLoading ? (
              <>
                <span class="atv-sr-only">正在加载条目详情</span>
                <span
                  aria-hidden="true"
                  class="atv-global-search-skeleton-lines"
                >
                  <span class="atv-skeleton-block atv-global-search-skeleton-block" />
                  <span class="atv-skeleton-block atv-global-search-skeleton-block" />
                  <span class="atv-skeleton-block atv-global-search-skeleton-block" />
                </span>
              </>
            ) : null}
            {preview?.genres.length ? (
              <span class="atv-global-search-genres">
                {preview.genres.join(" / ")}
              </span>
            ) : null}
            {preview?.summary ? (
              <span class="atv-global-search-summary">{preview.summary}</span>
            ) : null}
            {preview?.credits.length ? (
              <span class="atv-global-search-credits">
                <span>{creditsLabel}</span> {preview.credits.join(" · ")}
              </span>
            ) : null}
            <span aria-hidden="true" class="atv-global-search-return">
              <kbd>↵</kbd> 打开
            </span>
          </span>
        </span>
      </span>
    </button>
  );
};

export { SearchSuggestionRow };
