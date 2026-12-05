import { useState } from "preact/hooks";

import { postReviewVote, ReviewContentModal } from "@/domains/review-reader";
import type { Review } from "@/domains/review-reader";
import type {
  MovieHomeData,
  MovieHomeReview,
} from "@/modules/movie-home/domain";
import { IconArrow } from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";
import { Stars } from "@/shared/components/common/stars";
import { Section } from "@/shared/components/layout/section";
import { LoginModal } from "@/shared/components/login-modal";
import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";
import { getCk } from "@/shared/utils/request";

const readerReview = (source: MovieHomeReview): Review => ({
  avatar: "",
  content: source.summary,
  id: source.id,
  link: source.author.href,
  name: source.author.label,
  ratingWord: "",
  spoiler: false,
  stars: source.stars,
  time: "",
  title: source.title,
  usefulCount: 0,
  uselessCount: 0,
});

type ReviewsProps = {
  reviews: NonNullable<MovieHomeData["reviews"]>;
};

const MovieHomeReviewCard = ({
  featured = false,
  onOpen,
  review,
}: {
  featured?: boolean;
  onOpen: (review: MovieHomeReview) => void;
  review: MovieHomeReview;
}) => {
  const open = (): void => onOpen(review);
  return (
    <article class={`atv-movie-home-review${featured ? " is-featured" : ""}`}>
      {review.poster ? (
        <SafeImage
          alt=""
          className="atv-movie-home-review-poster"
          fallback={null}
          src={review.poster}
        />
      ) : null}
      <div class="atv-movie-home-review-copy">
        <header class="atv-movie-home-review-header">
          <h3>
            <button
              aria-haspopup="dialog"
              class="atv-movie-home-review-title"
              onClick={open}
              type="button"
            >
              {review.title}
            </button>
          </h3>
          <p class="atv-movie-home-review-meta">
            <a href={review.author.href}>{review.author.label}</a>
            <span>
              评论 <a href={review.subject.href}>{review.subject.label}</a>
            </span>
            {review.stars > 0 ? (
              <span>
                <span class="atv-sr-only">
                  {`作者评分 ${review.stars} 星，满分 5 星`}
                </span>
                <Stars
                  className="atv-movie-home-review-stars"
                  outOfFive
                  score={review.stars}
                />
              </span>
            ) : null}
          </p>
        </header>
        <p class="atv-movie-home-review-excerpt">{review.summary}</p>
        <button
          aria-haspopup="dialog"
          class="atv-movie-home-review-open"
          onClick={open}
          type="button"
        >
          阅读全文
          <IconArrow />
        </button>
      </div>
    </article>
  );
};

const Reviews = ({ reviews }: ReviewsProps) => {
  const activeReview = useModalRequest<MovieHomeReview>();
  const login = useModalRequest<{ action: string; resumeVote?: () => void }>();
  const [loggedIn, setLoggedIn] = useState(() => Boolean(getCk()));
  const selected = activeReview.active;
  const [featured, ...remaining] = reviews.items;
  if (!featured) {
    return null;
  }
  const openReview = (review: MovieHomeReview): void => {
    setLoggedIn(Boolean(getCk()));
    activeReview.handleOpen(review);
  };

  return (
    <>
      <Section
        actions={
          <>
            <a
              class="atv-section-more"
              href={reviews.more.href}
              rel="noopener"
              target="_blank"
            >
              更多热门影评 →
            </a>
            <a
              class="atv-section-more"
              href={reviews.latest.href}
              rel="noopener"
              target="_blank"
            >
              新片影评 →
            </a>
          </>
        }
        id="atv-movie-home-reviews"
        title="最受欢迎的影评"
      >
        <div class="atv-movie-home-reviews">
          <MovieHomeReviewCard featured onOpen={openReview} review={featured} />
          {remaining.length ? (
            <div class="atv-movie-home-review-list">
              {remaining.map((review) => (
                <MovieHomeReviewCard
                  key={review.href}
                  onOpen={openReview}
                  review={review}
                />
              ))}
            </div>
          ) : null}
        </div>
      </Section>
      {selected ? (
        <ModalSession request={selected}>
          <ReviewContentModal
            canVote={() => loggedIn}
            isAuthenticated={loggedIn}
            key={selected.value.id}
            onAuthenticationRequired={(_review, _direction, resumeVote) =>
              login.handleOpen({ action: "给影评投票", resumeVote })
            }
            onClose={activeReview.handleClose}
            onCommentLoginRequired={(action) => login.handleOpen({ action })}
            onVote={(rid, direction) =>
              postReviewVote(
                new URL(selected.value.subject.href).pathname.split("/")[2] ??
                  "",
                rid,
                direction
              )
            }
            review={readerReview(selected.value)}
          />
        </ModalSession>
      ) : null}
      {login.active ? (
        <ModalSession request={login.active}>
          <LoginModal
            action={login.active.value.action}
            onAuthenticated={() => {
              setLoggedIn(true);
              login.active?.value.resumeVote?.();
              login.handleClose();
            }}
            onClose={login.handleClose}
          />
        </ModalSession>
      ) : null}
    </>
  );
};

export { Reviews };
