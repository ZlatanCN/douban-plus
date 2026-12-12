import { fetchTitleInfo } from "./query";
import type { TitleInfoResult } from "./query";
import { fetchEpisodeParent } from "./season-page";
import type { GetEpisodeParent } from "./season-page";

const SERIES_TITLE_TYPES = new Set(["tvSeries", "tvMiniSeries"]);
const EPISODE_TITLE_TYPE = "tvEpisode";

type SeasonTitle =
  | Extract<TitleInfoResult, { errorCode: string }>
  | {
      errorCode: "season-type-mismatch" | "season-parent-missing";
      reason: "mapping-missing";
      title: string | null;
    }
  | { seriesId: string; title: string | null; titleTypeId: string | null };

const fetchSeasonTitle = async (
  imdbId: string,
  signal?: AbortSignal
): Promise<SeasonTitle> => {
  const info = await fetchTitleInfo(imdbId, signal, true);
  if (signal?.aborted) {
    return { errorCode: "aborted", reason: "cancelled" };
  }
  if ("errorCode" in info) {
    return info;
  }
  const { seriesInfo, titleText, titleTypeId } = info.response;
  const isSeries = titleTypeId !== null && SERIES_TITLE_TYPES.has(titleTypeId);
  if (titleTypeId !== null && !isSeries && titleTypeId !== EPISODE_TITLE_TYPE) {
    return {
      errorCode: "season-type-mismatch",
      reason: "mapping-missing",
      title: titleText,
    };
  }
  const seriesId = isSeries ? imdbId : seriesInfo?.id;
  if (
    !seriesId ||
    !/^tt\d+$/u.test(seriesId) ||
    (titleTypeId === EPISODE_TITLE_TYPE && seriesId === imdbId)
  ) {
    return {
      errorCode: "season-parent-missing",
      reason: "mapping-missing",
      title: titleText,
    };
  }
  return {
    seriesId,
    title:
      seriesId === imdbId ? titleText : (seriesInfo?.titleText ?? titleText),
    titleTypeId,
  };
};

// One lazy lookup per resolution. Only a verified episode permits a provider retry.
const createSeasonIdentity = (imdbId: string, signal: AbortSignal) => {
  let title: Promise<SeasonTitle> | undefined;
  const getTitle = () => (title ??= fetchSeasonTitle(imdbId, signal));
  const findParent: GetEpisodeParent = async () => {
    const result = await getTitle();
    if (signal.aborted) {
      return { reason: "cancelled", status: "unavailable" };
    }
    if ("errorCode" in result && result.errorCode === "imdb-id-mismatch") {
      return { reason: "identity-conflict", status: "unavailable" };
    }
    if ("seriesId" in result && result.titleTypeId !== null) {
      return result.titleTypeId === EPISODE_TITLE_TYPE
        ? { parentId: result.seriesId, status: "matched" }
        : { reason: "parse-error", status: "unavailable" };
    }
    if ("errorCode" in result && result.errorCode === "season-type-mismatch") {
      return { reason: "parse-error", status: "unavailable" };
    }
    const page = await fetchEpisodeParent(imdbId, signal);
    if (signal.aborted) {
      return { reason: "cancelled", status: "unavailable" };
    }
    if (
      page.status === "matched" &&
      "seriesId" in result &&
      page.parentId !== result.seriesId
    ) {
      return { reason: "identity-conflict", status: "unavailable" };
    }
    return page;
  };
  let parent: ReturnType<GetEpisodeParent> | undefined;
  const getEpisodeParent = () => (parent ??= findParent());
  const getSeriesId = async () => {
    const result = await getTitle();
    if (signal.aborted) {
      return null;
    }
    if ("seriesId" in result) {
      return result.seriesId;
    }
    const fallback = await getEpisodeParent();
    return fallback.status === "matched" ? fallback.parentId : null;
  };
  return { getEpisodeParent, getSeriesId, getTitle };
};

type ImdbSeasonIdentity = ReturnType<typeof createSeasonIdentity>;
export { createSeasonIdentity, EPISODE_TITLE_TYPE, SERIES_TITLE_TYPES };
export type { ImdbSeasonIdentity };
