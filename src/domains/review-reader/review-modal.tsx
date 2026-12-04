import type { Ref } from "preact";
import { useEffect, useRef } from "preact/hooks";

import { HtmlContent } from "@/shared/components/common/html-content";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";
import { ReaderArticleSkeleton } from "@/shared/components/modal/reader-article-skeleton";
import { ReaderModal } from "@/shared/components/modal/reader-modal";
import { useArticleImagePreview } from "@/shared/components/modal/use-article-image-preview";
import { playEntrance, springConfigs } from "@/shared/utils/springs";
import type { VotePersistOptions } from "@/shared/voting/vote-state";

import type { AccountActionGuard, Review, ReviewVoteCallback } from "./domain";
import { ReviewComments } from "./review-comments";
import { resolveReviewTarget, reviewSourceUrl } from "./review-identity";
import { ReviewModalHeader } from "./review-modal-header";
import { ReviewVoteButtons } from "./review-vote-buttons";
import type {
  ReviewVoteAuthenticationRequired,
  ReviewVoteState,
} from "./review-vote-state";
import type { ReviewCommentsController } from "./use-review-comments";
import type { ReviewContentState } from "./use-review-content";

type ReviewModalProps = {
  canVote?: AccountActionGuard;
  comments?: ReviewCommentsController | null;
  content: ReviewContentState;
  isAuthenticated?: boolean;
  onAuthenticationRequired?: ReviewVoteAuthenticationRequired;
  onClose: () => void;
  onCommentLoginRequired?: (action: string) => void;
  onVote?: ReviewVoteCallback;
  onVoteStateChange?: (
    review: Review,
    state: ReviewVoteState,
    options?: VotePersistOptions
  ) => void;
  review: Review;
  showVotes?: boolean;
  voteState?: ReviewVoteState;
};

type ReviewModalBodyProps = Omit<
  ReviewModalProps,
  "comments" | "isAuthenticated" | "onClose" | "onCommentLoginRequired"
> & {
  contentRef?: Ref<HTMLDivElement>;
  showHeader?: boolean;
};

const ReviewModalBody = ({
  canVote,
  content,
  contentRef,
  onAuthenticationRequired,
  onVote,
  onVoteStateChange,
  review,
  showHeader = true,
  showVotes = true,
  voteState,
}: ReviewModalBodyProps) => {
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (content.status !== "loading" && body.current) {
      playEntrance(body.current, springConfigs.reviewBodyEntrance);
    }
  }, [content.status]);

  return (
    <>
      {showHeader ? <ReviewModalHeader review={review} /> : null}
      {content.status === "loading" ? (
        <ReaderArticleSkeleton label="正在加载影评" />
      ) : null}
      <div ref={body} hidden={content.status === "loading"}>
        <HtmlContent
          aria-live="polite"
          class={`atv-review-modal-body is-${content.status}`}
          {...(contentRef ? { contentRef } : {})}
          {...(content.html ? { html: content.html } : {})}
        >
          {content.status === "error" ? (
            <div class="atv-review-modal-error">
              <p>影评内容暂时加载失败</p>
              <a
                href={
                  resolveReviewTarget(review.id, reviewSourceUrl(review))
                    .pageHref
                }
                rel="noopener"
                target="_blank"
              >
                在豆瓣原文中打开
              </a>
            </div>
          ) : null}
        </HtmlContent>
      </div>
      {showVotes ? (
        <div class="atv-review-modal-footer">
          <div class="atv-review-modal-votes">
            <div class="atv-review-actions">
              <ReviewVoteButtons
                {...(canVote ? { canVote } : {})}
                {...(onAuthenticationRequired
                  ? { onAuthenticationRequired }
                  : {})}
                {...(onVote ? { onVote } : {})}
                {...(onVoteStateChange
                  ? { onStateChange: onVoteStateChange }
                  : {})}
                review={review}
                size="large"
                {...(voteState ? { state: voteState } : {})}
              />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
};

const ReviewModalClose = () => {
  const close = useModalClose();
  return <ModalCloseButton ariaLabel="关闭影评" onClick={close} />;
};

const ReviewArticleModal = ({ onClose, ...props }: ReviewModalProps) => {
  const { articleRef, imagePreview } = useArticleImagePreview<HTMLDivElement>();
  return (
    <>
      <ModalShell
        ariaLabelledBy="atv-review-modal-title"
        className="atv-review-modal"
        id="atv-review-modal"
        onClose={onClose}
        surfaceClassName="atv-review-modal-scroll"
      >
        <ReviewModalClose />
        <ReviewModalBody {...props} contentRef={articleRef} />
      </ModalShell>
      {imagePreview}
    </>
  );
};

const ReviewModal = ({ onClose, ...props }: ReviewModalProps) => {
  const { comments, review, showVotes = true } = props;

  if (!comments) {
    return <ReviewArticleModal {...props} onClose={onClose} />;
  }

  const commentCount = comments.status === "loaded" ? comments.total : null;
  const voteControls = showVotes ? (
    <fieldset aria-label="影评投票" class="atv-review-comment-votes">
      <ReviewVoteButtons
        {...(props.canVote ? { canVote: props.canVote } : {})}
        {...(props.onAuthenticationRequired
          ? { onAuthenticationRequired: props.onAuthenticationRequired }
          : {})}
        {...(props.onVote ? { onVote: props.onVote } : {})}
        {...(props.onVoteStateChange
          ? { onStateChange: props.onVoteStateChange }
          : {})}
        review={review}
        {...(props.voteState ? { state: props.voteState } : {})}
      />
    </fieldset>
  ) : null;

  return (
    <ReaderModal
      articleLabel="影评正文"
      closeLabel="关闭影评"
      commentCount={commentCount}
      commentLabel="评论"
      header={<ReviewModalHeader review={review} />}
      id="atv-review-modal"
      onClose={onClose}
      renderComments={(open) => (
        <ReviewComments
          active={open}
          comments={comments}
          voteControls={open ? voteControls : null}
          isAuthenticated={props.isAuthenticated ?? false}
          {...(props.onCommentLoginRequired
            ? { onLoginRequired: props.onCommentLoginRequired }
            : {})}
        />
      )}
      titleId="atv-review-modal-title"
    >
      <ReviewModalBody {...props} showHeader={false} showVotes={false} />
    </ReaderModal>
  );
};

export { ReviewModal };
export type { ReviewModalProps };
