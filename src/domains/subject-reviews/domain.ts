type SubjectReviewAuthor = {
  avatar: string | null;
  href: string | null;
  name: string;
};

type SubjectReviewReply = {
  href: string;
  label: string;
};

type SubjectReview = {
  author: SubjectReviewAuthor;
  content: string;
  href: string;
  id: string;
  ratingWord: string;
  reply: SubjectReviewReply | null;
  spoiler: boolean;
  stars: number;
  time: string;
  title: string;
  usefulCount: number;
  uselessCount: number;
  votedDirection?: "up" | "down";
};

type SubjectReviewsBrowseOption = {
  active: boolean;
  count?: number;
  href: string;
  label: string;
  value: string;
};

type SubjectReviewsPaginationLink = {
  active: boolean;
  href: string | null;
  label: string;
};

type SubjectReviewsPageData = {
  next?: string;
  pagination: SubjectReviewsPaginationLink[];
  ratings: SubjectReviewsBrowseOption[];
  reviewKind: "影评" | "剧评";
  reviews: SubjectReview[];
  sorts: SubjectReviewsBrowseOption[];
  subjectHref: string;
  subjectId: string;
  title: string;
  total?: number;
  writeHref: string;
};

type ReviewSortKey = "hot" | "new" | "follows";

export type {
  ReviewSortKey,
  SubjectReview,
  SubjectReviewAuthor,
  SubjectReviewReply,
  SubjectReviewsBrowseOption,
  SubjectReviewsPageData,
  SubjectReviewsPaginationLink,
};
