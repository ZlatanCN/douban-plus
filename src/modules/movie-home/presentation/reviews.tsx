import { postReviewVote, ReviewContentModal } from "@/domains/review-reader";
import type { Review } from "@/domains/review-reader";
import type {
  MovieHomeData,
  MovieHomeReview,
} from "@/modules/movie-home/domain";
import { IconArrow } from "@/shared/components/common/icons";
import { PosterImage } from "@/shared/components/common/poster-image";
import { Stars } from "@/shared/components/common/stars";
import { SectionMore } from "@/shared/components/layout/section";
import { ModalSession } from "@/shared/components/modal";
import { useModalRequest } from "@/shared/hooks/use-modal-request";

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
  loggedIn: boolean;
  onLogin: (resumeVote?: () => void) => void;
  refreshSession: () => void;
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
  const poster = review.poster ? (
    <div class="atv-movie-home-review-poster">
      <PosterImage alt="" poster={review.poster} />
    </div>
  ) : null;
  const open = (): void => onOpen(review);
  return (
    <article
      class={`atv-movie-home-review ${featured ? "atv-movie-home-broadsheet-lead" : "atv-movie-home-broadsheet-col"}`}
    >
      {featured && poster}
      <div class="atv-movie-home-review-copy">
        <header
          class={featured ? undefined : "atv-movie-home-broadsheet-col-head"}
        >
          {!featured && poster}
          <div>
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
          </div>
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

const Reviews = ({
  reviews,
  loggedIn,
  onLogin,
  refreshSession,
}: ReviewsProps) => {
  const activeReview = useModalRequest<MovieHomeReview>();
  const selected = activeReview.active;
  const [featured, ...remaining] = reviews.items;
  if (!featured) {
    return null;
  }
  const openReview = (review: MovieHomeReview): void => {
    refreshSession();
    activeReview.handleOpen(review);
  };

  return (
    <>
      <section
        class="atv-movie-home-section"
        id="atv-movie-home-reviews"
        tabIndex={-1}
        aria-labelledby="atv-movie-home-reviews-heading"
      >
        <div class="atv-movie-home-section-heading">
          <h2 id="atv-movie-home-reviews-heading">最受欢迎的影评</h2>
          <div class="atv-movie-home-review-links">
            <SectionMore href={reviews.more.href} text="更多热门影评 →" />
            <SectionMore href={reviews.latest.href} text="新片影评 →" />
          </div>
        </div>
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
      </section>
      {selected ? (
        <ModalSession request={selected}>
          <ReviewContentModal
            canVote={() => loggedIn}
            isAuthenticated={loggedIn}
            key={selected.value.id}
            onAuthenticationRequired={(_review, _direction, resumeVote) =>
              onLogin(resumeVote)
            }
            onClose={activeReview.handleClose}
            onCommentLoginRequired={() => onLogin()}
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
    </>
  );
};

export { Reviews };
