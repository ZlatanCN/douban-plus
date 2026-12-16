import type {
  InterestMarkingActions,
  Comment,
  Photo,
  ReviewVoteCallback,
  SeriesItem,
} from "@/modules/subject/domain";
import type { SeasonEpisode } from "@/modules/subject/episodes/types";
import type { RatingResultMap } from "@/modules/subject/resolve/types";
import type { StickyNavigationSection } from "@/shared/components/layout";
import type { CommentVoteResult } from "@/shared/voting/post-comment-vote";

type CommentVoteCallback = (cid: string) => Promise<CommentVoteResult>;

type ResolvedPhoto = Photo & {
  aspectRatio: number;
};

type PhotoResolution = {
  photos: ResolvedPhoto[];
  status: "loading" | "ready";
};

type ResolvedSeriesItem = SeriesItem & {
  isCurrent: boolean;
};

type SubjectPageRuntime = {
  actions: {
    interestMarking: InterestMarkingActions;
    handleCommentVote: CommentVoteCallback;
    handleReviewVote: ReviewVoteCallback;
  };
  episodes: readonly SeasonEpisode[];
  externalRatings: RatingResultMap | null;
  firstBroadcastPlatform: string | null;
  navigationSections: readonly StickyNavigationSection[];
  photoResolution: PhotoResolution;
  resolvedComments: Comment[];
  series: ResolvedSeriesItem[];
  summary: string | null;
};

export type {
  CommentVoteCallback,
  PhotoResolution,
  ResolvedPhoto,
  ResolvedSeriesItem,
  SubjectPageRuntime,
};
