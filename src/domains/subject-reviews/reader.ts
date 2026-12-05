import type { Review } from "@/domains/review-reader";

import type { SubjectReview } from "./domain";

const reviewFromDirectory = (review: SubjectReview): Review => ({
  avatar: review.author.avatar ?? "",
  content: review.content,
  id: review.id,
  link: review.author.href ?? "",
  name: review.author.name,
  ratingWord: review.ratingWord,
  reply: review.reply,
  reviewUrl: review.href,
  spoiler: review.spoiler,
  stars: review.stars,
  time: review.time,
  title: review.title,
  usefulCount: review.usefulCount,
  uselessCount: review.uselessCount,
  ...(review.votedDirection
    ? { voted: review.votedDirection === "up" ? "useful" : "useless" }
    : {}),
});

export { reviewFromDirectory };
