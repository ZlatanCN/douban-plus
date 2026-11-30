type MediaCommentReply = {
  author: string;
  authorHref: string;
  content: string;
};

type MediaCommentReplyTarget = {
  author: string;
  cid: string;
  content: string;
  start: number;
};

type MediaComment = {
  author: string;
  authorHref: string;
  avatarSrc: string;
  content: string;
  id: string;
  replies: MediaCommentReply[];
  start: number;
  time: string;
};

type MediaCommentForm =
  | {
      action: string;
      ck: string;
      kind: "legacy";
      pageHref: string;
      start: string;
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
  MediaResponseData,
};
