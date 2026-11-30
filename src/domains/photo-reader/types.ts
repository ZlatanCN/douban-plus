type PhotoCommentReply = {
  author: string;
  authorHref: string;
  content: string;
};

type PhotoCommentReplyTarget = {
  author: string;
  cid: string;
  content: string;
  start: number;
};

type PhotoComment = {
  author: string;
  authorHref: string;
  avatarSrc: string;
  content: string;
  id: string;
  replies: PhotoCommentReply[];
  start: number;
  time: string;
};

type PhotoCommentForm =
  | {
      action: string;
      ck: string;
      kind: "legacy";
      pageHref: string;
      start: string;
    }
  | { kind: "rexxar"; pageHref: string };

type PhotoFavoriteAction = {
  count: number;
  fields: Record<string, string>;
  isLiked: boolean;
};

type PhotoRecommendationForm = {
  action: string;
  broadcastDefault: boolean;
  broadcastValue: string;
  ck: string;
  count: number;
  description: string;
  maxLength: number;
  pageHref: string;
  photoId: string;
  redir: string;
  targetType: string;
  title: string;
};

type PhotoPagination = {
  lastPageHref: string;
  nextPageHref: string;
  pageCount: number;
  pageNumber: number;
  totalComments: number | null;
};

type PhotoDetail = {
  commentForm: PhotoCommentForm | null;
  comments: PhotoComment[];
  favoriteAction: PhotoFavoriteAction | null;
  fullImageSrc: string;
  loginHref: string;
  pageHref: string;
  pagination: PhotoPagination;
  previewSrc: string;
  recommendationForm: PhotoRecommendationForm | null;
};

export type {
  PhotoComment,
  PhotoCommentForm,
  PhotoCommentReply,
  PhotoCommentReplyTarget,
  PhotoDetail,
  PhotoFavoriteAction,
  PhotoPagination,
  PhotoRecommendationForm,
};
