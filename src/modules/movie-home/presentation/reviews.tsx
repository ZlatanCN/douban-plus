import { ReviewContentModal } from "@/domains/review-reader";
import type { Review } from "@/domains/review-reader";
import type {
  MovieHomeData,
  MovieHomeReview,
} from "@/modules/movie-home/domain";
import { Section } from "@/shared/components/layout/section";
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
  stars: 0,
  time: "",
  title: source.title,
  usefulCount: 0,
  uselessCount: 0,
});

type ReviewsProps = {
  reviews: NonNullable<MovieHomeData["reviews"]>;
};

const Reviews = ({ reviews }: ReviewsProps) => {
  const activeReview = useModalRequest<Review>();
  if (reviews.items.length === 0) {
    return null;
  }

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
          {reviews.items.map((review) => {
            const readerData = readerReview(review);
            const openReview = (): void => activeReview.handleOpen(readerData);
            return (
              <article class="atv-movie-home-review" key={review.href}>
                {review.poster ? (
                  <img alt="" loading="lazy" src={review.poster} />
                ) : null}
                <div>
                  <h3>
                    <button
                      aria-haspopup="dialog"
                      class="atv-movie-home-review-title"
                      onClick={openReview}
                      type="button"
                    >
                      {review.title}
                    </button>
                  </h3>
                  <p class="atv-movie-home-review-meta">
                    <a href={review.author.href}>{review.author.label}</a>
                    <span>评论</span>
                    <a href={review.subject.href}>{review.subject.label}</a>
                  </p>
                  <p class="atv-movie-home-review-excerpt">{review.summary}</p>
                  <button
                    aria-haspopup="dialog"
                    class="atv-movie-home-review-open"
                    onClick={openReview}
                    type="button"
                  >
                    阅读全文
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </Section>
      {activeReview.active ? (
        <ModalSession request={activeReview.active}>
          <ReviewContentModal
            onClose={activeReview.handleClose}
            review={activeReview.active.value}
            showVotes={false}
          />
        </ModalSession>
      ) : null}
    </>
  );
};

export { Reviews };
