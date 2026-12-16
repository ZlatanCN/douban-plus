import type { MediaResponseData } from "@/shared/components/media-responses/types";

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

type PhotoDetail = MediaResponseData & {
  favoriteAction: PhotoFavoriteAction | null;
  fullImageSrc: string;
  previewSrc: string;
  recommendationForm: PhotoRecommendationForm | null;
};

export type { PhotoDetail, PhotoFavoriteAction, PhotoRecommendationForm };
