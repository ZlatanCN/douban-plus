import { useLayoutEffect, useRef } from "preact/hooks";

import type { SearchPreview } from "./search-preview";
import { SearchSuggestionRow } from "./search-suggestion-row";
import type { SearchSuggestion } from "./search-suggestions-api";

type SearchSuggestionsProps = {
  activeIndex: number;
  listId: string;
  onActivate: (index: number) => void;
  onOpen: (suggestion: SearchSuggestion) => void;
  previews: Record<string, SearchPreview | null>;
  status: "failed" | "loading" | "ready";
  suggestions: SearchSuggestion[];
};

const SearchSuggestions = ({
  activeIndex,
  listId,
  onActivate,
  onOpen,
  previews,
  status,
  suggestions,
}: SearchSuggestionsProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const keepActiveVisible = (): void => {
    const list = scrollRef.current;
    const selected = list?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (list && selected) {
      const viewport = list.getBoundingClientRect();
      const row = selected.getBoundingClientRect();
      if (
        row.top < viewport.top ||
        (row.bottom > viewport.bottom && row.height > viewport.height)
      ) {
        list.scrollTop += row.top - viewport.top;
      } else if (row.bottom > viewport.bottom) {
        list.scrollTop += row.bottom - viewport.bottom;
      }
    }
  };
  useLayoutEffect(keepActiveVisible, [activeIndex, previews]);

  const message = status === "failed" ? "联想暂不可用" : "暂无影视直达条目";

  return (
    <div
      aria-busy={status === "loading"}
      class="atv-global-search-suggestions"
      onTransitionEnd={(event) => {
        if (event.propertyName === "grid-template-rows") {
          keepActiveVisible();
        }
      }}
      ref={scrollRef}
    >
      {status === "loading" ? (
        <>
          <output class="atv-sr-only">正在查找影视条目</output>
          <div aria-hidden="true" class="atv-global-search-list-skeleton">
            {["active", "next", "last"].map((row) => (
              <div
                class={`atv-global-search-option${row === "active" ? " is-active" : ""}`}
                key={row}
              >
                <span class="atv-global-search-thumbnail atv-skeleton-block atv-global-search-skeleton-block" />
                <span class="atv-global-search-copy atv-global-search-skeleton-lines">
                  <span class="atv-skeleton-block atv-global-search-skeleton-block" />
                  <span class="atv-skeleton-block atv-global-search-skeleton-block" />
                  {row === "active" ? (
                    <span class="atv-skeleton-block atv-global-search-skeleton-block" />
                  ) : null}
                </span>
              </div>
            ))}
          </div>
        </>
      ) : null}
      {suggestions.length ? (
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Options contain poster artwork and navigation links.
        <div aria-label="影视直达" id={listId} role="listbox">
          {suggestions.map((suggestion, index) => (
            <SearchSuggestionRow
              active={index === activeIndex}
              index={index}
              key={suggestion.id}
              onActivate={onActivate}
              onOpen={onOpen}
              preview={previews[suggestion.id]}
              suggestion={suggestion}
            />
          ))}
        </div>
      ) : null}
      {status !== "loading" && suggestions.length === 0 ? (
        <output class="atv-global-search-status">{message}</output>
      ) : null}
    </div>
  );
};

export { SearchSuggestions };
