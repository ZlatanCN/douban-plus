import { fetchSubjectReviewsPage } from "@/domains/subject-reviews";
import type { SubjectReviewsPageData } from "@/domains/subject-reviews";
import { useNativeNavigation } from "@/shared/runtime/native-navigation";
import type {
  NativeNavigationResult,
  NativeNavigationState,
} from "@/shared/runtime/native-navigation";

type SubjectReviewsNavigationResult =
  NativeNavigationResult<SubjectReviewsPageData>;
type SubjectReviewsNavigationState =
  NativeNavigationState<SubjectReviewsPageData>;

const getSubjectReviewsTitle = ({
  data,
}: SubjectReviewsNavigationResult): string =>
  `${data.title} — 全部${data.reviewKind}`;

const useSubjectReviewsNavigation = (
  doc: Document,
  initialData: SubjectReviewsPageData
): SubjectReviewsNavigationState =>
  useNativeNavigation({
    doc,
    getTitle: getSubjectReviewsTitle,
    initialData,
    loadPage: fetchSubjectReviewsPage,
    refreshLabel: "同步影评",
  });

export { useSubjectReviewsNavigation, type SubjectReviewsNavigationState };
