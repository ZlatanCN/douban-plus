import { IconTicket } from "@/shared/components/common/icons";
import { PosterImage } from "@/shared/components/common/poster-image";
import { formatDoubanRating } from "@/shared/utils/format-douban-rating";

type MoviePosterCardProps = {
  episodesInfo?: string | null;
  href: string;
  isNew?: boolean;
  poster: string | null;
  rating: string | null;
  ticketHref?: string | null;
  title: string;
};

type MovieTitleParts = {
  originalTitle: string | null;
  title: string;
};

const cjkCharacters = (value: string): string[] =>
  [...value].filter((character) => /\p{Script=Han}/u.test(character));

const hasCjkAlias = (title: string, alias: string): boolean => {
  const titleCharacters = new Set(cjkCharacters(title));
  const aliasCharacters = new Set(cjkCharacters(alias));
  const comparisonLength = Math.min(titleCharacters.size, aliasCharacters.size);
  if (comparisonLength < 3) {
    return false;
  }

  const sharedCharacters = [...aliasCharacters].filter((character) =>
    titleCharacters.has(character)
  );
  return sharedCharacters.length / comparisonLength >= 0.65;
};

const splitMovieTitle = (value: string): MovieTitleParts => {
  const normalized = value
    .trim()
    .replaceAll(/\s+/gu, " ")
    .replace(/^电影\s+/u, "");
  const match = normalized.match(/^(?<title>.+?)\s+(?<originalTitle>.+)$/u);
  const title = match?.groups?.title;
  const originalTitle = match?.groups?.originalTitle;
  if (!(title && originalTitle)) {
    return { originalTitle: null, title: normalized };
  }

  const hasOriginalScript =
    /[\p{Script=Latin}\p{Script=Arabic}]/u.test(originalTitle) &&
    !/\p{Script=Han}/u.test(originalTitle);
  return hasOriginalScript || hasCjkAlias(title, originalTitle)
    ? { originalTitle, title }
    : { originalTitle: null, title: normalized };
};

const MoviePosterCard = ({
  episodesInfo = null,
  href,
  isNew = false,
  poster,
  rating,
  ticketHref = null,
  title,
}: MoviePosterCardProps) => {
  const titleParts = splitMovieTitle(title);
  const displayRating = formatDoubanRating(rating);

  return (
    <article class="atv-movie-home-movie">
      <div class="atv-movie-home-poster-frame atv-poster-frame">
        <a
          aria-label={`查看《${title}》详情${displayRating ? `，评分 ${displayRating}` : ""}`}
          class="atv-movie-home-poster"
          href={href}
        >
          {poster ? (
            <PosterImage alt={title} poster={poster} />
          ) : (
            <div class="atv-movie-home-poster-fallback" aria-hidden="true">
              海报暂缺
            </div>
          )}
        </a>
        {displayRating ? (
          <span aria-hidden="true" class="atv-poster-rating-badge">
            {displayRating}
          </span>
        ) : null}
        {isNew ? <span class="atv-movie-home-new-badge">新</span> : null}
        {episodesInfo ? (
          <span class="atv-movie-home-episodes-badge">{episodesInfo}</span>
        ) : null}
        {ticketHref ? (
          <a
            aria-label={`选座购票：《${title}》`}
            class="atv-movie-home-ticket"
            href={ticketHref}
            title="选座购票"
          >
            <IconTicket />
          </a>
        ) : null}
      </div>
      <div class="atv-movie-home-movie-body">
        <h3 class="atv-movie-home-movie-title">
          <a class="atv-poster-title-card" href={href}>
            <span class="atv-poster-title atv-poster-title-interactive">
              {titleParts.title}
            </span>
            {titleParts.originalTitle ? (
              <>
                {" "}
                <span
                  class="atv-poster-title atv-poster-title-original atv-poster-title-interactive"
                  dir="auto"
                >
                  {titleParts.originalTitle}
                </span>
              </>
            ) : null}
          </a>
        </h3>
      </div>
    </article>
  );
};

export { MoviePosterCard };
export type { MoviePosterCardProps };
