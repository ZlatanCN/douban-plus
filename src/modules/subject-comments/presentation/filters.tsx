import type {
  SubjectCommentsBrowseOption,
  SubjectCommentsScoreFilter,
} from "@/domains/subject-comments";
import { BrowseFilters } from "@/shared/components/subpage/browse-filters";

type CommentsFiltersProps = {
  isBrowseSelected: (option: SubjectCommentsBrowseOption) => boolean;
  isBrowsingLocked: boolean;
  navigateBrowse: (
    event: MouseEvent,
    option: SubjectCommentsBrowseOption
  ) => void;
  scoreFilters: SubjectCommentsScoreFilter[];
  sorts: SubjectCommentsBrowseOption[];
};

const CommentsFilters = ({
  isBrowseSelected,
  isBrowsingLocked,
  navigateBrowse,
  scoreFilters,
  sorts,
}: CommentsFiltersProps) => (
  <BrowseFilters<SubjectCommentsBrowseOption | SubjectCommentsScoreFilter>
    ariaLabel="短评浏览控制台"
    className="atv-subject-comments-controls"
    isSelected={isBrowseSelected}
    listClassName="atv-subject-comments-control-options"
    locked={isBrowsingLocked}
    onNavigate={navigateBrowse}
    scoreOptionClassName="atv-subject-comments-score-option"
    scores={scoreFilters}
    sortOptionClassName="atv-subject-comments-sort-option"
    sorts={sorts}
  />
);

export { CommentsFilters };
