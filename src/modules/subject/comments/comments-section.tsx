import type { AccountActionGuard, Comment } from "@/modules/subject/domain";
import { Section } from "@/shared/components/layout/section";
import { handleNativeNavigationLink } from "@/shared/runtime/native-navigation";
import type { VotePersistOptions } from "@/shared/voting/vote-state";

import { getSubjectSectionCopy } from "../navigation/section-copy";
import type { CommentVoteCallback } from "../runtime/types";
import { CommentCard } from "./comment-card";
import type { CommentVoteState } from "./comment-vote-state";

type CommentsSectionProps = {
  canVote?: AccountActionGuard;
  comments: Comment[];
  getVoteState?: (comment: Comment) => CommentVoteState;
  onOpen: (comment: Comment) => void;
  onOpenAll?: (href: string, trigger: HTMLAnchorElement) => void;
  onVoteStateChange?: (
    comment: Comment,
    state: CommentVoteState,
    options?: VotePersistOptions
  ) => void;
  onVote: CommentVoteCallback;
  subjectId: string;
};

const CommentsSection = ({
  canVote,
  comments,
  getVoteState,
  onOpen,
  onOpenAll,
  onVoteStateChange,
  onVote,
  subjectId,
}: CommentsSectionProps) => {
  if (!comments.length) {
    return null;
  }

  const href = `https://movie.douban.com/subject/${subjectId}/comments?status=P`;
  return (
    <Section
      actions={
        subjectId && onOpenAll ? (
          <a
            aria-haspopup="dialog"
            class="atv-section-more"
            href={href}
            onClick={(event) => {
              const trigger = event.currentTarget;
              handleNativeNavigationLink(event, false, () =>
                onOpenAll(href, trigger)
              );
            }}
            rel="noopener noreferrer"
            target="_blank"
          >
            查看全部 →
          </a>
        ) : null
      }
      id="atv-comments"
      {...(subjectId && !onOpenAll
        ? { moreLink: { href, text: "查看全部 →" } }
        : {})}
      title={getSubjectSectionCopy("comments")}
    >
      <div class="atv-comments">
        {comments.map((comment) => {
          const voteState = getVoteState?.(comment);
          return (
            <CommentCard
              {...(canVote ? { canVote } : {})}
              comment={comment}
              key={comment.cid}
              onOpen={onOpen}
              {...(onVoteStateChange ? { onVoteStateChange } : {})}
              onVote={onVote}
              {...(voteState ? { voteState } : {})}
            />
          );
        })}
      </div>
    </Section>
  );
};

export { CommentsSection };
