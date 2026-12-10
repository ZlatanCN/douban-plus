import type { RatingInfo } from "@/modules/subject/domain";
import type { RatingResultMap } from "@/modules/subject/resolve/types";

import { DoubanRating } from "./douban-rating";
import { ExternalRating } from "./external-rating";

type RatingPanelProps = {
  douban: RatingInfo | null;
  externalRatings: RatingResultMap | null;
  imdbId: string | null;
  isTV: boolean;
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
  imdbId: string | null,
  isTV: boolean
) => {
  const imdb = externalRatings?.imdb;
  const metacritic = externalRatings?.mc;
  const letterboxd = externalRatings?.letterboxd;
  const serializd = externalRatings?.serializd;
  return (
    <>
      {renderIdentifiedImdb(imdb, imdbId)}
      {isTV ? (
        <ExternalRating
          rating={serializd?.rating ?? null}
          resolved={serializd?.status === "resolved"}
          source="serializd"
        />
      ) : (
        <ExternalRating
          rating={letterboxd?.rating ?? null}
          resolved={letterboxd?.status === "resolved"}
          source="letterboxd"
        />
      )}
      <ExternalRating
        rating={metacritic?.rating ?? null}
        resolved={metacritic?.status === "resolved"}
        sourceUrl={sourceUrlOf(metacritic?.rating)}
        source="metacritic"
      />
    </>
  );
};

const RatingPanel = ({
  douban,
  externalRatings,
  imdbId,
  isTV,
}: RatingPanelProps) => {
  const rt = externalRatings?.rt;
  const metacritic = externalRatings?.mc;
  const additionalRating = isTV
    ? externalRatings?.serializd
    : externalRatings?.letterboxd;
  if (
    !douban &&
    !imdbId &&
    !externalRatings?.imdb?.rating?.fallback &&
    [rt, metacritic, additionalRating].every(
      (result) => result?.status === "resolved" && !result.rating
    )
  ) {
    return null;
  }

  return (
    <div class="atv-rating-panel">
      <DoubanRating rating={douban} />
      {renderIdentifiedRatings(externalRatings, imdbId, isTV)}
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
