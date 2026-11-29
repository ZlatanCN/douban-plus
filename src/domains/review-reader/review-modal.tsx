import { useEffect, useRef } from "preact/hooks";

import { HtmlContent } from "@/shared/components/common/html-content";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";
import { playEntrance, springConfigs } from "@/shared/utils/springs";
import type { VotePersistOptions } from "@/shared/voting/vote-state";

import type { AccountActionGuard, Review, ReviewVoteCallback } from "./domain";
import { ReviewComments } from "./review-comments";
import { reviewNumericId } from "./review-identity";
import { ReviewModalHeader } from "./review-modal-header";
import { ReviewVoteButtons } from "./review-vote-buttons";
import type { ReviewVoteDirection, ReviewVoteState } from "./review-vote-state";
import type { ReviewCommentsController } from "./use-review-comments";
import type { ReviewContentState } from "./use-review-content";

type ReviewModalProps = {
  canVote?: AccountActionGuard;
  comments?: ReviewCommentsController | null;
  content: ReviewContentState;
  isAuthenticated?: boolean;
  onAuthenticationRequired?: (
    review: Review,
    direction: ReviewVoteDirection
  ) => void;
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
  showHeader?: boolean;
};

const ReviewModalBody = ({
  canVote,
  content,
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
      <div ref={body}>
        <HtmlContent
          aria-busy={content.status === "loading" ? "true" : "false"}
          aria-live="polite"
          class={`atv-review-modal-body is-${content.status}`}
          {...(content.html ? { html: content.html } : {})}
        >
          {content.status === "loading" ? "加载中" : null}
          {content.status === "error" ? (
            <div class="atv-review-modal-error">
              <p>影评内容暂时加载失败</p>
              <a
                href={`https://movie.douban.com/review/${reviewNumericId(review.id)}/`}
                rel="noopener"
                target="_blank"
              >
                在豆瓣原文中打开
              </a>
            </div>
          ) : null}
        </HtmlContent>
      </div>
      <div class="atv-review-modal-footer">
        {showVotes ? (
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
        ) : null}
        <a
          class="atv-review-modal-link-a"
          href={`https://movie.douban.com/review/${reviewNumericId(review.id)}/`}
          rel="noopener"
          target="_blank"
        >
          查看豆瓣原文 →
        </a>
      </div>
    </>
  );
};

const ReviewModalContent = ({
  comments,
  isAuthenticated = false,
  onCommentLoginRequired,
  ...bodyProps
}: Omit<ReviewModalProps, "onClose">) => {
  const close = useModalClose();
  const body = comments ? (
    <ReviewModalBody {...bodyProps} showHeader={false} showVotes={false} />
  ) : (
    <ReviewModalBody {...bodyProps} />
  );

  if (comments) {
    return (
      <section class="atv-photo-comments-layout atv-review-comments-layout">
        <main class="atv-review-modal-review-pane">{body}</main>
        <ReviewComments
          {...(bodyProps.canVote ? { canVote: bodyProps.canVote } : {})}
          comments={comments}
          isAuthenticated={isAuthenticated}
          {...(onCommentLoginRequired
            ? { onLoginRequired: onCommentLoginRequired }
            : {})}
          {...(bodyProps.onVote ? { onVote: bodyProps.onVote } : {})}
          {...(bodyProps.onAuthenticationRequired
            ? {
                onVoteAuthenticationRequired:
                  bodyProps.onAuthenticationRequired,
              }
            : {})}
          {...(bodyProps.onVoteStateChange
            ? { onVoteStateChange: bodyProps.onVoteStateChange }
            : {})}
          review={bodyProps.review}
          showVotes={bodyProps.showVotes ?? true}
          {...(bodyProps.voteState ? { voteState: bodyProps.voteState } : {})}
        />
      </section>
    );
  }

  return (
    <>
      <ModalCloseButton ariaLabel="关闭影评" onClick={close} />
      {body}
    </>
  );
};

const ReviewModal = ({ onClose, ...props }: ReviewModalProps) => {
  const hasComments = Boolean(props.comments);
  return (
    <ModalShell
      ariaLabelledBy="atv-review-modal-title"
      className={
        hasComments
          ? "atv-modal-overlay atv-photo-comments-overlay"
          : "atv-review-modal"
      }
      id="atv-review-modal"
      onClose={onClose}
      surfaceClassName={
        hasComments ? "atv-photo-comments-surface" : "atv-review-modal-scroll"
      }
    >
      <ReviewModalContent {...props} />
    </ModalShell>
  );
};

export { ReviewModal };
export type { ReviewModalProps };
