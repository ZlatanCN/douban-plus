/* oxlint-disable jsx-a11y/no-redundant-roles -- The search input exposes combobox state to assistive technology. */
import type { TargetedInputEvent } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { normalizeMovieHomeQuery } from "@/modules/movie-home/api/search-suggestions";
import type {
  MovieHomeData,
  MovieHomeSearchSuggestion,
} from "@/modules/movie-home/domain";
import { IconSearch } from "@/shared/components/common/icons";
import { useComboboxNavigation } from "@/shared/hooks/use-combobox-navigation";

import { SearchSuggestions } from "./search-suggestions";
import { useMovieHomeSuggestionRequest } from "./use-movie-home-suggestion-request";

const suggestionListId = "atv-movie-home-search-suggestions";

type SearchFormProps = {
  search: MovieHomeData["search"];
};

const isEditableTarget = (target: EventTarget | null): boolean =>
  Boolean(
    target &&
    typeof target === "object" &&
    "closest" in target &&
    (target as Element).closest(
      "input, textarea, select, [contenteditable]:not([contenteditable='false'])"
    )
  );

const SearchForm = ({ search }: SearchFormProps) => {
  const [query, setQuery] = useState("");
  const [suggestionsVisible, setSuggestionsVisible] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const normalizedQuery = normalizeMovieHomeQuery(query);
  const request = useMovieHomeSuggestionRequest(normalizedQuery);
  const suggestions = request.status === "ready" ? request.suggestions : [];
  const panelVisible = Boolean(normalizedQuery) && suggestionsVisible;

  const openCurrentTab = (url: string): void => {
    formRef.current?.ownerDocument.defaultView?.location.assign(url);
  };

  const submitNativeSearch = (): void => {
    if (!normalizedQuery) {
      return;
    }
    formRef.current?.requestSubmit();
  };

  const navigation = useComboboxNavigation({
    items: suggestions,
    onClose: () => setSuggestionsVisible(false),
    onSelect: (suggestion: MovieHomeSearchSuggestion) =>
      openCurrentTab(suggestion.destinationUrl),
    onSubmit: submitNativeSearch,
  });

  const handleInput = (event: TargetedInputEvent<HTMLInputElement>): void => {
    navigation.handleReset();
    setQuery(event.currentTarget.value);
    setSuggestionsVisible(true);
  };

  useEffect(() => {
    const view = formRef.current?.ownerDocument.defaultView;
    if (!view) {
      return;
    }

    const onShortcut = (event: KeyboardEvent): void => {
      if (
        event.key !== "/" ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        isEditableTarget(event.target)
      ) {
        return;
      }
      event.preventDefault();
      inputRef.current?.focus();
      if (normalizedQuery) {
        setSuggestionsVisible(true);
      }
    };

    view.addEventListener("keydown", onShortcut);
    return () => view.removeEventListener("keydown", onShortcut);
  }, [normalizedQuery]);

  useLayoutEffect(() => {
    const doc = formRef.current?.ownerDocument;
    if (!doc || !panelVisible) {
      return;
    }

    const onPointerDown = (event: PointerEvent): void => {
      if (
        event.target instanceof Node &&
        !formRef.current?.contains(event.target)
      ) {
        setSuggestionsVisible(false);
      }
    };

    doc.addEventListener("pointerdown", onPointerDown);
    return () => doc.removeEventListener("pointerdown", onPointerDown);
  }, [panelVisible]);

  return (
    <search>
      <form
        action={search.action}
        class="atv-movie-home-search"
        method="get"
        onSubmit={(event) => {
          if (!normalizedQuery) {
            event.preventDefault();
          }
        }}
        ref={formRef}
      >
        <label
          class="atv-movie-home-search-label"
          htmlFor="atv-movie-home-query"
        >
          搜索豆瓣电影
        </label>
        <div class="atv-movie-home-search-field">
          <span aria-hidden="true" class="atv-movie-home-search-icon">
            <IconSearch />
          </span>
          <input
            role="combobox"
            aria-activedescendant={
              navigation.activeItem
                ? `atv-movie-home-suggestion-${navigation.activeItem.id.replace(":", "-")}`
                : undefined
            }
            aria-autocomplete="list"
            aria-controls={panelVisible ? suggestionListId : undefined}
            aria-expanded={panelVisible}
            aria-label="搜索电影、电视剧、综艺或影人"
            autoComplete="off"
            enterKeyHint="search"
            id="atv-movie-home-query"
            list={undefined}
            maxLength={60}
            name={search.queryName}
            onFocus={() => {
              if (normalizedQuery) {
                setSuggestionsVisible(true);
              }
            }}
            onInput={handleInput}
            onKeyDown={navigation.handleKeyDown}
            placeholder="搜索电影、电视剧、综艺、影人"
            ref={inputRef}
            type="search"
            value={query}
          />
          <input
            name={search.categoryName}
            type="hidden"
            value={search.categoryValue}
          />
          <button
            class="atv-search-trigger atv-movie-home-search-submit"
            disabled={!normalizedQuery}
            type="submit"
          >
            搜索
          </button>
        </div>
        {panelVisible ? (
          <SearchSuggestions
            activeIndex={navigation.activeIndex}
            listId={suggestionListId}
            onOpen={(suggestion) => openCurrentTab(suggestion.destinationUrl)}
            query={normalizedQuery}
            status={request.status === "idle" ? "loading" : request.status}
            suggestions={suggestions}
          />
        ) : null}
      </form>
    </search>
  );
};

export { SearchForm };
