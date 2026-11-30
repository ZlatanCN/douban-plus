import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { HtmlContent } from "@/shared/components/common/html-content";
import { ModalCloseButton, ModalShell } from "@/shared/components/modal";
import {
  animateModalPosition,
  modalEndTransform,
  modalStartTransform,
} from "@/shared/components/modal/layout-motion";
import { useModalClose } from "@/shared/components/modal/modal-close-context";
import { ModalCommentToggle } from "@/shared/components/modal/modal-comment-toggle";
import {
  playEntrance,
  springConfigs,
  stopMotionAnimation,
} from "@/shared/utils/springs";
import type { VotePersistOptions } from "@/shared/voting/vote-state";

import type { AccountActionGuard, Review, ReviewVoteCallback } from "./domain";
import { ReviewComments } from "./review-comments";
import { reviewNumericId } from "./review-identity";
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

const ReviewModalClose = ({ className }: { className?: string }) => {
  const close = useModalClose();
  return (
    <ModalCloseButton
      ariaLabel="关闭影评"
      {...(className ? { className } : {})}
      onClick={close}
    />
  );
};

const ReviewModal = ({ onClose, ...props }: ReviewModalProps) => {
  const [layout, setLayout] = useState<{
    open: boolean;
    header: DOMRect | null;
    article: DOMRect | null;
  }>({ open: false, header: null, article: null });
  const headerRef = useRef<HTMLElement>(null);
  const articleRef = useRef<HTMLElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const { comments, review, showVotes = true } = props;
  const { open } = layout;

  useLayoutEffect(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const header = animateModalPosition(
      headerRef.current,
      layout.header,
      modalEndTransform,
      reducedMotion
    );
    const article = animateModalPosition(
      articleRef.current,
      layout.article,
      modalStartTransform,
      reducedMotion
    );
    return () => {
      if (header) {
        stopMotionAnimation(header);
      }
      if (article) {
        stopMotionAnimation(article);
      }
    };
  }, [layout]);

  const toggle = (): void => {
    const header = headerRef.current?.getBoundingClientRect() ?? null;
    const article = articleRef.current?.getBoundingClientRect() ?? null;
    if (open) {
      toggleRef.current?.focus({ preventScroll: true });
    }
    setLayout((current) => ({ article, header, open: !current.open }));
  };

  if (!comments) {
    return (
      <ModalShell
        ariaLabelledBy="atv-review-modal-title"
        className="atv-review-modal"
        id="atv-review-modal"
        onClose={onClose}
        surfaceClassName="atv-review-modal-scroll"
      >
        <ReviewModalClose />
        <ReviewModalBody {...props} />
      </ModalShell>
    );
  }

  const commentCount =
    comments.status === "loaded" ? `${comments.total} 条评论` : "";
  const commentLabel = open
    ? "收起评论"
    : `展开评论${commentCount ? `，${commentCount}` : ""}`;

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
    <ModalShell
      ariaLabelledBy="atv-review-modal-title"
      className="atv-modal-overlay atv-review-reader-overlay"
      id="atv-review-modal"
      onClose={onClose}
      onEscape={() => {
        if (!open) {
          return false;
        }
        toggle();
        return true;
      }}
      surfaceClassName="atv-review-reader-surface"
      surfaceMotion="fade"
    >
      <section class="atv-review-comments-layout" data-comments-open={open}>
        <header class="atv-review-reader-header" ref={headerRef}>
          <div class="atv-review-reader-heading">
            <ReviewModalHeader commentCount={commentCount} review={review} />
            <div class="atv-review-reader-tools">
              <ModalCommentToggle
                buttonRef={toggleRef}
                className="atv-review-reader-toggle"
                controls="atv-review-reader-comments"
                expanded={open}
                label={commentLabel}
                onToggle={toggle}
              />
              <ReviewModalClose className="atv-review-reader-close" />
            </div>
          </div>
        </header>
        <main
          class="atv-review-modal-review-pane"
          ref={articleRef}
          aria-label="影评正文"
        >
          <ReviewModalBody {...props} showHeader={false} showVotes={false} />
        </main>
        <aside
          aria-labelledby="atv-review-modal-title"
          class="atv-photo-comments-panel atv-comment-panel-disclosure atv-review-reader-comments"
          data-panel-open={open}
          id="atv-review-reader-comments"
          inert={!open}
        >
          <ReviewComments
            active={open}
            comments={comments}
            voteControls={open ? voteControls : null}
            isAuthenticated={props.isAuthenticated ?? false}
            {...(props.onCommentLoginRequired
              ? { onLoginRequired: props.onCommentLoginRequired }
              : {})}
          />
        </aside>
      </section>
    </ModalShell>
  );
};

export { ReviewModal };
export type { ReviewModalProps };
