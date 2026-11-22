import { useEffect, useState } from "preact/hooks";

import type { MovieHomeSearchSuggestion } from "@/modules/movie-home/domain";

type SearchSuggestionRowProps = {
  active: boolean;
  index: number;
  onOpen: (suggestion: MovieHomeSearchSuggestion) => void;
  suggestion: MovieHomeSearchSuggestion;
};

const identityText = (suggestion: MovieHomeSearchSuggestion): string => {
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
  onOpen,
  suggestion,
}: SearchSuggestionRowProps) => {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [suggestion.imageUrl]);

  return (
    <button
      aria-label={`${suggestion.title}，${identityText(suggestion)}`}
      aria-selected={active}
      class={`atv-movie-home-search-option${active ? " is-active" : ""}`}
      id={`atv-movie-home-suggestion-${suggestion.id.replace(":", "-")}`}
      onClick={() => onOpen(suggestion)}
      // eslint-disable-next-line jsx-a11y/prefer-tag-over-role -- Rich rows cannot be native option elements.
      role="option"
      type="button"
    >
      <span aria-hidden="true" class="atv-movie-home-search-thumbnail">
        {suggestion.imageUrl && !imageFailed ? (
          <img
            alt=""
            loading="lazy"
            onError={() => setImageFailed(true)}
            src={suggestion.imageUrl}
          />
        ) : null}
      </span>
      <span class="atv-movie-home-search-copy">
        <span class="atv-movie-home-search-title">{suggestion.title}</span>
        <span class="atv-movie-home-search-identity">
          <span class="atv-movie-home-search-kind">
            {suggestion.kind === "celebrity" ? "影人" : "影视"}
          </span>
          {suggestion.year ? (
            <span class="atv-movie-home-search-year">{suggestion.year}</span>
          ) : null}
          {suggestion.episode ? (
            <span class="atv-movie-home-search-episode">
              共 {suggestion.episode} 集
            </span>
          ) : null}
          {suggestion.originalTitle ? (
            <span class="atv-movie-home-search-original">
              {suggestion.originalTitle}
            </span>
          ) : null}
        </span>
      </span>
      <span aria-hidden="true" class="atv-movie-home-search-marker" />
      <span class="atv-screen-reader-only">候选 {index + 1}</span>
    </button>
  );
};

export { SearchSuggestionRow };
