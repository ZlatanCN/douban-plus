type ReviewTextBlockType = "p" | "h2" | "h3" | "h4" | "quote";

type ReviewTextBlock = {
  html: string;
  id: string;
  type: ReviewTextBlockType;
};

type ReviewImageBlock = {
  caption: string;
  error?: string;
  id: string;
  layout: "standard" | "full";
  photoId?: string;
  progress: number;
  src: string;
  status: "uploading" | "done" | "error";
  type: "image";
};

type ReviewVideoBlock = {
  caption: string;
  cover: string;
  flashHtml: string | null;
  html5VideoUrl: string | null;
  id: string;
  mp4VideoUrl: string | null;
  poster: string;
  siteNameCn: string;
  supportHttps: boolean;
  title: string;
  type: "video";
  url: string;
};

type ReviewSubjectType =
  | "movie"
  | "tv"
  | "book"
  | "music"
  | "game"
  | "drama"
  | "event";

type ReviewSubjectBlock = {
  cover: string;
  digestType?: string;
  id: string;
  ratingReason: string;
  ratingValue: number | null;
  subjectId: string;
  subjectType: ReviewSubjectType | string;
  summary: string;
  title: string;
  type: "subject";
  url: string;
};

type ReviewSeparatorBlock = {
  id: string;
  type: "separator";
};

type ReviewComposeBlock =
  | ReviewTextBlock
  | ReviewImageBlock
  | ReviewVideoBlock
  | ReviewSubjectBlock
  | ReviewSeparatorBlock;

type ReviewComposeDocument = {
  aiGenerated: boolean;
  blocks: ReviewComposeBlock[];
  donate: boolean;
  intro: string;
  original: boolean;
  rating: number;
  showIntro: boolean;
  spoiler: boolean;
  title: string;
};

type ReviewComposeSubjectInfo = {
  cover: string;
  id: string;
  isReleased: boolean;
  subtype: string;
  summary: string;
  title: string;
  url: string;
};

type ReviewComposeUserInfo = {
  avatar: string;
  id: string;
  name: string;
};

type ReviewComposeSession = {
  canDonate: boolean;
  captchaId: string;
  captchaImage: string;
  ck: string;
  needCaptcha: boolean;
  needSpoiler: boolean;
  reviewId: string | null;
  siteCookieName: string;
  siteCookieValue: string;
  spoilerLabel: string;
  subject: ReviewComposeSubjectInfo;
  user: ReviewComposeUserInfo;
};

type SubjectSuggestItem = {
  cover: string;
  id: string;
  rating: { reason: string; value: number } | null;
  summary: string;
  title: string;
  type: string;
  url: string;
};

type VideoInfoResult = {
  caption: string;
  cover: string;
  flashHtml: string | null;
  html5VideoUrl: string | null;
  mp4VideoUrl: string | null;
  poster: string;
  siteNameCn: string;
  supportHttps: boolean;
  title: string;
  url: string;
};

export type {
  ReviewComposeBlock,
  ReviewComposeDocument,
  ReviewComposeSession,
  ReviewComposeSubjectInfo,
  ReviewComposeUserInfo,
  ReviewImageBlock,
  ReviewSeparatorBlock,
  ReviewSubjectBlock,
  ReviewSubjectType,
  ReviewTextBlock,
  ReviewTextBlockType,
  ReviewVideoBlock,
  SubjectSuggestItem,
  VideoInfoResult,
};
