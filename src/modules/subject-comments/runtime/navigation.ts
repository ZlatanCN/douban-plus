import { fetchSubjectCommentsPage } from "@/domains/subject-comments";
import type { SubjectCommentsPageData } from "@/domains/subject-comments";
import { useNativeNavigation } from "@/shared/runtime/native-navigation";
import type {
  NativeNavigationResult,
  NativeNavigationState,
} from "@/shared/runtime/native-navigation";

type SubjectCommentsNavigationResult =
  NativeNavigationResult<SubjectCommentsPageData>;
type SubjectCommentsNavigationState =
  NativeNavigationState<SubjectCommentsPageData>;

const getSubjectCommentsTitle = ({
  data,
}: SubjectCommentsNavigationResult): string => `${data.title} — 全部短评`;

const useSubjectCommentsNavigation = (
  doc: Document,
  initialData: SubjectCommentsPageData
): SubjectCommentsNavigationState =>
  useNativeNavigation({
    doc,
    getTitle: getSubjectCommentsTitle,
    initialData,
    loadPage: fetchSubjectCommentsPage,
    refreshLabel: "同步短评",
  });

export { useSubjectCommentsNavigation, type SubjectCommentsNavigationState };
