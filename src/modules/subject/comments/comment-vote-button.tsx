import type { AccountActionGuard, Comment } from "@/modules/subject/domain";
import { VoteButton } from "@/shared/components/common/vote-button";
import { useVoteAction } from "@/shared/voting/use-vote-action";
import { useVoteControl } from "@/shared/voting/use-vote-control";
import type { VotePersistOptions } from "@/shared/voting/vote-state";

import type { CommentVoteCallback } from "../runtime/types";
import { commentVoteApi } from "./comment-vote-state";
import type { CommentVoteState } from "./comment-vote-state";

type CommentVoteButtonProps = {
  canVote?: AccountActionGuard;
  className: string;
  comment: Comment;
  disabled?: boolean;
  onStateChange?: (
    state: CommentVoteState,
    options?: VotePersistOptions
  ) => void;
  onVote: CommentVoteCallback;
  state?: CommentVoteState;
};

const CommentVoteButton = ({
  canVote,
  className,
  comment,
  disabled = false,
  onStateChange,
  onVote,
  state,
}: CommentVoteButtonProps) => {
  const { setVoteState, voteState } = useVoteControl({
    api: commentVoteApi,
    item: comment,
    ...(onStateChange ? { onStateChange } : {}),
    ...(state ? { state } : {}),
  });

  const { loading, vote } = useVoteAction(commentVoteApi, {
    ...(canVote ? { canVote } : {}),
    getState: () => voteState,
    onVote: () => onVote(comment.cid),
    setState: setVoteState,
  });

  const handleVote = (): void => {
    if (disabled || !comment.cid) {
      return;
    }
    void vote("up");
  };

  return (
    <>
      <VoteButton
        ariaLabel={`有用，${voteState.count} 人觉得有用`}
        className={className}
        count={voteState.count}
        disabled={
          disabled ||
          loading ||
          voteState.unconfirmed ||
          voteState.voted ||
          !comment.cid
        }
        onVote={handleVote}
        voted={voteState.voted}
      />
      {voteState.unconfirmed ? (
        <output>投票结果待确认，请刷新页面。</output>
      ) : null}
    </>
  );
};

export { CommentVoteButton };
