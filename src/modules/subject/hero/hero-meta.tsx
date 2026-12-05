import type { ComponentChildren } from "preact";

import { RE_SEASON_SUFFIX } from "@/modules/subject/constants";
import type { InfoBlock } from "@/modules/subject/domain";

type HeroMetaProps = {
  info: Pick<
    InfoBlock,
    "country" | "episodeRuntime" | "episodes" | "genres" | "runtime"
  >;
  isTV: boolean;
  leading?: ComponentChildren;
  year: string;
};

const HeroMeta = ({ info, isTV, leading, year }: HeroMetaProps) => {
  const metaParts: string[] = [];

  if (year) {
    metaParts.push(year);
  }
  if (isTV) {
    // The season is part of the title, so the meta only carries the episode
    // count (or the per-episode runtime when Douban omits it).
    if (info.episodes) {
      metaParts.push(
        info.episodes + (RE_SEASON_SUFFIX.test(info.episodes) ? "集" : "")
      );
    } else if (info.episodeRuntime) {
      metaParts.push(info.episodeRuntime);
    }
  } else if (info.runtime) {
    metaParts.push(info.runtime);
  }
  if (info.country) {
    metaParts.push(info.country);
  }

  return (
    <div class="atv-hero-meta">
      {leading}
      {metaParts.map((part) => (
        <span class="atv-meta-dot" key={part}>
          {part}
        </span>
      ))}
      {info.genres.length ? (
        <span class="atv-meta-chips">
          {info.genres.map((genre) => (
            <span class="atv-chip" key={genre}>
              {genre}
            </span>
          ))}
        </span>
      ) : null}
    </div>
  );
};

export { HeroMeta };
