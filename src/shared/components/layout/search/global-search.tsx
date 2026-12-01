/* oxlint-disable jsx-a11y/no-redundant-roles -- The input exposes combobox state to assistive technology. */
import type { TargetedInputEvent } from "preact";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "preact/hooks";

import { IconClose, IconSearch } from "@/shared/components/common/icons";
import { useComboboxNavigation } from "@/shared/hooks/use-combobox-navigation";

import { fetchSearchPreview } from "./search-preview";
import type { SearchPreview } from "./search-preview";
import { SearchSuggestions } from "./search-suggestions";
import { normalizeSearchQuery } from "./search-suggestions-api";
import { SearchTrigger } from "./search-trigger";
import { useSearchSuggestionRequest } from "./use-search-suggestion-request";

const suggestionListId = "atv-global-search-suggestions";

const isEditableTarget = (target: EventTarget | null): boolean =>
  target instanceof Element &&
  Boolean(
    target.closest(
      "input, textarea, select, [contenteditable]:not([contenteditable='false'])"
    )
  );

type GlobalSearchProps = {
  onOpenChange: ((open: boolean) => void) | undefined;
  visible: boolean;
};

const GlobalSearch = ({ onOpenChange, visible }: GlobalSearchProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [animateSearch, setAnimateSearch] = useState(true);
  const [query, setQuery] = useState("");
  const [suggestionsVisible, setSuggestionsVisible] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [previews, setPreviews] = useState<
    Record<string, SearchPreview | null>
  >({});
  const normalizedQuery = normalizeSearchQuery(query);
  const panelVisible = isOpen && Boolean(normalizedQuery) && suggestionsVisible;
  const request = useSearchSuggestionRequest(
    panelVisible ? normalizedQuery : ""
  );
  const suggestions =
    panelVisible && request.status === "ready" ? request.suggestions : [];
  const hasOptions = suggestions.length > 0;

  const closeSearch = useCallback(
    (animate: boolean): void => {
      const dialog = dialogRef.current;
      if (dialog?.open) {
        dialog.dataset.animation = animate ? "enabled" : "none";
        dialog.close();
      }
      setAnimateSearch(animate);
      setIsOpen(false);
      onOpenChange?.(false);
    },
    [onOpenChange]
  );

  const openSearch = useCallback(
    (animate: boolean): void => {
      if (isOpen) {
        inputRef.current?.focus({ preventScroll: true });
        return;
      }
      setQuery("");
      setSuggestionsVisible(false);
      setPreviews({});
      setAnimateSearch(animate);
      setIsOpen(true);
      onOpenChange?.(true);
    },
    [isOpen, onOpenChange]
  );

  const openCurrentTab = (url: string): void => {
    formRef.current?.ownerDocument.defaultView?.location.assign(url);
  };

  const navigation = useComboboxNavigation({
    items: suggestions,
    selectFirst: true,
    onClose: () => {
      if (panelVisible) {
        setSuggestionsVisible(false);
      } else {
        closeSearch(false);
      }
    },
    onSelect: (suggestion) => openCurrentTab(suggestion.destinationUrl),
    onSubmit: () => {
      if (normalizedQuery) {
        formRef.current?.requestSubmit();
      }
    },
  });

  const { activeItem, setActiveIndex } = navigation;
  useEffect(() => {
    if (!activeItem) {
      return;
    }
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      const data = await fetchSearchPreview(
        activeItem,
        controller.signal
      ).catch(() => null);
      if (!controller.signal.aborted) {
        setPreviews((current) => ({ ...current, [activeItem.id]: data }));
      }
    }, 140);

    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [activeItem]);

  const handleInput = (event: TargetedInputEvent<HTMLInputElement>): void => {
    navigation.handleReset();
    setQuery(event.currentTarget.value);
    setSuggestionsVisible(true);
  };

  useLayoutEffect(() => {
    const doc = formRef.current?.ownerDocument;
    const view = doc?.defaultView;
    if (!(doc && view)) {
      return;
    }

    const onShortcut = (event: KeyboardEvent): void => {
      if (
        event.key !== "/" ||
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        isEditableTarget(event.target) ||
        doc.querySelector('dialog[open][aria-modal="true"]') ||
        !(visible || onOpenChange)
      ) {
        return;
      }
      event.preventDefault();
      openSearch(false);
    };

    view.addEventListener("keydown", onShortcut);
    return () => view.removeEventListener("keydown", onShortcut);
  }, [onOpenChange, openSearch, visible]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (isOpen && visible && dialog && !dialog.open) {
      dialog.showModal();
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen, visible]);

  return (
    <div class="atv-stickynav-search" data-state={isOpen ? "open" : "closed"}>
      <SearchTrigger
        expanded={isOpen}
        onClick={(event) => openSearch(event.detail > 0)}
      />
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- The native backdrop delegates pointer dismissal to the dialog. */}
      <dialog
        aria-label="豆瓣全站搜索"
        aria-modal="true"
        class="atv-global-search-expanded"
        data-animation={animateSearch ? "enabled" : "none"}
        id="atv-global-search-dialog"
        onCancel={(event) => {
          event.preventDefault();
          closeSearch(false);
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            closeSearch(event.detail > 0);
          }
        }}
        ref={dialogRef}
      >
        <form
          action="https://www.douban.com/search"
          class="atv-global-search"
          method="get"
          onSubmit={(event) => {
            if (!normalizedQuery) {
              event.preventDefault();
            }
          }}
          ref={formRef}
        >
          <div class="atv-global-search-field">
            <button
              aria-label="全站搜索"
              class="atv-global-search-icon"
              title="全站搜索"
              type="submit"
            >
              <IconSearch />
            </button>
            <input
              role="combobox"
              aria-activedescendant={
                navigation.activeItem
                  ? `atv-search-suggestion-${navigation.activeItem.id.replace(":", "-")}`
                  : undefined
              }
              aria-autocomplete="list"
              aria-controls={hasOptions ? suggestionListId : undefined}
              aria-expanded={hasOptions}
              aria-label="搜索豆瓣"
              autoComplete="off"
              class="atv-global-search-input"
              enterKeyHint="search"
              id="atv-global-search-query"
              list={undefined}
              name="q"
              onFocus={() => {
                if (normalizedQuery) {
                  setSuggestionsVisible(true);
                }
              }}
              onInput={handleInput}
              onKeyDown={navigation.handleKeyDown}
              placeholder="搜索豆瓣"
              ref={inputRef}
              type="search"
              value={query}
            />
            <button
              aria-label="关闭搜索"
              class="atv-global-search-close"
              onClick={(event) => closeSearch(event.detail > 0)}
              type="button"
            >
              <span>Esc</span>
              <IconClose aria-hidden="true" size={16} />
            </button>
          </div>
          {panelVisible ? (
            <SearchSuggestions
              activeIndex={navigation.activeIndex}
              listId={suggestionListId}
              onActivate={setActiveIndex}
              onOpen={(suggestion) => openCurrentTab(suggestion.destinationUrl)}
              previews={previews}
              status={request.status === "idle" ? "loading" : request.status}
              suggestions={suggestions}
            />
          ) : null}
        </form>
      </dialog>
    </div>
  );
};

export { GlobalSearch };
