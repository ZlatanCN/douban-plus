import type { PageLocation } from "./page-mount";

type PageRoute = {
  hostname: string;
  path: RegExp;
  exclude?: RegExp;
};

const movieHostname = "movie.douban.com";
const enhancedPageRoutes = {
  movieHome: { hostname: movieHostname, path: /^\/$/u },
  people: {
    exclude: /^\/people\/(?:mine|new|settings)\/?$/iu,
    hostname: "www.douban.com",
    path: /^\/people\/[^/]+\/?$/u,
  },
  personage: { hostname: "www.douban.com", path: /^\/personage\/\d+\/?$/u },
  subject: { hostname: movieHostname, path: /^\/subject\/[^/]+\/?$/u },
  subjectAllPhotos: {
    hostname: movieHostname,
    path: /^\/subject\/\d+\/all_photos\/?$/u,
  },
  subjectCelebrities: {
    hostname: movieHostname,
    path: /^\/subject\/\d+\/celebrities\/?$/u,
  },
  subjectComments: {
    hostname: movieHostname,
    path: /^\/subject\/(?<id>\d+)\/comments\/?$/u,
  },
  subjectReviews: {
    hostname: movieHostname,
    path: /^\/subject\/\d+\/reviews\/?$/u,
  },
} satisfies Record<string, PageRoute>;

const matchesPageRoute = (
  { exclude, hostname, path }: PageRoute,
  location: PageLocation
): boolean =>
  location.hostname === hostname &&
  path.test(location.pathname) &&
  !exclude?.test(location.pathname);

export { enhancedPageRoutes, matchesPageRoute };
