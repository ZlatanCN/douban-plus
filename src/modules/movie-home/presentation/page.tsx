import type { MovieHomeData } from "@/modules/movie-home/domain";
import { StickyNav } from "@/shared/components/layout";
import type { StickyNavigationSection } from "@/shared/components/layout";

import { HotMovies } from "./hot-movies";
import { Lists } from "./lists";
import { Ranking } from "./ranking";
import { RecentHotSection } from "./recent-hot-section";
import { Recommendations } from "./recommendations";
import { Reviews } from "./reviews";

type MovieHomePageProps = {
  data: MovieHomeData;
  doc: Document;
  initialPage: number;
  onHotMoviePageChange: (page: number) => void;
  sections: readonly StickyNavigationSection[];
};

const MovieHomePage = ({
  data,
  doc,
  initialPage,
  onHotMoviePageChange,
  sections,
}: MovieHomePageProps) => (
  <div class="atv-movie-home">
    <StickyNav
      className="atv-movie-home-sticky-nav"
      doc={doc}
      sections={sections}
      title="豆瓣电影"
    />
    <header class="atv-movie-home-header">
      <a class="atv-movie-home-brand" href="https://movie.douban.com/">
        豆瓣电影
      </a>
      <nav aria-label="豆瓣电影导航" class="atv-movie-home-nav">
        <ul>
          {data.navigation.map((link) => (
            <li key={link.href}>
              <a href={link.href}>{link.label}</a>
            </li>
          ))}
        </ul>
      </nav>
    </header>

    <main>
      <HotMovies
        data={data.hotMovies}
        initialPage={initialPage}
        onPageChange={onHotMoviePageChange}
      />
      {data.recentHot.movies ? (
        <RecentHotSection section={data.recentHot.movies} />
      ) : null}
      {data.recentHot.tv ? (
        <RecentHotSection section={data.recentHot.tv} />
      ) : null}
      {data.ranking ? <Ranking ranking={data.ranking} /> : null}
      {data.lists ? <Lists lists={data.lists} /> : null}
      {data.recommendations ? (
        <Recommendations recommendations={data.recommendations} />
      ) : null}
      {data.reviews ? <Reviews reviews={data.reviews} /> : null}
    </main>
  </div>
);

export { MovieHomePage };
