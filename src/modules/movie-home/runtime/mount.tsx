import { render } from "preact";

import { extractMovieHome } from "@/modules/movie-home/extract/page";
import { createMovieHomePaging } from "@/modules/movie-home/paging";
import { installEnhancedRoot } from "@/shared/runtime/enhanced-document";
import type { PageLocation, PageMount } from "@/shared/runtime/page-mount";
import {
  enhancedPageRoutes,
  matchesPageRoute,
} from "@/shared/runtime/page-routes";

import { MovieHomePageRuntime } from "./page-runtime";
import { getMovieHomePage, storeMovieHomePage } from "./paging-history";

const isMovieHome = (location: PageLocation): boolean =>
  matchesPageRoute(enhancedPageRoutes.movieHome, location);

const mountMovieHome = (doc: Document = document): void => {
  if (doc.querySelector("#atv-douban-root")) {
    return;
  }

  const data = extractMovieHome(doc);
  if (!data) {
    console.warn("[ATV-Douban] 电影首页数据提取失败，保留原生页面");
    return;
  }

  const paging = createMovieHomePaging(data.hotMovies.movies.length);
  const history = doc.defaultView?.history ?? window.history;
  const installed = installEnhancedRoot(doc, (root) =>
    render(
      <MovieHomePageRuntime
        data={data}
        doc={doc}
        initialPage={getMovieHomePage(history, paging.clampPage)}
        onHotMoviePageChange={(page) => storeMovieHomePage(history, page)}
      />,
      root
    )
  );
  if (!installed) {
    console.warn("[ATV-Douban] 电影首页挂载失败，保留原生页面");
  }
};

const movieHomePage: PageMount = {
  matches: isMovieHome,
  mount: mountMovieHome,
};

export { isMovieHome, mountMovieHome, movieHomePage };
