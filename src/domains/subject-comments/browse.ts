import { scoreOf } from "@/shared/utils/rating-bands";

import type { ScoreFilterKey, SubjectComment } from "./domain";

const normalize = (value: string): string =>
  value.normalize("NFKC").toLowerCase().trim();

const searchComments = (
  comments: readonly SubjectComment[],
  query: string,
  score: ScoreFilterKey
): SubjectComment[] => {
  const words = normalize(query).split(/\s+/u).filter(Boolean);
  return comments.filter((comment) => {
    if (score !== "all" && scoreOf(comment.rating) !== score) {
      return false;
    }
    const text = normalize(`${comment.author.name} ${comment.content}`);
    return words.every((word) => text.includes(word));
  });
};

export { searchComments };
