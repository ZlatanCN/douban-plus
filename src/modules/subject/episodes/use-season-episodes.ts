import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "preact/hooks";

import type { DoubanData, TitleInfo } from "@/modules/subject/domain";

import { createDoubanEpisodeTitleLoader } from "./douban";
import { displayEpisodes, readEpisodeSnapshot } from "./snapshot";
import type { EpisodeScope } from "./snapshot";
import { readEpisodeName } from "./title";
import {
  readEpisodeTitles,
  titleNeedsRefresh,
  writeEpisodeTitles,
} from "./title-snapshot";
import type { TitleEntry } from "./title-snapshot";
import type { EpisodeSource, SeasonEpisode } from "./types";

const mergeEpisodes = (
  titles: ReadonlyMap<number, TitleEntry>,
  imdb: readonly SeasonEpisode[],
  serializd: readonly SeasonEpisode[],
  nativeNumbers: readonly number[],
  subjectTitle: TitleInfo
): SeasonEpisode[] => {
  const imdbByNumber = new Map(
    imdb.map((episode) => [episode.number, episode])
  );
  const serializdByNumber = new Map(
    serializd.map((episode) => [episode.number, episode])
  );
  const hasEpisodeData =
    imdb.length > 0 ||
    serializd.length > 0 ||
    nativeNumbers.some((number) => titles.has(number));
  if (!hasEpisodeData) {
    return [];
  }
  const numbers = new Set([
    ...nativeNumbers,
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
        title: titles.get(number)?.title ?? originalTitle ?? `第${number}集`,
      };
    });
};

type EpisodeData = {
  key: string | null;
  titles: ReadonlyMap<number, TitleEntry>;
  imdb: readonly SeasonEpisode[];
  serializd: readonly SeasonEpisode[];
};

const readEpisodeData = (scope: EpisodeScope | undefined): EpisodeData => {
  const imdb = scope && readEpisodeSnapshot(scope, "imdb");
  const serializd = scope && readEpisodeSnapshot(scope, "serializd");
  return {
    key: scope?.key ?? null,
    imdb: imdb ? displayEpisodes(imdb.value, "imdb") : [],
    serializd: serializd ? displayEpisodes(serializd.value, "serializd") : [],
    titles: scope ? readEpisodeTitles(scope) : new Map(),
  };
};

const useSeasonEpisodes = (
  data: DoubanData,
  scope: EpisodeScope | undefined
) => {
  const { subjectId, title: subjectTitle } = data;
  const initial = useMemo(() => readEpisodeData(scope), [scope]);
  const [episodeData, setEpisodeData] = useState(initial);
  const current = episodeData.key === initial.key ? episodeData : initial;
  const { imdb, serializd, titles } = current;
  const nativeNumbers = scope?.nativeNumbers;
  const loader = useRef<
    ReturnType<typeof createDoubanEpisodeTitleLoader> | undefined
  >(undefined);

  useEffect(() => {
    if (!scope) {
      return;
    }
    const controller = new AbortController();
    const written = new Map<number, TitleEntry>();
    const flush = () => {
      const entries = [...written.values()];
      written.clear();
      void writeEpisodeTitles(scope, entries).catch(() => {
        // The titles already displayed in this session do not depend on storage.
      });
    };
    // oxlint-disable-next-line react/immutability -- The ref owns the queue for this effect's lifetime.
    loader.current = createDoubanEpisodeTitleLoader(
      subjectId,
      subjectTitle,
      controller.signal,
      (number, title, checkedAt) => {
        const entry = { checkedAt, number, title };
        written.set(number, entry);
        setEpisodeData((latest) => {
          const scoped = latest.key === initial.key ? latest : initial;
          return {
            ...scoped,
            titles: new Map(scoped.titles).set(number, entry),
          };
        });
      },
      flush
    );
    return () => {
      controller.abort();
      loader.current = undefined;
      flush();
    };
  }, [initial, scope, subjectId, subjectTitle]);

  useEffect(() => {
    const total = Number(data.info.episodes);
    const numbers = new Set([
      ...(nativeNumbers ?? []),
      ...imdb.map(({ number }) => number),
      ...serializd.map(({ number }) => number),
    ]);
    loader.current?.(
      [...numbers].filter(
        (number) =>
          (!Number.isSafeInteger(total) || total <= 0 || number <= total) &&
          titleNeedsRefresh(titles.get(number))
      )
    );
  }, [data.info.episodes, imdb, initial, nativeNumbers, serializd, titles]);

  const publishEpisodes = useCallback(
    (source: EpisodeSource, episodes: readonly SeasonEpisode[]) => {
      setEpisodeData((latest) => ({
        ...(latest.key === initial.key ? latest : initial),
        [source]: episodes,
      }));
    },
    [initial]
  );

  const episodes = useMemo(
    () =>
      nativeNumbers
        ? mergeEpisodes(titles, imdb, serializd, nativeNumbers, subjectTitle)
        : [],
    [imdb, nativeNumbers, serializd, subjectTitle, titles]
  );
  return { episodes, publishEpisodes };
};

export { useSeasonEpisodes };
