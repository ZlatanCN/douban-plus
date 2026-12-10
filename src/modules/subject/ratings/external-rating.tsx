import type { JSX } from "preact";

import type {
  ImdbRating,
  LetterboxdRating,
  McRating,
  RtCount,
  RtRating,
  SerializdRating,
} from "@/modules/subject/domain";
import { Stars } from "@/shared/components/common/stars";
import { useEntranceExitAnimation } from "@/shared/hooks/use-entrance-exit-animation";
import { springConfigs } from "@/shared/utils/springs";

import { MetacriticScore } from "./metacritic-score";
import { isFresh, ratingStateClass } from "./rating-helpers";
import { RatingLogo } from "./rating-logo";
import { RatingReading } from "./rating-reading";

type ExternalRatingProps =
  | {
      rating: ImdbRating | null;
      resolved: boolean;
      source: "imdb";
      sourceUrl?: string | null;
    }
  | {
      rating: LetterboxdRating | null;
      resolved: boolean;
      source: "letterboxd";
      sourceUrl?: string | null;
    }
  | {
      rating: SerializdRating | null;
      resolved: boolean;
      source: "serializd";
      sourceUrl?: string | null;
    }
  | {
      rating: McRating | null;
      resolved: boolean;
      source: "metacritic";
      sourceUrl?: string | null;
    }
  | {
      rating: RtRating | null;
      resolved: boolean;
      source: "rt";
      sourceUrl?: string | null;
    };

const SOURCE_CLASS = {
  imdb: "atv-rating-panel-imdb",
  letterboxd: "atv-rating-panel-letterboxd",
  metacritic: "atv-rating-panel-mc",
  rt: "atv-rating-panel-rt",
  serializd: "atv-rating-panel-serializd",
} as const satisfies Record<ExternalRatingProps["source"], string>;

const SOURCE_LINK_LABEL = {
  imdb: "在 IMDb 打开评分",
  letterboxd: "在 Letterboxd 打开评分",
  metacritic: "在 Metacritic 打开评分",
  rt: "在烂番茄打开评分",
  serializd: "在 Serializd 打开评分",
} as const satisfies Record<ExternalRatingProps["source"], string>;

const SOURCE_LOADING_LABEL = {
  imdb: "正在加载 IMDb 评分",
  letterboxd: "正在加载 Letterboxd 评分",
  metacritic: "正在加载 Metacritic 评分",
  rt: "正在加载烂番茄评分",
  serializd: "正在加载 Serializd 评分",
} as const satisfies Record<ExternalRatingProps["source"], string>;

const renderStarRating = (
  score: number,
  count: number | null,
  { displayCount, scale }: { displayCount?: string | null; scale: "/5" | "/10" }
): JSX.Element => (
  <>
    <RatingReading scale={scale} score={score} />
    <Stars outOfFive={scale === "/5"} score={score} />
    <div class="atv-rating-panel-count">
      {displayCount ?? (count ? count.toLocaleString("en-US") : "")}
    </div>
  </>
);

const formatRtCount = (count: RtCount | null): string => {
  if (!count) {
    return "";
  }
  if (count.kind === "range") {
    return `${count.lowerBound.toLocaleString("en-US")}+`;
  }
  return count.value.toLocaleString("en-US");
};

const RtSide = ({
  count,
  side,
  score,
}: {
  count: RtCount | null;
  side: "critics" | "audience";
  score: number;
}) => {
  const freshness = isFresh(score) ? "is-fresh" : "is-rotten";
  const countText = count === null ? "" : formatRtCount(count);

  return (
    <div class={`atv-rating-dual-side atv-rt-score-side atv-rt-${side}`}>
      <div class="atv-rating-score-reading atv-rt-score-reading">
        <span class={`atv-rating-panel-score atv-rt-score-value ${freshness}`}>
          {score}
          <span class="atv-rt-score-scale">%</span>
        </span>
      </div>
      <span class="atv-rating-dual-label">
        <span class="atv-rt-score-label">
          {side === "critics" ? "影评人" : "观众"}
        </span>
      </span>
      <div
        aria-hidden={count === null}
        class={`atv-rating-dual-count atv-rt-count-value${
          count === null ? " is-empty" : ""
        }`}
      >
        {countText}
      </div>
    </div>
  );
};

const renderRottenTomatoesRating = (rating: RtRating): JSX.Element => (
  <div
    class={`atv-rating-dual-grid atv-rt-score-grid ${
      rating.criticsScore === null || rating.audienceScore === null
        ? "is-single"
        : ""
    }`}
  >
    {rating.criticsScore !== null && (
      <RtSide
        count={rating.criticsCount}
        side="critics"
        score={rating.criticsScore}
      />
    )}
    {rating.audienceScore !== null && (
      <RtSide
        count={rating.audienceCount}
        side="audience"
        score={rating.audienceScore}
      />
    )}
  </div>
);

const renderLoadedRating = (props: ExternalRatingProps): JSX.Element | null => {
  switch (props.source) {
    case "imdb": {
      return props.rating
        ? renderStarRating(props.rating.score, props.rating.count, {
            scale: "/10",
          })
        : null;
    }
    case "letterboxd": {
      return props.rating
        ? renderStarRating(props.rating.score, props.rating.count, {
            scale: "/5",
          })
        : null;
    }
    case "serializd": {
      const { rating } = props;
      return rating
        ? renderStarRating(rating.score, rating.count, {
            displayCount: rating.displayCount,
            scale: "/5",
          })
        : null;
    }
    case "metacritic": {
      return props.rating ? <MetacriticScore rating={props.rating} /> : null;
    }
    case "rt": {
      return props.rating ? renderRottenTomatoesRating(props.rating) : null;
    }
    default: {
      return null;
    }
  }
};

const renderExternalRatingContent = (
  props: ExternalRatingProps
): JSX.Element | null => {
  if (props.rating) {
    return renderLoadedRating(props);
  }
  if (props.resolved) {
    return null;
  }
  return (
    <>
      <span class="atv-sr-only">{SOURCE_LOADING_LABEL[props.source]}</span>
      <div
        aria-hidden="true"
        class="atv-rating-panel-skeleton atv-skeleton-block"
      />
    </>
  );
};

const ExternalRating = (props: ExternalRatingProps) => {
  const sourceUrl =
    props.sourceUrl ??
    (props.source === "imdb" ? null : props.rating?.sourceUrl);
  const shouldRender = !props.resolved || Boolean(props.rating);
  const { rendered, setRef } = useEntranceExitAnimation(
    shouldRender,
    Boolean(props.rating),
    springConfigs.ratingEntrance
  );

  if (!rendered) {
    return null;
  }

  const logo = <RatingLogo name={props.source} />;
  const sourceLogo = sourceUrl ? (
    <a
      aria-label={SOURCE_LINK_LABEL[props.source]}
      class={`atv-rating-source atv-${props.source}-source${
        props.source === "rt" ? " atv-rt-source" : ""
      }`}
      href={sourceUrl}
      rel="noopener noreferrer"
      target="_blank"
    >
      {logo}
    </a>
  ) : (
    logo
  );
  return (
    <div
      aria-busy={!props.rating && !props.resolved}
      ref={setRef}
      class={`${SOURCE_CLASS[props.source]} ${ratingStateClass(
        Boolean(props.rating),
        props.resolved
      )}`}
    >
      {sourceLogo}
      {renderExternalRatingContent(props)}
    </div>
  );
};

export { ExternalRating };
