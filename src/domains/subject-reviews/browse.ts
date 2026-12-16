import {
  ratingDistribution,
  ratingScoreCounts,
  scoreOf,
} from "@/shared/utils/rating-bands";
import type { ScoreFilterKey } from "@/shared/utils/rating-bands";

import type { SubjectReview, SubjectReviewsBrowseOption } from "./domain";

type SearchableReview = Pick<SubjectReview, "title" | "content" | "stars"> & {
  author: Pick<SubjectReview["author"], "name">;
};

const normalize = (value: string): string =>
  value.normalize("NFKC").toLowerCase();

const searchReviews = <Review extends SearchableReview>(
  reviews: readonly Review[],
  query: string,
  score: ScoreFilterKey
): Review[] => {
  const words = normalize(query).split(/\s+/u).filter(Boolean);
  return reviews.filter(({ author, content, stars, title }) => {
    if (score !== "all" && scoreOf(stars) !== score) {
      return false;
    }
    const text = normalize(`${title} ${author.name} ${content}`);
    return words.every((word) => text.includes(word));
  });
};

const ratingsOf = (reviews: readonly { stars: number }[]) =>
  reviews.map(({ stars }) => ({ rating: stars }));

const reviewDistribution = (
  reviews: readonly { stars: number }[],
  score: ScoreFilterKey
) => ratingDistribution(ratingsOf(reviews), score);

const reviewScoreCounts = (
  reviews: readonly SubjectReview[],
  options: readonly SubjectReviewsBrowseOption[],
  total: number | undefined
) => {
  const samples = ratingScoreCounts(ratingsOf(reviews));
  const official = new Map(
    options.map((option) => [option.value, option.count])
  );
  const count = (...stars: string[]): number | undefined => {
    const values = stars.map((star) => official.get(star));
    return values.every((value) => value !== undefined)
      ? values.reduce((sum, value) => sum + value, 0)
      : undefined;
  };
  return {
    all: total ?? samples.all,
    h: count("4", "5") ?? samples.h,
    l: count("1", "2") ?? samples.l,
    m: count("3") ?? samples.m,
  };
};

export { reviewDistribution, reviewScoreCounts, searchReviews };
