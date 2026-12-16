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

type MovieHomeSubjectAbstract = {
  actors: string[];
  directors: string[];
  duration: string;
  playable: boolean;
  region: string;
  shortComment: { author: string; content: string } | null;
  types: string[];
  year: string;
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
  stars: number;
  subject: WebLink;
  summary: string;
  title: string;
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
  MovieHomeSubjectAbstract,
  WebLink,
};
