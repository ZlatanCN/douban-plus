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

type MetaPart = {
  isRuntime?: boolean;
  key: string;
  text: string;
  title?: string;
};

const firstSegmentedText = (raw: string): string =>
  raw
    .split(/\s*\/\s*/u)
    .map((part) => part.trim())
    .find(Boolean) ?? "";

/** Format runtime / episode summary shown in Hero metadata and interest forms. */
const formatHeroRuntime = (
  info: Pick<InfoBlock, "episodeRuntime" | "runtime">,
  isTV: boolean
): { full: string; label: string } => {
  const full = (isTV ? info.episodeRuntime : info.runtime).trim();
  const label = firstSegmentedText(full);
  return { full, label };
};

const HeroMeta = ({ info, isTV, leading, year }: HeroMetaProps) => {
  const metaParts: MetaPart[] = [];

  if (year) {
    metaParts.push({ key: `year-${year}`, text: year });
  }
  if (isTV && info.episodes) {
    const text =
      info.episodes + (RE_SEASON_SUFFIX.test(info.episodes) ? "集" : "");
    metaParts.push({ key: `episodes-${text}`, text });
  }
  const runtime = formatHeroRuntime(info, isTV);
  if (runtime.label) {
    metaParts.push({
      isRuntime: true,
      key: `runtime-${runtime.label}`,
      text: runtime.label,
      ...(runtime.full === runtime.label
        ? {}
        : { title: `完整片长：${runtime.full}` }),
    });
  }
  if (info.country) {
    metaParts.push({ key: `country-${info.country}`, text: info.country });
  }

  return (
    <div class="atv-hero-meta">
      {leading}
      {metaParts.map((part) => (
        <span
          class={`atv-meta-dot${part.isRuntime ? " atv-meta-runtime" : ""}`}
          key={part.key}
          {...(part.title ? { title: part.title } : {})}
        >
          {part.text}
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

export { formatHeroRuntime, HeroMeta };
