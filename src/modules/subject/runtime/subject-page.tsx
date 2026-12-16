import type { ComponentChildren } from "preact";
import { useCallback, useEffect, useState } from "preact/hooks";

import { PhotoCommentsModal, photoPageUrl } from "@/domains/photo-reader";
import type { PhotoViewerSource } from "@/domains/photo-reader";
import {
  ReviewContentModal,
  ReviewVoteButtons,
  reviewVoteApi,
  resumeReviewVote,
} from "@/domains/review-reader";
import type { ReviewVoteDirection } from "@/domains/review-reader";
import type {
  Comment,
  DoubanData,
  Review,
  Trailer,
} from "@/modules/subject/domain";
import { useInterestMarking } from "@/shared/components/interest-form";
import { extractInterestState } from "@/shared/components/interest-form/extract-douban-interest";
import { LoginModal } from "@/shared/components/login-modal";
import { ModalSession, PosterModal } from "@/shared/components/modal";
import type { ImageModalSource } from "@/shared/components/modal";
import { useAccount } from "@/shared/hooks/use-account";
import { useModalRequest } from "@/shared/hooks/use-modal-request";
import { useVoteState } from "@/shared/voting/use-vote-state";

import { CommentsSection } from "../comments";
import { CommentModal } from "../comments/comment-modal";
import { CommentVoteButton } from "../comments/comment-vote-button";
import { commentVoteApi } from "../comments/comment-vote-state";
import { SubjectCommentsDrawer } from "../comments/subject-comments-drawer";
import { DetailsSection } from "../details";
import { DiscussionsSection } from "../discussions";
import { useDiscussionDrawerSession } from "../discussions/subject-discussions-drawer";
import { formatHeroRuntime, Hero } from "../hero";
import {
  CastSection,
  EpisodesSection,
  PhotosSection,
  RecommendationsSection,
  SeriesSection,
  StreamingSection,
  TrailerModal,
} from "../media";
import { CastDrawer } from "../media/cast-drawer";
import { MediaDrawer } from "../media/media-drawer";
import { useSubjectPhotoUpload } from "../media/use-subject-photo-upload";
import { SubjectStickyNav } from "../navigation/sticky-nav";
import { ReviewsSection } from "../reviews";
import { SubjectReviewsDrawer } from "../reviews/subject-reviews-drawer";
import { useSubjectReviewCompose } from "../reviews/use-subject-review-compose";
import { useSubjectSocial } from "../social/use-subject-social";
import type { SubjectPageRuntime } from "./types";

type SubjectPageProps = {
  data: DoubanData;
  doc?: Document;
  onAuthenticated?: () => Promise<DoubanData>;
  runtime: SubjectPageRuntime;
};

type ActiveMediaModal =
  | { href: string; trigger: HTMLAnchorElement; type: "cast" }
  | { image: ImageModalSource; trigger?: HTMLButtonElement; type: "poster" }
  | { category?: string; photo: PhotoViewerSource; type: "photo" }
  | {
      origin?: HTMLElement;
      trailer: Trailer;
      trailers?: Trailer[];
      type: "video";
    };

type LoginRequest = {
  action: string;
  onAuthenticated?: (interest: DoubanData["interest"]) => void;
};

const SubjectMediaModal = ({
  authRevision,
  data,
  doc,
  modal,
  onClose,
  onLoginRequired,
}: {
  authRevision: number;
  data: DoubanData;
  doc: Document;
  modal: ActiveMediaModal;
  onClose: () => void;
  onLoginRequired: (action: string) => void;
}) => {
  switch (modal.type) {
    case "cast": {
      return (
        <CastDrawer
          href={modal.href}
          onClose={() => {
            onClose();
            requestAnimationFrame(() =>
              modal.trigger.focus({ preventScroll: true })
            );
          }}
        />
      );
    }
    case "poster": {
      return (
        <PosterModal
          alt={modal.image.alt}
          onClose={() => {
            onClose();
            if (modal.trigger) {
              requestAnimationFrame(() =>
                modal.trigger?.focus({ preventScroll: true })
              );
            }
          }}
          {...(modal.image.previewSrc
            ? { previewSrc: modal.image.previewSrc }
            : {})}
          src={modal.image.src}
        />
      );
    }
    case "video": {
      return (
        <TrailerModal
          authRevision={authRevision}
          onClose={() => {
            onClose();
            requestAnimationFrame(() =>
              modal.origin?.focus({ preventScroll: true })
            );
          }}
          onLoginRequired={onLoginRequired}
          offerOriginalPage={!modal.origin}
          trailer={modal.trailer}
          trailers={modal.trailers ?? data.trailers}
        />
      );
    }
    case "photo": {
      return (
        <PhotoCommentsModal
          authRevision={authRevision}
          category={modal.category ?? "剧照"}
          offerOriginalPage={!modal.category}
          doc={doc}
          key={modal.photo.href}
          onClose={() => {
            onClose();
            if (modal.category) {
              requestAnimationFrame(() =>
                modal.photo.origin?.focus({ preventScroll: true })
              );
            }
          }}
          onLoginRequired={onLoginRequired}
          photo={modal.photo}
          title={data.title.primary}
        />
      );
    }
    default: {
      return null;
    }
  }
};

const restoreTrigger = (trigger?: HTMLElement): void => {
  if (trigger) {
    requestAnimationFrame(() => trigger.focus({ preventScroll: true }));
  }
};

const outsideDrawer = (modals: ComponentChildren, ...drawers: unknown[]) =>
  drawers.some(Boolean) ? null : modals;

const SubjectPage = ({
  data,
  doc = document,
  onAuthenticated,
  runtime,
}: SubjectPageProps) => {
  const [interest, setInterest] = useState(data.interest);
  const [photoAuthRevision, setPhotoAuthRevision] = useState(0);
  const account = useAccount(doc, photoAuthRevision > 0);
  const [commentsWriteRevision, setCommentsWriteRevision] = useState(0);
  useEffect(() => {
    setInterest(data.interest);
  }, [data.interest]);
  const activeComment = useModalRequest<Comment>();
  const commentsDrawer = useModalRequest<{
    href: string;
    trigger: HTMLAnchorElement;
  }>();
  const [hasOpenedComments, setHasOpenedComments] = useState(false);
  const activeReview = useModalRequest<{
    review: Review;
    trigger?: HTMLButtonElement;
  }>();
  const reviewsDrawer = useModalRequest<{
    href: string;
    trigger: HTMLAnchorElement;
  }>();
  const [hasOpenedReviews, setHasOpenedReviews] = useState(false);
  const activeMediaModal = useModalRequest<ActiveMediaModal>();
  const discussionsDrawer = useDiscussionDrawerSession();
  const mediaDrawer = useModalRequest<HTMLButtonElement>();

  const loginAction = useModalRequest<LoginRequest>();
  const {
    active: activeLogin,
    handleClose: handleCloseLogin,
    handleOpen: handleOpenLogin,
  } = loginAction;
  const requestLogin = useCallback(
    (
      action: string,
      resumeAfterAuthentication?: (interest: DoubanData["interest"]) => void
    ): void => {
      handleOpenLogin({
        action,
        ...(resumeAfterAuthentication
          ? { onAuthenticated: resumeAfterAuthentication }
          : {}),
      });
    },
    [handleOpenLogin]
  );
  const handleLoginAuthenticated = useCallback(async (): Promise<void> => {
    let refreshedInterest: DoubanData["interest"];
    try {
      const refreshedData = onAuthenticated ? await onAuthenticated() : null;
      refreshedInterest =
        refreshedData?.interest ??
        (await runtime.actions.interestMarking.read(data.subjectId));
    } catch {
      try {
        refreshedInterest = await runtime.actions.interestMarking.read(
          data.subjectId
        );
      } catch {
        refreshedInterest = extractInterestState(doc);
      }
    }
    setInterest(refreshedInterest);
    setPhotoAuthRevision((revision) => revision + 1);
    activeLogin?.value.onAuthenticated?.(refreshedInterest);
    handleCloseLogin();
  }, [
    activeLogin,
    data.subjectId,
    doc,
    handleCloseLogin,
    onAuthenticated,
    runtime.actions.interestMarking,
  ]);
  const commentVotes = useVoteState(data.comments, commentVoteApi);
  const activeResolvedComment = activeComment.active
    ? (runtime.resolvedComments.find(
        (comment) => comment.cid === activeComment.active?.value.cid
      ) ?? activeComment.active.value)
    : null;
  const reviewVotes = useVoteState(data.reviews, reviewVoteApi);
  const handleCommentVoteStateChange = commentVotes.setVoteState;
  const handleReviewsLoaded = reviewVotes.reconcileItems;
  const handleReviewVoteStateChange = reviewVotes.setVoteState;
  const interestMarking = useInterestMarking({
    adapters: runtime.actions.interestMarking,
    loggedIn: interest.loggedIn,
    onInterestChange: setInterest,
    onInterestWritten: () =>
      setCommentsWriteRevision((revision) => revision + 1),
    onLoginRequired: requestLogin,
    subjectId: data.subjectId,
    subjectMeta: [
      data.year,
      formatHeroRuntime(data.info, data.isTV).label,
      data.info.country,
      data.info.genres.join(" / "),
    ]
      .filter(Boolean)
      .join(" · "),
    subjectPoster: data.poster,
    subjectTitle: data.title.primary,
  });
  const canVote = (): boolean => {
    if (!interest.loggedIn) {
      requestLogin("给短评点有用");
      return false;
    }
    return true;
  };
  const canReviewVote = (): boolean => interest.loggedIn;
  const requestReviewVoteAuthentication = useCallback(
    (review: Review, direction: ReviewVoteDirection): void => {
      requestLogin("给影评投票", () => {
        void (async (): Promise<void> => {
          await resumeReviewVote(
            review,
            direction,
            runtime.actions.handleReviewVote,
            reviewVotes
          );
        })();
      });
    },
    [requestLogin, reviewVotes, runtime.actions]
  );

  const { mediaSession, onUpload, refreshMediaIfNeeded, uploadModal } =
    useSubjectPhotoUpload({
      doc,
      loggedIn: interest.loggedIn,
      poster: data.poster ?? "",
      requestLogin,
      subjectId: data.subjectId,
      title: data.title.primary,
      year: data.year,
    });
  const { composeOpen, onWriteReview, optimisticReviews, reviewComposeModal } =
    useSubjectReviewCompose({
      authRevision: photoAuthRevision,
      doc,
      isTV: data.isTV,
      loggedIn: interest.loggedIn,
      poster: data.poster,
      requestLogin,
      restoreTrigger,
      subjectId: data.subjectId,
      subjectTitle: data.title.primary,
    });
  const { heroSocial, modals: socialModals } = useSubjectSocial({
    data,
    doc,
    externalRatings: runtime.externalRatings,
    interest,
    loggedIn: interest.loggedIn,
    requestLogin,
    summaryOverride: runtime.summary,
  });

  const mediaModal = activeMediaModal.active ? (
    <ModalSession request={activeMediaModal.active}>
      <SubjectMediaModal
        authRevision={photoAuthRevision}
        data={data}
        doc={doc}
        modal={activeMediaModal.active.value}
        onClose={activeMediaModal.handleClose}
        onLoginRequired={requestLogin}
      />
    </ModalSession>
  ) : null;
  const loginModal = activeLogin ? (
    <ModalSession request={activeLogin}>
      <LoginModal
        onAuthenticated={handleLoginAuthenticated}
        onClose={handleCloseLogin}
      />
    </ModalSession>
  ) : null;
  const mediaDrawerTrigger = mediaDrawer.active?.value;
  const commentsDrawerRequest = commentsDrawer.active?.value;

  const reviewsDrawerRequest = reviewsDrawer.active?.value;
  const discussionsDrawerRequest = discussionsDrawer.active;
  const reviewModal = activeReview.active ? (
    <ModalSession request={activeReview.active}>
      <ReviewContentModal
        canVote={canReviewVote}
        isAuthenticated={interest.loggedIn}
        onCommentLoginRequired={requestLogin}
        onClose={() => {
          const trigger = activeReview.active?.value.trigger;
          activeReview.handleClose();
          restoreTrigger(trigger);
        }}
        onAuthenticationRequired={requestReviewVoteAuthentication}
        onVoteStateChange={handleReviewVoteStateChange}
        onVote={runtime.actions.handleReviewVote}
        review={reviewVotes.mergeVoteState(activeReview.active.value.review)}
        voteState={reviewVotes.getVoteState(activeReview.active.value.review)}
      />
    </ModalSession>
  ) : null;

  return (
    <>
      <SubjectStickyNav
        controls={{
          account,
          loginOpen: Boolean(activeLogin),
          onLogin: () => requestLogin("查看个人主页"),
        }}
        doc={doc}
        sections={runtime.navigationSections}
        title={data.title}
      />
      <Hero
        callbacks={interestMarking.callbacks}
        data={{
          imdbId: data.info.imdb || null,
          info: data.info,
          interest,
          isTV: data.isTV,
          photos: data.photos,
          poster: data.poster,
          rankLabel: data.rankLabel,
          rating: data.rating,
          subjectId: data.subjectId,
          summary: runtime.summary,
          title: data.title,
          year: data.year,
        }}
        externalRatings={runtime.externalRatings}
        firstBroadcastPlatform={runtime.firstBroadcastPlatform}
        onOpenPoster={(src, alt) =>
          activeMediaModal.handleOpen({
            image: { alt, src },
            type: "poster",
          })
        }
        social={heroSocial}
      />
      <StreamingSection streaming={data.streaming} />
      <EpisodesSection
        episodes={runtime.episodes}
        onOpenImage={(image, trigger) =>
          activeMediaModal.handleOpen({ image, trigger, type: "poster" })
        }
      />
      <SeriesSection items={runtime.series} />
      <CastSection
        celebrities={data.celebrities}
        onOpen={(href, trigger) =>
          activeMediaModal.handleOpen({ href, trigger, type: "cast" })
        }
        subjectId={data.subjectId}
      />
      <PhotosSection
        data={{
          photos: runtime.photoResolution.photos,
          subjectId: data.subjectId,
          trailers: data.trailers,
        }}
        onOpenAll={(trigger) => {
          refreshMediaIfNeeded();
          mediaDrawer.handleOpen(trigger);
        }}
        onOpenImage={(photo, origin) => {
          const href = photoPageUrl(photo.link)?.href;
          if (href) {
            activeMediaModal.handleOpen({
              photo: {
                aspectRatio: photo.aspectRatio,
                href,
                origin,
                src: photo.thumbUrl || photo.hdUrl,
              },
              type: "photo",
            });
            return;
          }
          activeMediaModal.handleOpen({
            image: {
              alt: "剧照",
              previewSrc: photo.thumbUrl,
              src: photo.hdUrl || photo.thumbUrl,
            },
            type: "poster",
          });
        }}
        onOpenVideo={(trailer) =>
          activeMediaModal.handleOpen({ trailer, type: "video" })
        }
        resolvingPhotos={runtime.photoResolution.status === "loading"}
      />
      <CommentsSection
        canVote={canVote}
        comments={commentVotes.mergeVoteStates(runtime.resolvedComments)}
        getVoteState={commentVotes.getVoteState}
        onOpen={activeComment.handleOpen}
        onOpenAll={(href, trigger) =>
          commentsDrawer.handleOpen({ href, trigger })
        }
        onVoteStateChange={handleCommentVoteStateChange}
        onVote={runtime.actions.handleCommentVote}
        subjectId={data.subjectId}
      />
      <ReviewsSection
        canVote={canReviewVote}
        getVoteState={reviewVotes.getVoteState}
        isTV={data.isTV}
        onAuthenticationRequired={requestReviewVoteAuthentication}
        onOpen={(review) => activeReview.handleOpen({ review })}
        onOpenAll={(href, trigger) =>
          reviewsDrawer.handleOpen({ href, trigger })
        }
        onVote={runtime.actions.handleReviewVote}
        onVoteStateChange={handleReviewVoteStateChange}
        reviews={reviewVotes.mergeVoteStates(data.reviews)}
        subjectId={data.subjectId}
      />
      <DiscussionsSection
        authRevision={photoAuthRevision}
        discussions={data.discussions}
        loggedIn={interest.loggedIn}
        onLoginRequired={requestLogin}
        onOpenAll={(source, trigger) =>
          discussionsDrawer.open({ source, trigger })
        }
      />
      <RecommendationsSection recommendations={data.recommendations} />
      <DetailsSection
        data={{ awards: data.awards, info: data.info, isTV: data.isTV }}
      />
      <div class="atv-footer-spacer" />

      {/* Modals rendered outside sections to avoid ancestor transform containment */}
      {activeComment.active && activeResolvedComment ? (
        <ModalSession request={activeComment.active}>
          <CommentModal
            canVote={canVote}
            comment={commentVotes.mergeVoteState(activeResolvedComment)}
            onClose={activeComment.handleClose}
            onVoteStateChange={handleCommentVoteStateChange}
            onVote={runtime.actions.handleCommentVote}
            voteState={commentVotes.getVoteState(activeResolvedComment)}
          />
        </ModalSession>
      ) : null}
      {discussionsDrawer.render({
        authRevision: photoAuthRevision,
        doc,
        loggedIn: interest.loggedIn,
        loginModal,
        onLoginRequired: requestLogin,
        forumEpisodes: data.discussions.forumEpisodes,
        startDiscussionHref: data.discussions.startDiscussionHref,
        subjectTitle: data.title.primary,
        subjectPoster: data.poster,
        total: data.discussions.allDiscussions?.total,
      })}
      {reviewsDrawerRequest ? (
        <SubjectReviewsDrawer
          authRevision={photoAuthRevision}
          doc={doc}
          href={reviewsDrawerRequest.href}
          intro={!hasOpenedReviews}
          isTV={data.isTV}
          loggedIn={interest.loggedIn}
          onClose={() => {
            setHasOpenedReviews(true);
            reviewsDrawer.handleClose();
            restoreTrigger(reviewsDrawerRequest.trigger);
          }}
          onLoginRequired={requestLogin}
          onOpenReview={(review, trigger) =>
            activeReview.handleOpen({ review, trigger })
          }
          onReviewsLoaded={handleReviewsLoaded}
          onWrite={onWriteReview}
          optimisticReviews={optimisticReviews}
          overlayContent={
            <>
              {reviewModal}
              {reviewComposeModal}
              {loginModal}
            </>
          }
          renderVote={(review) => (
            <ReviewVoteButtons
              canVote={canReviewVote}
              onAuthenticationRequired={requestReviewVoteAuthentication}
              onStateChange={handleReviewVoteStateChange}
              onVote={runtime.actions.handleReviewVote}
              review={review}
              state={reviewVotes.getVoteState(review)}
            />
          )}
          suspended={[activeReview.active, composeOpen, activeLogin].some(
            Boolean
          )}
        />
      ) : (
        reviewModal
      )}
      {commentsDrawerRequest ? (
        <SubjectCommentsDrawer
          authRevision={photoAuthRevision + commentsWriteRevision}
          doc={doc}
          href={commentsDrawerRequest.href}
          intro={!hasOpenedComments}
          loggedIn={interest.loggedIn}
          onClose={() => {
            setHasOpenedComments(true);
            commentsDrawer.handleClose();
            requestAnimationFrame(() =>
              commentsDrawerRequest.trigger.focus({ preventScroll: true })
            );
          }}
          onLoginRequired={requestLogin}
          onWrite={(trigger) =>
            interestMarking.callbacks.handleOpenInterest(interest, {
              action: "写短评",
              status: "collect",
              trigger,
            })
          }
          overlayContent={
            <>
              {interestMarking.form}
              {loginModal}
            </>
          }
          renderVote={(comment, disabled) => (
            <CommentVoteButton
              canVote={canVote}
              className="atv-comments-drawer-row-vote"
              comment={comment}
              disabled={disabled}
              onStateChange={(state, options) =>
                handleCommentVoteStateChange(comment, state, options)
              }
              onVote={runtime.actions.handleCommentVote}
              state={commentVotes.getVoteState(comment)}
            />
          )}
          suspended={Boolean(activeLogin || interestMarking.form)}
        />
      ) : null}
      {mediaDrawerTrigger ? (
        <MediaDrawer
          onClose={() => {
            mediaDrawer.handleClose();
            requestAnimationFrame(() =>
              mediaDrawerTrigger.focus({ preventScroll: true })
            );
          }}
          onOpenPhoto={(photo, category, origin) =>
            activeMediaModal.handleOpen({
              category,
              photo: { ...photo, origin },
              type: "photo",
            })
          }
          onOpenTrailer={(trailer, trailers, origin) =>
            activeMediaModal.handleOpen({
              origin,
              trailer,
              trailers,
              type: "video",
            })
          }
          onUpload={onUpload}
          overlayContent={
            <>
              {mediaModal}
              {uploadModal}
              {loginModal}
            </>
          }
          session={mediaSession}
          subjectId={data.subjectId}
          suspended={[activeMediaModal.active, uploadModal, activeLogin].some(
            Boolean
          )}
        />
      ) : (
        <>
          {mediaModal}
          {outsideDrawer(
            <>
              {socialModals}
              {loginModal}
            </>,
            commentsDrawerRequest,
            reviewsDrawerRequest,
            discussionsDrawerRequest
          )}
        </>
      )}
      {commentsDrawerRequest ? null : interestMarking.form}
    </>
  );
};

export { SubjectPage };
