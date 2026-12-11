import { useCallback, useEffect, useMemo, useState } from "preact/hooks";

import type { DoubanData, TitleInfo } from "@/modules/subject/domain";

import { loadDoubanEpisodeTitles, readDoubanEpisodeNumbers } from "./douban";
import { readEpisodeName } from "./title";
import type { EpisodeSource, SeasonEpisode } from "./types";

const NO_TITLES: ReadonlyMap<number, string> = new Map();

const mergeEpisodes = (
  titles: ReadonlyMap<number, string>,
  imdb: readonly SeasonEpisode[],
  serializd: readonly SeasonEpisode[],
  subjectTitle: TitleInfo
): SeasonEpisode[] => {
  const imdbByNumber = new Map(
    imdb.map((episode) => [episode.number, episode])
  );
  const serializdByNumber = new Map(
    serializd.map((episode) => [episode.number, episode])
  );
  const numbers = new Set([
    ...titles.keys(),
    ...imdbByNumber.keys(),
    ...serializdByNumber.keys(),
  ]);
  return [...numbers]
    .toSorted((a, b) => a - b)
    .map((number) => {
      const fromImdb = imdbByNumber.get(number);
      const fromSerializd = serializdByNumber.get(number);
      const originalTitle =
        readEpisodeName(fromImdb?.title, subjectTitle) ??
        readEpisodeName(fromSerializd?.title, subjectTitle) ??
        undefined;
      return {
        imdb: fromImdb?.imdb,
        number,
        originalTitle,
        serializd: fromSerializd?.serializd,
        stillUrl: fromImdb?.stillUrl || fromSerializd?.stillUrl,
        title: titles.get(number) ?? originalTitle ?? `第${number}集`,
      };
    });
};

type EpisodeData = {
  subjectId: string;
  titles: ReadonlyMap<number, string>;
  imdb: readonly SeasonEpisode[];
  serializd: readonly SeasonEpisode[];
};

const emptyEpisodeData = (subjectId: string): EpisodeData => ({
  imdb: [],
  serializd: [],
  subjectId,
  titles: NO_TITLES,
});

const useSeasonEpisodes = (
  data: DoubanData,
  doc: Document,
  eligible: boolean
) => {
  const { subjectId } = data;
  const subjectTitle = data.title;
  const [episodeData, setEpisodeData] = useState(() =>
    emptyEpisodeData(subjectId)
  );
  const { imdb, serializd } = episodeData;
  const titlePlan = useMemo(() => {
    if (!eligible || episodeData.subjectId !== subjectId) {
      return "";
    }
    const native = readDoubanEpisodeNumbers(doc, subjectId);
    const firstGap = native.findIndex((number, index) => number !== index + 1);
    const prefix = firstGap === -1 ? native : native.slice(0, firstGap);
    const providerNumbers = [...imdb, ...serializd].map(({ number }) => number);
    const total = Number(data.info.episodes);
    const numbers = new Set([...prefix, ...providerNumbers]);
    return [...numbers]
      .filter(
        (number) =>
          !Number.isSafeInteger(total) || total <= 0 || number <= total
      )
      .toSorted((a, b) => a - b)
      .join(",");
  }, [
    data.info.episodes,
    doc,
    eligible,
    episodeData.subjectId,
    imdb,
    serializd,
    subjectId,
  ]);

  useEffect(() => {
    if (!titlePlan) {
      return;
    }
    const controller = new AbortController();
    void loadDoubanEpisodeTitles(
      titlePlan.split(",").map(Number),
      subjectId,
      subjectTitle,
      controller.signal,
      (number, title) => {
        setEpisodeData((current) => {
          const scoped =
            current.subjectId === subjectId
              ? current
              : emptyEpisodeData(subjectId);
          return {
            ...scoped,
            titles: new Map(scoped.titles).set(number, title),
          };
        });
      }
    );
    return () => controller.abort();
  }, [subjectId, subjectTitle, titlePlan]);

  const publishEpisodes = useCallback(
    (source: EpisodeSource, episodes: readonly SeasonEpisode[]) => {
      setEpisodeData((current) => ({
        ...(current.subjectId === subjectId
          ? current
          : emptyEpisodeData(subjectId)),
        [source]: episodes,
      }));
    },
    [subjectId]
  );

  const episodes = useMemo(
    () =>
      eligible && episodeData.subjectId === subjectId
        ? mergeEpisodes(
            episodeData.titles,
            episodeData.imdb,
            episodeData.serializd,
            subjectTitle
          )
        : [],
    [eligible, episodeData, subjectId, subjectTitle]
  );
  return { episodes, publishEpisodes };
};

export { useSeasonEpisodes };
