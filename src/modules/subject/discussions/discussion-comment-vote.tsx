import { useState } from "preact/hooks";

import { IconThumb } from "@/shared/components/common/icons";
import type { MediaCommentVote } from "@/shared/components/media-responses/types";

const DiscussionCommentVote = ({
  author,
  canUnlike,
  initial,
  onLoginRequired,
  onVote,
}: {
  author: string;
  canUnlike: boolean;
  initial: MediaCommentVote;
  onLoginRequired: () => void;
  onVote: ((liked: boolean) => Promise<number | undefined>) | undefined;
}) => {
  const [result, setResult] = useState<MediaCommentVote | null>(null);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const vote = result ?? initial;
  const locked = vote.liked && !canUnlike;
  let action = "点赞";
  if (vote.liked) {
    action = locked ? "已点赞" : "取消点赞";
  }

  const toggle = async () => {
    if (pending || locked) {
      return;
    }
    if (!onVote) {
      onLoginRequired();
      return;
    }
    const liked = !vote.liked;
    setPending(true);
    setFailed(false);
    const optimisticCount = Math.max(0, vote.count + (liked ? 1 : -1));
    setResult({ count: optimisticCount, liked });
    try {
      const count = await onVote(liked);
      setResult({ count: count ?? optimisticCount, liked });
    } catch {
      setResult(result);
      setFailed(true);
    }
    setPending(false);
  };

  return (
    <div class="atv-discussion-comment-vote">
      <button
        aria-disabled={pending || locked}
        data-pending={pending}
        aria-label={`${action} ${author} 的回应（${vote.count}）`}
        aria-pressed={vote.liked}
        class="atv-photo-comment-reply-action atv-discussion-comment-vote-button"
        onClick={toggle}
        title={action}
        type="button"
      >
        <IconThumb height="14" width="14" />
        {vote.count ? <span aria-hidden="true">{vote.count}</span> : null}
      </button>
      {failed ? (
        <output class="atv-discussion-comment-vote-error">
          点赞更新失败，请重试
        </output>
      ) : null}
    </div>
  );
};

export { DiscussionCommentVote };
