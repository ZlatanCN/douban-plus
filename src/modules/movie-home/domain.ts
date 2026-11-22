type WebLink = {
  href: string;
  label: string;
};

type MovieHomeMovie = {
  poster: string | null;
  rating: string | null;
  subjectHref: string;
  ticketHref: string | null;
  title: string;
};

type MovieHomeRank = {
  href: string;
  rank: string;
  title: string;
};

type MovieHomeListItem = {
  href: string;
  recommendations: string;
  title: string;
};

type MovieHomeRecommendation = {
  href: string;
  image: string;
  summary: string;
  title: string;
};

type MovieHomeRecentHotTag = {
  category: string;
  label: string;
  type: string;
};

type MovieHomeRecentHotItem = {
  episodesInfo: string | null;
  href: string;
  isNew: boolean;
  poster: string | null;
  rating: string | null;
  title: string;
};

type MovieHomeRecentHotSection = {
  initialTag: string;
  items: MovieHomeRecentHotItem[];
  kind: "movie" | "tv";
  more: WebLink;
  tags: [MovieHomeRecentHotTag, ...MovieHomeRecentHotTag[]];
  title: string;
};

type MovieHomeReview = {
  author: WebLink;
  fullTextHref: string;
  href: string;
  id: string;
  poster: string | null;
  subject: WebLink;
  summary: string;
  title: string;
};

type MovieHomeSearchSuggestion = {
  destinationUrl: string;
  episode: string | null;
  id: string;
  imageUrl: string | null;
  kind: "celebrity" | "subject";
  originalTitle: string | null;
  title: string;
  year: string | null;
};

type MovieHomeData = {
  hotMovies: {
    nowPlaying: WebLink;
    movies: MovieHomeMovie[];
    upcoming: WebLink;
  };
  lists: {
    items: MovieHomeListItem[];
  } | null;
  navigation: WebLink[];
  ranking: {
    explanation: WebLink | null;
    items: MovieHomeRank[];
    more: WebLink;
  } | null;
  recommendations: {
    items: MovieHomeRecommendation[];
  } | null;
  recentHot: {
    movies: MovieHomeRecentHotSection | null;
    tv: MovieHomeRecentHotSection | null;
  };
  reviews: {
    items: MovieHomeReview[];
    latest: WebLink;
    more: WebLink;
  } | null;
  search: {
    action: string;
    categoryName: string;
    categoryValue: string;
    queryName: string;
  };
};

export type {
  MovieHomeData,
  MovieHomeListItem,
  MovieHomeMovie,
  MovieHomeRank,
  MovieHomeRecentHotItem,
  MovieHomeRecentHotSection,
  MovieHomeRecentHotTag,
  MovieHomeRecommendation,
  MovieHomeReview,
  MovieHomeSearchSuggestion,
  WebLink,
};
