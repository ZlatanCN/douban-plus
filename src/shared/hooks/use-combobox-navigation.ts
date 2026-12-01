import type { TargetedKeyboardEvent } from "preact";
import { useEffect, useState } from "preact/hooks";

type ComboboxNavigationOptions<T> = {
  items: readonly T[];
  selectFirst?: boolean;
  onClose: () => void;
  onSelect: (item: T) => void;
  onSubmit: () => void;
};

const useComboboxNavigation = <T>({
  items,
  onClose,
  onSelect,
  onSubmit,
  selectFirst = false,
}: ComboboxNavigationOptions<T>) => {
  const [selectedIndex, setSelectedIndex] = useState(-1);
  const activeIndex =
    items.length && selectFirst && selectedIndex < 0 ? 0 : selectedIndex;
  const activeItem = items[activeIndex] ?? null;

  useEffect(() => {
    if (!items.length) {
      setSelectedIndex(-1);
    }
  }, [items.length]);

  const handleReset = (): void => {
    setSelectedIndex(-1);
  };

  const handleKeyDown = (
    event: TargetedKeyboardEvent<HTMLInputElement>
  ): void => {
    if (event.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === "ArrowDown" && items.length) {
      event.preventDefault();
      setSelectedIndex(Math.min(activeIndex + 1, items.length - 1));
      return;
    }
    if (event.key === "ArrowUp" && items.length) {
      event.preventDefault();
      setSelectedIndex(activeIndex <= 0 ? items.length - 1 : activeIndex - 1);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (activeItem) {
        onSelect(activeItem);
      } else {
        onSubmit();
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      setSelectedIndex(-1);
      onClose();
    }
  };

  return {
    activeIndex,
    activeItem,
    handleKeyDown,
    handleReset,
    setActiveIndex: setSelectedIndex,
  };
};

export { useComboboxNavigation };
