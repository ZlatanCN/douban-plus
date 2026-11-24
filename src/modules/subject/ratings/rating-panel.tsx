import type { RatingInfo } from "@/modules/subject/domain";
import type { RatingResultMap } from "@/modules/subject/resolve/types";

import { DoubanRating } from "./douban-rating";
import { ExternalRating } from "./external-rating";

type RatingPanelProps = {
  douban: RatingInfo | null;
  externalRatings: RatingResultMap | null;
  imdbId: string | null;
};

const sourceUrlOf = (
  rating: { sourceUrl?: string | null } | null | undefined
): string | null => rating?.sourceUrl ?? null;

const renderIdentifiedImdb = (
  imdb: RatingResultMap["imdb"] | undefined,
  imdbId: string | null
) => {
  if (imdbId) {
    return (
      <ExternalRating
        rating={imdb?.rating?.rating ?? null}
        resolved={imdb?.status === "resolved"}
        sourceUrl={sourceUrlOf(imdb?.rating)}
        source="imdb"
      />
    );
  }
  if (!imdb?.rating?.fallback) {
    return null;
  }
  return (
    <ExternalRating
      rating={imdb.rating.rating}
      resolved={imdb.status === "resolved"}
      sourceUrl={sourceUrlOf(imdb.rating)}
      source="imdb"
    />
  );
};

const renderIdentifiedRatings = (
  externalRatings: RatingResultMap | null,
  imdbId: string | null
) => {
  const imdb = externalRatings?.imdb;
  const metacritic = externalRatings?.mc;
  return (
    <>
      {renderIdentifiedImdb(imdb, imdbId)}
      <ExternalRating
        rating={metacritic?.rating ?? null}
        resolved={metacritic?.status === "resolved"}
        sourceUrl={sourceUrlOf(metacritic?.rating)}
        source="metacritic"
      />
    </>
  );
};

const RatingPanel = ({ douban, externalRatings, imdbId }: RatingPanelProps) => {
  const rt = externalRatings?.rt;
  const metacritic = externalRatings?.mc;
  if (
    !douban &&
    !imdbId &&
    !externalRatings?.imdb?.rating?.fallback &&
    rt?.status === "resolved" &&
    !rt.rating &&
    metacritic?.status === "resolved" &&
    !metacritic.rating
  ) {
    return null;
  }

  return (
    <div class="atv-rating-panel">
      <DoubanRating rating={douban} />
      {renderIdentifiedRatings(externalRatings, imdbId)}
      <ExternalRating
        rating={rt?.rating ?? null}
        resolved={rt?.status === "resolved"}
        sourceUrl={sourceUrlOf(rt?.rating)}
        source="rt"
      />
    </div>
  );
};

export { RatingPanel };
