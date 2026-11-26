/* oxlint-disable jsx-a11y/no-redundant-roles -- The search input exposes combobox state to assistive technology. */
import type { TargetedInputEvent } from "preact";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "preact/hooks";

import { normalizeMovieHomeQuery } from "@/modules/movie-home/api/search-suggestions";
import type {
  MovieHomeData,
  MovieHomeSearchSuggestion,
} from "@/modules/movie-home/domain";
import { IconSearch } from "@/shared/components/common/icons";
import { SearchTrigger } from "@/shared/components/layout";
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
  const [isOpen, setIsOpen] = useState(false);
  const [animateSearch, setAnimateSearch] = useState(true);
  const [query, setQuery] = useState("");
  const [suggestionsVisible, setSuggestionsVisible] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const switcherRef = useRef<HTMLDivElement>(null);
  const normalizedQuery = normalizeMovieHomeQuery(query);
  const request = useMovieHomeSuggestionRequest(normalizedQuery);
  const suggestions = request.status === "ready" ? request.suggestions : [];
  const panelVisible = Boolean(normalizedQuery) && suggestionsVisible;

  const closeSearch = useCallback((animate = true): void => {
    setAnimateSearch(animate);
    setIsOpen(false);
    setQuery("");
    setSuggestionsVisible(false);
  }, []);

  const openSearch = useCallback((animate = true): void => {
    setAnimateSearch(animate);
    setIsOpen(true);
  }, []);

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
      openSearch(false);
    };

    view.addEventListener("keydown", onShortcut);
    return () => view.removeEventListener("keydown", onShortcut);
  }, [openSearch]);

  useLayoutEffect(() => {
    if (!isOpen) {
      return;
    }
    const wrapper = switcherRef.current?.closest<HTMLElement>(
      ".atv-stickynav-subject-switcher"
    );
    const switcher = switcherRef.current;
    const nav = wrapper?.closest<HTMLElement>(".atv-stickynav");
    const title = nav?.querySelector<HTMLElement>(".atv-stickynav-title");
    const expanded = switcher?.querySelector<HTMLElement>(
      ".atv-subject-switcher-expanded"
    );
    const view = wrapper?.ownerDocument.defaultView;
    if (!(wrapper && switcher && nav && title && expanded && view)) {
      return;
    }

    const updateMaxWidth = (): void => {
      // Computed CSS lengths keep their `px` suffix, so parse the numeric part.
      // oxlint-disable-next-line unicorn/prefer-number-coercion
      const navGap = Number.parseFloat(view.getComputedStyle(nav).columnGap);
      const preferredWidth = Math.min(
        view.innerWidth * (view.innerWidth <= 768 ? 0.78 : 0.44),
        520
      );
      const availableWidth = Math.max(
        0,
        switcher.getBoundingClientRect().right -
          title.getBoundingClientRect().right -
          (Number.isFinite(navGap) ? navGap : 0)
      );
      expanded.style.maxWidth = `${Math.min(preferredWidth, availableWidth)}px`;
    };

    updateMaxWidth();
    view.addEventListener("resize", updateMaxWidth);
    return () => view.removeEventListener("resize", updateMaxWidth);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      inputRef.current?.focus();
    }
  }, [isOpen]);

  useLayoutEffect(() => {
    if (!isOpen) {
      return;
    }
    const doc = formRef.current?.ownerDocument;
    const wrapper = switcherRef.current?.closest<HTMLElement>(
      ".atv-stickynav-subject-switcher"
    );
    if (!(doc && wrapper)) {
      return;
    }

    const onPointerDown = (event: PointerEvent): void => {
      if (event.target instanceof Node && !wrapper.contains(event.target)) {
        if (panelVisible) {
          setSuggestionsVisible(false);
        } else {
          closeSearch(false);
        }
      }
    };

    doc.addEventListener("pointerdown", onPointerDown);
    return () => doc.removeEventListener("pointerdown", onPointerDown);
  }, [closeSearch, isOpen, panelVisible]);

  return (
    <div class="atv-stickynav-subject-switcher atv-movie-home-sticky-search">
      <div
        class="atv-subject-switcher"
        data-animation={animateSearch ? "enabled" : "none"}
        data-state={isOpen ? "open" : "closed"}
        ref={switcherRef}
      >
        <SearchTrigger
          label="搜索作品"
          onClick={(event) => openSearch(event.detail > 0)}
        />
        <div class="atv-subject-switcher-expanded">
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
            <div class="atv-subject-switcher-field">
              <label
                class="atv-screen-reader-only"
                htmlFor="atv-movie-home-query"
              >
                搜索电影、电视剧、综艺或影人
              </label>
              <span aria-hidden="true" class="atv-subject-switcher-search-icon">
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
                class="atv-subject-switcher-input"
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
                placeholder="搜索电影、电视剧、综艺或影人"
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
                aria-label="关闭电影搜索"
                class="atv-subject-switcher-close"
                onClick={(event) => closeSearch(event.detail > 0)}
                type="button"
              >
                Esc
              </button>
            </div>
            {panelVisible ? (
              <SearchSuggestions
                activeIndex={navigation.activeIndex}
                listId={suggestionListId}
                onOpen={(suggestion) =>
                  openCurrentTab(suggestion.destinationUrl)
                }
                query={normalizedQuery}
                status={request.status === "idle" ? "loading" : request.status}
                suggestions={suggestions}
              />
            ) : null}
          </form>
        </div>
      </div>
    </div>
  );
};

export { SearchForm };
