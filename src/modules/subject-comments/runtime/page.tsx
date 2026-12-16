import { useCallback } from "preact/hooks";

import type { SubjectCommentsPageData } from "@/domains/subject-comments";
import { postCommentVote } from "@/shared/voting/post-comment-vote";

import { SubjectCommentsPage } from "../presentation/page";
import { useSubjectCommentsNavigation } from "./navigation";

type SubjectCommentsRuntimePageProps = {
  data: SubjectCommentsPageData;
  doc: Document;
};

const SubjectCommentsRuntimePage = ({
  data: initialData,
  doc,
}: SubjectCommentsRuntimePageProps) => {
  const navigation = useSubjectCommentsNavigation(doc, initialData);
  const onVote = useCallback(
    (commentId: string) => postCommentVote(commentId, initialData.subjectId),
    [initialData.subjectId]
  );
  return (
    <SubjectCommentsPage doc={doc} navigation={navigation} onVote={onVote} />
  );
};

export { SubjectCommentsRuntimePage };
