import type { TargetedMouseEvent } from "preact";

import { IconSearch } from "@/shared/components/common/icons";

type SearchTriggerProps = {
  label: string;
  onClick: (event: TargetedMouseEvent<HTMLButtonElement>) => void;
};

const SearchTrigger = ({ label, onClick }: SearchTriggerProps) => (
  <button
    aria-label={label}
    class="atv-search-trigger"
    onClick={onClick}
    type="button"
  >
    <IconSearch />
    <span>{label}</span>
  </button>
);

export { SearchTrigger };
export type { SearchTriggerProps };
