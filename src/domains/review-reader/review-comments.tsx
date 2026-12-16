import type { ComponentChildren } from "preact";

import { RexxarComments } from "@/shared/components/media-responses/rexxar-comments";

import type { ReviewCommentsController } from "./use-review-comments";

type ReviewCommentsProps = {
  active: boolean;
  comments: ReviewCommentsController;
  isAuthenticated: boolean;
  onLoginRequired?: (action: string) => void;
  voteControls: ComponentChildren;
};

const ReviewComments = ({
  active,
  comments,
  isAuthenticated,
  onLoginRequired,
  voteControls,
}: ReviewCommentsProps) => (
  <RexxarComments
    active={active}
    comments={comments}
    draftId="atv-review-comment-draft"
    isAuthenticated={isAuthenticated}
    listLabel="影评评论列表"
    noun="评论"
    {...(onLoginRequired ? { onLoginRequired } : {})}
    subjectNoun="影评"
    voteControls={voteControls}
  />
);

export { ReviewComments };
