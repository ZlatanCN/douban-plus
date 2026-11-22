import type { MovieHomeSearchSuggestion } from "@/modules/movie-home/domain";

import { SearchSuggestionRow } from "./search-suggestion-row";

type SearchSuggestionsProps = {
  activeIndex: number;
  listId: string;
  onOpen: (suggestion: MovieHomeSearchSuggestion) => void;
  query: string;
  status: "failed" | "loading" | "ready";
  suggestions: MovieHomeSearchSuggestion[];
};

const SearchSuggestions = ({
  activeIndex,
  listId,
  onOpen,
  query,
  status,
  suggestions,
}: SearchSuggestionsProps) => {
  let message = `没有找到可直达条目，按 Enter 搜索“${query}”`;
  if (status === "loading") {
    message = "正在搜索…";
  } else if (status === "failed") {
    message = "联想暂不可用，按 Enter 搜索完整结果";
  }

  return (
    <div
      aria-busy={status === "loading"}
      class={`atv-movie-home-search-suggestions${activeIndex >= 0 ? " is-keyboard-navigating" : ""}`}
      id={listId}
      role={suggestions.length ? "listbox" : "status"}
    >
      {status === "loading" ? (
        <div class="atv-movie-home-search-status">{message}</div>
      ) : null}
      {status === "ready" && suggestions.length ? (
        <div role="presentation">
          {suggestions.map((suggestion, index) => (
            <SearchSuggestionRow
              active={index === activeIndex}
              index={index}
              key={suggestion.id}
              onOpen={onOpen}
              suggestion={suggestion}
            />
          ))}
        </div>
      ) : null}
      {status !== "loading" && !suggestions.length ? (
        <div class="atv-movie-home-search-status">{message}</div>
      ) : null}
    </div>
  );
};

export { SearchSuggestions };
