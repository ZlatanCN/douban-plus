import { useState, useEffect } from "preact/hooks";

import type { MovieHomeData } from "@/modules/movie-home/domain";
import { StickyNav } from "@/shared/components/layout";
import type { StickyNavigationSection } from "@/shared/components/layout";
import { AccountTrigger } from "@/shared/components/layout/account-trigger";
import { SearchTrigger } from "@/shared/components/layout/search/search-trigger";
import { LoginModal } from "@/shared/components/login-modal";
import { hasAuthenticatedSession } from "@/shared/components/login-modal/login-session";
import { ModalSession } from "@/shared/components/modal";
import { useAccount } from "@/shared/hooks/use-account";
import { useModalRequest } from "@/shared/hooks/use-modal-request";
import { stickyNavPreference } from "@/shared/runtime/sticky-nav-preference";

import { HotMovies } from "./hot-movies";
import { Lists } from "./lists";
import { useChapterReveal } from "./motion";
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
}: MovieHomePageProps) => {
  const [mode, setMode] = useState(stickyNavPreference.getMode);
  useEffect(() => stickyNavPreference.subscribe(setMode), []);
  const login = useModalRequest<{ resumeVote?: () => void }>();
  const [loggedIn, setLoggedIn] = useState(() => hasAuthenticatedSession());
  const account = useAccount(doc, loggedIn);
  const openLogin = (resumeVote?: () => void) =>
    login.handleOpen(resumeVote ? { resumeVote } : {});
  const chapters = useChapterReveal();
  const openSearch = () =>
    doc
      .querySelector<HTMLButtonElement>(
        ".atv-movie-home-sticky-nav .atv-search-trigger"
      )
      ?.click();
  return (
    <div class="atv-movie-home">
      <StickyNav
        controls={{
          account,
          loginOpen: Boolean(login.active),
          onLogin: () => openLogin(),
        }}
        className="atv-movie-home-sticky-nav"
        doc={doc}
        sections={sections}
        title="豆瓣电影"
      />
      <main ref={chapters}>
        <div class="atv-movie-home-opening" data-nav={mode}>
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
            <div class="atv-movie-home-tools">
              {mode === "auto" && (
                <>
                  <SearchTrigger expanded={false} onClick={openSearch} />
                  <AccountTrigger
                    account={account}
                    onLogin={() => openLogin()}
                  />
                </>
              )}
            </div>
          </header>
          <HotMovies
            data={data.hotMovies}
            initialPage={initialPage}
            onPageChange={onHotMoviePageChange}
          />
        </div>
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
        {data.reviews ? (
          <Reviews
            reviews={data.reviews}
            loggedIn={loggedIn}
            refreshSession={() => setLoggedIn(hasAuthenticatedSession())}
            onLogin={openLogin}
          />
        ) : null}
      </main>
      {login.active && (
        <ModalSession request={login.active}>
          <LoginModal
            onAuthenticated={() => {
              setLoggedIn(true);
              login.active?.value.resumeVote?.();
              login.handleClose();
            }}
            onClose={login.handleClose}
          />
        </ModalSession>
      )}
    </div>
  );
};

export { MovieHomePage };
