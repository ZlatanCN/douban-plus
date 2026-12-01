import type { TargetedMouseEvent } from "preact";

import { IconSearch } from "@/shared/components/common/icons";

type SearchTriggerProps = {
  expanded: boolean;
  onClick: (event: TargetedMouseEvent<HTMLButtonElement>) => void;
};

const SearchTrigger = ({ expanded, onClick }: SearchTriggerProps) => (
  <button
    aria-controls="atv-global-search-dialog"
    aria-expanded={expanded}
    aria-haspopup="dialog"
    aria-label="搜索豆瓣"
    class="atv-search-trigger"
    onClick={onClick}
    title="搜索豆瓣（/）"
    type="button"
  >
    <IconSearch />
  </button>
);

export { SearchTrigger };
