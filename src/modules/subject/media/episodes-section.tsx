import {
  IconImage,
  LogoImdb,
  LogoSerializd,
} from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";
import { Section } from "@/shared/components/layout/section";
import type { ImageModalSource } from "@/shared/components/modal";

import type { SeasonEpisode } from "../episodes/types";
import { getSubjectSectionCopy } from "../navigation/section-copy";

const title = getSubjectSectionCopy("episodes");

type EpisodesSectionProps = {
  episodes: readonly SeasonEpisode[];
  onOpenImage: (image: ImageModalSource, trigger: HTMLButtonElement) => void;
};

type EpisodeScoreProps = {
  rating: SeasonEpisode["imdb"];
  source: "IMDb" | "Serializd";
};

const EpisodeScore = ({ rating, source }: EpisodeScoreProps) => {
  const isImdb = source === "IMDb";
  const scale = isImdb ? 10 : 5;
  const value = rating?.score.toFixed(isImdb ? 1 : 2);
  const Logo = isImdb ? LogoImdb : LogoSerializd;
  const content = (
    <>
      <Logo aria-hidden="true" class="atv-episode-score-logo" />
      <span aria-hidden="true" class="atv-episode-score-value">
        {value ?? "—"}
        {rating ? <small>/{scale}</small> : null}
      </span>
    </>
  );

  return rating ? (
    <a
      aria-label={`${source} ${value} 分，满分 ${scale}`}
      class="atv-episode-score"
      href={rating.url}
      rel="noopener noreferrer"
      target="_blank"
    >
      {content}
    </a>
  ) : (
    <span class="atv-episode-score">
      <span class="atv-sr-only">{source} 暂无评分</span>
      {content}
    </span>
  );
};

/* oxlint-disable jsx-a11y/no-noninteractive-tabindex -- The scrollable list needs a keyboard focus stop. */
const getEpisodeStill = (url: string) => {
  if (url.startsWith("https://m.media-amazon.com/images/")) {
    return {
      previewSrc: url.replace("._V1_.jpg", "._V1_QL85_UX840_.jpg"),
      src: url,
    };
  }
  return {
    previewSrc: url,
    src: url.replace(
      "https://image.tmdb.org/t/p/w500/",
      "https://image.tmdb.org/t/p/original/"
    ),
  };
};

const EpisodesSection = ({ episodes, onOpenImage }: EpisodesSectionProps) =>
  episodes.length ? (
    <Section id="atv-episodes" title={title}>
      <ul
        aria-label={title}
        class="atv-carousel atv-episodes-carousel"
        tabIndex={0}
      >
        {episodes.map((episode) => {
          const still = episode.stillUrl
            ? getEpisodeStill(episode.stillUrl)
            : undefined;
          return (
            <li class="atv-episode-card" key={episode.number}>
              <div class="atv-episode-still">
                <SafeImage
                  alt={`${episode.title} 剧照`}
                  className="atv-episode-image"
                  fallback={
                    <IconImage
                      aria-hidden="true"
                      class="atv-episode-placeholder"
                    />
                  }
                  src={still?.previewSrc}
                />
                {still && (
                  <button
                    aria-haspopup="dialog"
                    aria-label={`查看${episode.title}剧照大图`}
                    class="atv-episode-image-trigger"
                    onClick={(event) =>
                      onOpenImage(
                        {
                          alt: `${episode.title} 剧照`,
                          ...still,
                        },
                        event.currentTarget
                      )
                    }
                    type="button"
                  />
                )}
                <span class="atv-episode-number">
                  E{String(episode.number).padStart(2, "0")}
                </span>
                <div class="atv-poster-rating-badge atv-episode-ratings">
                  <EpisodeScore rating={episode.imdb} source="IMDb" />
                  <EpisodeScore rating={episode.serializd} source="Serializd" />
                </div>
              </div>
              <h3
                class="atv-episode-title"
                title={
                  episode.originalTitle &&
                  episode.originalTitle !== episode.title
                    ? `${episode.title} · ${episode.originalTitle}`
                    : episode.title
                }
              >
                {episode.title}
              </h3>
            </li>
          );
        })}
      </ul>
    </Section>
  ) : null;

/* oxlint-enable jsx-a11y/no-noninteractive-tabindex */

export { EpisodesSection };
