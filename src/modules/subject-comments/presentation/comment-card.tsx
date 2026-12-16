import { useRef, useState } from "preact/hooks";

import type { SubjectComment } from "@/domains/subject-comments";
import { SafeImage } from "@/shared/components/common/safe-image";
import { Stars } from "@/shared/components/common/stars";
import { VoteButton } from "@/shared/components/common/vote-button";
import { extractInterestState } from "@/shared/components/interest-form/extract-douban-interest";
import type { CommentVoteResult } from "@/shared/voting/post-comment-vote";

const numberFormatter = new Intl.NumberFormat("zh-CN");

const Avatar = ({ comment }: { comment: SubjectComment }) => (
  <SafeImage
    alt={`${comment.author.name}的头像`}
    className="atv-subject-comments-avatar"
    fallback={
      <span aria-hidden="true" class="atv-subject-comments-avatar is-fallback">
        {comment.author.name.slice(0, 1)}
      </span>
    }
    src={comment.author.avatar}
  />
);

const Rating = ({ rating }: { rating: number | null }) => {
  if (!rating) {
    return null;
  }

  return (
    <span aria-label={`${rating} 星`} class="atv-subject-comments-rating">
      <Stars className="atv-subject-comments-stars" outOfFive score={rating} />
    </span>
  );
};

const CommentTime = ({ time }: Pick<SubjectComment, "time">) => {
  if (!time) {
    return null;
  }

  if (time.href) {
    return (
      <a class="atv-subject-comments-time" href={time.href}>
        {time.label}
      </a>
    );
  }

  return <span class="atv-subject-comments-time">{time.label}</span>;
};

const Comment = ({
  comment,
  doc,
  onLoginRequired,
  onVote,
}: {
  comment: SubjectComment;
  doc: Document;
  onLoginRequired: () => void;
  onVote: (commentId: string) => Promise<CommentVoteResult>;
}) => {
  const [votes, setVotes] = useState(comment.votes);
  const [loadingVote, setLoadingVote] = useState(false);
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [voteMessage, setVoteMessage] = useState("");
  const votePendingRef = useRef(false);

  const handleVote = (): Promise<void> => {
    if (votePendingRef.current || unconfirmed || votes.voted) {
      return Promise.resolve();
    }
    if (!extractInterestState(doc).loggedIn) {
      onLoginRequired();
      return Promise.resolve();
    }

    votePendingRef.current = true;
    setLoadingVote(true);
    setVoteMessage("");
    const previousVotes = votes;
    const optimisticVotes = {
      ...previousVotes,
      canVote: false,
      count: previousVotes.count + 1,
      requiresLogin: false,
      voted: true,
    };
    setVotes(optimisticVotes);
    const finishVote = (): void => {
      votePendingRef.current = false;
      setLoadingVote(false);
    };
    return Promise.resolve()
      .then(() => onVote(comment.id))
      .then((result) => {
        if (result.ok) {
          setVotes({
            ...optimisticVotes,
            count: result.count ?? optimisticVotes.count,
          });
        } else if (result.unconfirmed) {
          setUnconfirmed(true);
          setVoteMessage("点赞结果不明确，请刷新页面核对。");
        } else {
          setVotes(previousVotes);
          setVoteMessage("点赞失败，请稍后重试。");
        }
        return result;
      })
      .catch(() => {
        setVotes(previousVotes);
        setVoteMessage("点赞失败，请稍后重试。");
        return null;
      })
      .then(finishVote);
  };

  const identity = (
    <>
      <Avatar comment={comment} />
      <span class="atv-subject-comments-author-name">
        {comment.author.name}
      </span>
    </>
  );

  return (
    <article class="atv-subject-comments-item">
      <header class="atv-subject-comments-item-header">
        {comment.author.href ? (
          <a class="atv-subject-comments-author" href={comment.author.href}>
            {identity}
          </a>
        ) : (
          <span class="atv-subject-comments-author is-static">{identity}</span>
        )}
        <div class="atv-subject-comments-meta">
          <Rating rating={comment.rating} />
          <CommentTime time={comment.time} />
          {comment.location ? (
            <span class="atv-subject-comments-location">
              {comment.location}
            </span>
          ) : null}
        </div>
      </header>
      <div class="atv-subject-comments-reading-row">
        <p class="atv-subject-comments-content">{comment.content}</p>
        <div aria-label="短评共识刻度" class="atv-subject-comments-consensus">
          <VoteButton
            ariaLabel={`有用，${numberFormatter.format(votes.count)} 人觉得有用`}
            className="atv-comment-votes atv-subject-comments-vote"
            count={votes.count}
            disabled={
              loadingVote ||
              unconfirmed ||
              votes.voted ||
              (!votes.canVote && !votes.requiresLogin)
            }
            onVote={handleVote}
            voted={votes.voted}
          />
          {voteMessage ? (
            <output aria-live="polite" class="atv-subject-comments-vote-status">
              {voteMessage}
            </output>
          ) : null}
        </div>
      </div>
    </article>
  );
};

export { Comment };
