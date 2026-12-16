type MediaCommentReply = {
  author: string;
  authorHref: string;
  content: string;
  images?: string[];
};

type MediaCommentReplyTarget = {
  author: string;
  cid: string;
  content: string;
  start: number;
};

type MediaCommentVote = { count: number; liked: boolean };

type MediaComment = {
  author: string;
  authorHref: string;
  avatarSrc: string;
  content: string;
  id: string;
  images?: string[];
  replies: MediaCommentReply[];
  start: number;
  time: string;
  vote?: MediaCommentVote;
};

type MediaCommentForm =
  | {
      action: string;
      ck: string;
      imageAccept?: string;
      kind: "legacy";
      pageHref: string;
      start: string;
      syncToBroadcast?: boolean;
    }
  | { kind: "rexxar"; pageHref: string };

type MediaPagination = {
  lastPageHref: string;
  nextPageHref: string;
  pageCount: number;
  pageNumber: number;
  totalComments: number | null;
};

type MediaResponseData = {
  commentForm: MediaCommentForm | null;
  comments: MediaComment[];
  loginHref: string;
  pageHref: string;
  pagination: MediaPagination;
};

export type {
  MediaComment,
  MediaCommentForm,
  MediaCommentReply,
  MediaCommentReplyTarget,
  MediaCommentVote,
  MediaResponseData,
};
