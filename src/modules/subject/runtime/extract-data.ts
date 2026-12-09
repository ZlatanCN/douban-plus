import type { DoubanData } from "@/modules/subject/domain";
import { extractAwards } from "@/modules/subject/extract/awards";
import {
  extractPoster,
  extractSubjectId,
  extractTitle,
  extractYear,
} from "@/modules/subject/extract/basic";
import { extractDiscussions } from "@/modules/subject/extract/discussions";
import { extractInfo } from "@/modules/subject/extract/info";
import {
  extractCelebrities,
  extractPhotos,
  extractTrailers,
} from "@/modules/subject/extract/media";
import { extractRankLabel } from "@/modules/subject/extract/rank-label";
import {
  extractRating,
  extractSummary,
} from "@/modules/subject/extract/rating";
import { extractReviews } from "@/modules/subject/extract/reviews";
import { extractSeries } from "@/modules/subject/extract/series";
import { extractSubjectShareForData } from "@/modules/subject/extract/share";
import {
  extractComments,
  extractRecommendations,
} from "@/modules/subject/extract/social";
import { extractStreaming } from "@/modules/subject/extract/streaming";
import { extractInterestState } from "@/shared/components/interest-form/extract-douban-interest";

const isTVInfo = (info: DoubanData["info"]): boolean =>
  !!(info.episodes || info.seasons || info.episodeRuntime || info.firstAired);

const extractDoubanData = (doc: Document, sessionCk?: string): DoubanData => {
  const info = extractInfo(doc);
  const isTV = isTVInfo(info);
  const poster = extractPoster(doc);
  const rating = extractRating(doc);
  const subjectId = extractSubjectId(doc);
  const title = extractTitle(doc);
  const year = extractYear(doc);
  const summary = extractSummary(doc);

  return {
    awards: extractAwards(doc),
    celebrities: extractCelebrities(doc),
    comments: extractComments(doc),
    discussions: extractDiscussions(doc),
    info,
    interest: extractInterestState(doc, sessionCk),
    isTV,
    photos: extractPhotos(doc),
    poster,
    rankLabel: extractRankLabel(doc),
    rating,
    recommendations: extractRecommendations(doc),
    reviews: extractReviews(doc),
    series: extractSeries(doc),
    share: extractSubjectShareForData(doc, {
      info,
      poster,
      rating,
      subjectId,
      title,
      year,
    }),
    streaming: extractStreaming(doc),
    subjectId,
    summary,
    title,
    trailers: extractTrailers(doc),
    year,
  };
};

export { extractDoubanData };
