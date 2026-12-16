import type { ComponentChildren } from "preact";
import { useEffect, useState } from "preact/hooks";

import {
  loadSubjectAbstract,
  readSubjectAbstract,
} from "@/modules/movie-home/api/subject-abstract";
import { IconArrow, IconPlay } from "@/shared/components/common/icons";
import { SafeImage } from "@/shared/components/common/safe-image";

import type { splitMovieTitle } from "./stage-title";

type Props = {
  switchingTag: boolean;
  children: ComponentChildren;
  href: string;
  rank: number;
  poster: string | null;
  parts: ReturnType<typeof splitMovieTitle>;
  episodesInfo: string | null | undefined;
  isNew: boolean | undefined;
};

const Dot = () => (
  <span class="atv-dot" aria-hidden="true">
    ·
  </span>
);
const Threads = ({ quote = false }: { quote?: boolean }) => (
  <div class={quote ? "atv-skel-quote" : "atv-skel-meta"} aria-hidden="true">
    <div class="atv-skel-thread" />
    <div class="atv-skel-thread" />
  </div>
);

type Abstract = ReturnType<typeof readSubjectAbstract>;
const useAbstract = (href: string, paused: boolean) => {
  const [abstract, setAbstract] = useState(() => readSubjectAbstract(href));
  useEffect(() => {
    if (paused || abstract !== undefined) {
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const load = async () => {
      const result = await loadSubjectAbstract(href, signal);
      if (!signal.aborted) {
        setAbstract(result);
      }
    };
    void load();
    return () => controller.abort();
  }, [abstract, href, paused]);

  return abstract;
};
const densityOf = (abstract: Abstract) => {
  if (abstract === undefined) {
    return "loading";
  }
  if (abstract === null) {
    return "minimal";
  }
  return abstract.shortComment ? "rich" : "compact";
};
const renderCredits = (abstract: Abstract) => {
  if (!abstract) {
    return null;
  }
  const { directors } = abstract;
  const [director] = directors;
  const actors = abstract.actors.slice(0, 3).join("、");
  return directors || actors ? (
    <>
      {director && `${director} ${directors.length > 1 ? "等执导" : "执导"}`}
      {director && actors && <Dot />}
      {actors}
    </>
  ) : null;
};
const Datum = ({
  rank,
  specs,
  playable,
}: {
  rank: number;
  specs: string;
  playable: boolean | undefined;
}) => (
  <div class="atv-datum-top">
    <div class="atv-datum-lead">
      <span class="atv-datum-index">{String(rank).padStart(2, "0")}</span>
      {specs && (
        <>
          <span class="atv-datum-slash" aria-hidden="true">
            /
          </span>
          <span class="atv-datum-spec">{specs}</span>
        </>
      )}
    </div>
    <div class="atv-datum-trail">
      {playable && (
        <span class="atv-playable-mark">
          <IconPlay />
          可播放
        </span>
      )}
      <IconArrow class="atv-datum-arrow" />
    </div>
  </div>
);
const DossierCore = ({
  abstract,
  parts,
  credits,
}: {
  abstract: Abstract;
  parts: Props["parts"];
  credits: ComponentChildren;
}) => {
  const comment = abstract?.shortComment;
  const loading = abstract === undefined;
  const region = abstract?.region;
  const genres = abstract?.types.join(" / ");

  return (
    <div class="atv-dossier-core">
      <div class="atv-title-line">
        <h3 class="atv-movie-home-broadcast-title">{parts.title}</h3>
        {abstract?.year && <span class="atv-title-year">{abstract.year}</span>}
      </div>
      {!loading && !comment && parts.originalTitle && (
        <div class="atv-original-line" dir="auto">
          {parts.originalTitle}
        </div>
      )}
      {loading && <Threads />}
      {abstract && (
        <div class="atv-meta-stack">
          {(region || genres) && (
            <div class="atv-meta-genre">
              {region}
              {region && genres && <Dot />}
              {genres}
            </div>
          )}
          {comment && credits && <div class="atv-meta-credits">{credits}</div>}
        </div>
      )}
    </div>
  );
};
const BroadcastCard = ({
  href,
  rank,
  poster,
  parts,
  episodesInfo,
  isNew,
  switchingTag,
  children,
}: Props) => {
  const abstract = useAbstract(href, switchingTag);
  const loading = abstract === undefined;
  const comment = abstract?.shortComment;
  const specs = [episodesInfo, abstract?.duration].filter(Boolean).join(" · ");
  const credits = renderCredits(abstract);
  const fallback =
    !abstract && isNew ? "近期新播剧集" : episodesInfo || "豆瓣热门剧集";
  const density = densityOf(abstract);
  return (
    <a
      href={href}
      class="atv-movie-home-broadcast"
      data-sheen=""
      data-density={density}
    >
      {poster && (
        <SafeImage
          fallback={null}
          className="atv-broadcast-aura"
          aria-hidden="true"
          alt=""
          referrerPolicy="no-referrer"
          decoding="async"
          src={poster}
        />
      )}
      {children}
      <div class="atv-broadcast-dossier" aria-busy={loading}>
        {loading && <span class="atv-sr-only">正在载入剧集摘要信息</span>}
        <Datum rank={rank} specs={specs} playable={abstract?.playable} />
        <DossierCore abstract={abstract} parts={parts} credits={credits} />
        {loading && <Threads quote />}
        {comment && (
          <blockquote class="atv-dossier-quote">
            <p class="atv-quote-body">{comment.content}</p>
            {comment.author && (
              <footer class="atv-quote-byline">{comment.author}</footer>
            )}
          </blockquote>
        )}
        {!loading && !comment && (
          <div class="atv-dossier-colophon">
            <span
              class={
                credits
                  ? "atv-colophon-lead atv-meta-credits"
                  : "atv-colophon-lead"
              }
            >
              {credits ?? fallback}
            </span>
            {!abstract && (
              <span class="atv-colophon-accent-line" aria-hidden="true" />
            )}
          </div>
        )}
      </div>
    </a>
  );
};
export { BroadcastCard };
