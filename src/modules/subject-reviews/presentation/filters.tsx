import type { JSX } from "preact";

import type { SubjectReviewsBrowseOption } from "@/domains/subject-reviews";
import { BrowseFilters } from "@/shared/components/subpage/browse-filters";

type ReviewsFiltersProps = {
  sorts: SubjectReviewsBrowseOption[];
  ratings: SubjectReviewsBrowseOption[];
  selected: (option: SubjectReviewsBrowseOption) => boolean;
  navigate: (event: MouseEvent, option: SubjectReviewsBrowseOption) => void;
  locked: boolean;
  reviewKind: string;
};

const ReviewsFilters = ({
  sorts,
  ratings,
  selected,
  navigate,
  locked,
  reviewKind,
}: ReviewsFiltersProps): JSX.Element => (
  <BrowseFilters
    ariaLabel={`${reviewKind}浏览控制台`}
    className="atv-subject-reviews-controls"
    isSelected={selected}
    locked={locked}
    onNavigate={navigate}
    scoreOptionClassName="atv-subject-reviews-option"
    scores={ratings}
    sortOptionClassName="atv-subject-reviews-option"
    sorts={sorts}
  />
);

export { ReviewsFilters };
