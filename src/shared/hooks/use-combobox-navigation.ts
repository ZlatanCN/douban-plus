import type { TargetedKeyboardEvent } from "preact";
import { useEffect, useState } from "preact/hooks";

type ComboboxNavigationOptions<T> = {
  items: readonly T[];
  onClose: () => void;
  onSelect: (item: T) => void;
  onSubmit: () => void;
};

const useComboboxNavigation = <T>({
  items,
  onClose,
  onSelect,
  onSubmit,
}: ComboboxNavigationOptions<T>) => {
  const [activeIndex, setActiveIndex] = useState(-1);
  const activeItem = items[activeIndex] ?? null;

  useEffect(() => {
    if (!items.length) {
      setActiveIndex(-1);
    }
  }, [items.length]);

  const handleReset = (): void => {
    setActiveIndex(-1);
  };

  const handleKeyDown = (
    event: TargetedKeyboardEvent<HTMLInputElement>
  ): void => {
    if (event.isComposing) {
      return;
    }
    if (event.key === "ArrowDown" && items.length) {
      event.preventDefault();
      setActiveIndex((current) => Math.min(current + 1, items.length - 1));
      return;
    }
    if (event.key === "ArrowUp" && items.length) {
      event.preventDefault();
      setActiveIndex((current) =>
        current <= 0 ? items.length - 1 : current - 1
      );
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
      setActiveIndex(-1);
      onClose();
    }
  };

  return { activeIndex, activeItem, handleKeyDown, handleReset };
};

export { useComboboxNavigation };
