import {
  fetchImdbRating,
  resolveSeasonSeries,
} from "@/modules/subject/api/external-ratings/imdb";
import type { FetchImdbResult } from "@/modules/subject/api/external-ratings/imdb";
import { fetchTitleInfo } from "@/modules/subject/api/external-ratings/imdb/query";
import { fetchEpisodeParent } from "@/modules/subject/api/external-ratings/imdb/season-page";
import { fetchLetterboxdRating } from "@/modules/subject/api/external-ratings/letterboxd";
import { fetchMcRating } from "@/modules/subject/api/external-ratings/metacritic";
import type { ExternalRatingDiagnostic } from "@/modules/subject/api/external-ratings/outcome";
import { fetchRtRating } from "@/modules/subject/api/external-ratings/rotten-tomatoes";
import { fetchSerializdRating } from "@/modules/subject/api/external-ratings/serializd";
import type {
  LetterboxdRating,
  McRating,
  RtRating,
  SerializdRating,
} from "@/modules/subject/domain";
import type { OnEpisodesUpdate } from "@/modules/subject/episodes/types";

import {
  addDiagnosticEvidence,
  imdbDiagnostic,
  letterboxdDiagnostic,
  metacriticDiagnostic,
  rtDiagnostic,
} from "./diagnostics";
import { resolveEpisodes } from "./episodes";
import type { ResolutionContext, SourceResult } from "./types";

type RatingUpdate =
  | { result: SourceResult<FetchImdbResult>; source: "imdb" }
  | { result: SourceResult<LetterboxdRating>; source: "letterboxd" }
  | { result: SourceResult<McRating>; source: "mc" }
  | { result: SourceResult<RtRating>; source: "rt" }
  | { result: SourceResult<SerializdRating>; source: "serializd" };
type OnRatingUpdate = (update: RatingUpdate) => void;

const sourceResult = <TRating>(
  rating: TRating | null,
  diagnostic: ExternalRatingDiagnostic,
  status: SourceResult<TRating>["status"] = "resolved"
): SourceResult<TRating> => ({ diagnostic, rating, status });

const settle = async <TRating>(
  request: Promise<TRating | null>,
  signal: AbortSignal,
  publish: (rating: TRating | null) => void
): Promise<void> => {
  let rating: TRating | null = null;
  try {
    rating = await request;
  } catch {
    rating = null;
  }
  if (!signal.aborted) {
    publish(rating);
  }
};

const resolveAll = (
  context: ResolutionContext,
  signal: AbortSignal,
  onUpdate: OnRatingUpdate,
  onEpisodesUpdate?: OnEpisodesUpdate
): void => {
  const { imdbId, kind, season, seasonConflict, unsupportedEpisode } = context;
  // A season page can link to an episode. Share the title lookup with IMDb
  // while keeping each provider's direct mapping and season validation.
  let seasonTitleInfo: ReturnType<typeof fetchTitleInfo> | undefined;
  const getSeasonTitleInfo =
    imdbId &&
    kind === "season" &&
    season !== null &&
    !seasonConflict &&
    !unsupportedEpisode
      ? () => (seasonTitleInfo ??= fetchTitleInfo(imdbId, signal, true))
      : undefined;
  const findEpisodeParent = async (
    id: string,
    readTitle: NonNullable<typeof getSeasonTitleInfo>
  ): ReturnType<typeof fetchEpisodeParent> => {
    const info = await readTitle();
    if (signal.aborted) {
      return { reason: "cancelled", status: "unavailable" };
    }
    if ("errorCode" in info && info.errorCode === "imdb-id-mismatch") {
      return { reason: "identity-conflict", status: "unavailable" };
    }
    if ("response" in info && info.response.titleTypeId !== null) {
      if (info.response.titleTypeId !== "tvEpisode") {
        return { reason: "parse-error", status: "unavailable" };
      }
      const target = resolveSeasonSeries(id, info.response);
      if (target) {
        return { parentId: target.seriesId, status: "matched" };
      }
    }
    return fetchEpisodeParent(id, signal);
  };
  let episodeParent: ReturnType<typeof fetchEpisodeParent> | undefined;
  const getEpisodeParent =
    imdbId && getSeasonTitleInfo
      ? () => (episodeParent ??= findEpisodeParent(imdbId, getSeasonTitleInfo))
      : undefined;
  const getParentContext = async (): Promise<ResolutionContext | null> => {
    const parent = await getEpisodeParent?.();
    return !signal.aborted && parent?.status === "matched"
      ? { ...context, imdbId: parent.parentId }
      : null;
  };

  resolveEpisodes(
    context,
    signal,
    onEpisodesUpdate,
    getSeasonTitleInfo,
    getParentContext
  );

  if (
    context.subjectId &&
    !context.seasonConflict &&
    !context.unsupportedEpisode
  ) {
    let imdbOutcome: ExternalRatingDiagnostic | null = null;
    void settle(
      fetchImdbRating(
        {
          imdbId: context.imdbId,
          kind: context.kind,
          season: context.season,
          subjectId: context.subjectId,
        },
        signal,
        (diagnostic) => {
          imdbOutcome = diagnostic;
        },
        getSeasonTitleInfo,
        getEpisodeParent
      ),
      signal,
      (rating) =>
        onUpdate({
          result: sourceResult(
            rating,
            addDiagnosticEvidence(
              imdbOutcome ?? imdbDiagnostic(rating, context),
              "imdb",
              context
            )
          ),
          source: "imdb",
        })
    );
  } else {
    onUpdate({
      result: sourceResult<FetchImdbResult>(
        null,
        addDiagnosticEvidence(imdbDiagnostic(null, context), "imdb", context)
      ),
      source: "imdb",
    });
  }

  if (context.imdbId || context.subjectId) {
    let mcOutcome: ExternalRatingDiagnostic | null = null;
    let mcContext = context;
    const loadMetacritic = (target: ResolutionContext) =>
      fetchMcRating(
        target,
        signal,
        (rating) => {
          if (!signal.aborted) {
            onUpdate({
              result: sourceResult(
                rating,
                addDiagnosticEvidence(
                  mcOutcome ?? metacriticDiagnostic(rating, target),
                  "mc",
                  target
                )
              ),
              source: "mc",
            });
          }
        },
        (diagnostic) => {
          mcOutcome = diagnostic;
        }
      );
    const resolveMetacritic = async (): Promise<McRating | null> => {
      const rating = await loadMetacritic(context);
      if (rating || mcOutcome?.reason !== "mapping-missing") {
        return rating;
      }
      const parentContext = await getParentContext();
      if (!parentContext) {
        return null;
      }
      mcContext = parentContext;
      return loadMetacritic(parentContext);
    };
    void settle(resolveMetacritic(), signal, (rating) =>
      onUpdate({
        result: sourceResult(
          rating,
          addDiagnosticEvidence(
            mcOutcome ?? metacriticDiagnostic(rating, mcContext),
            "mc",
            mcContext
          )
        ),
        source: "mc",
      })
    );
  } else {
    onUpdate({
      result: sourceResult<McRating>(
        null,
        addDiagnosticEvidence(
          metacriticDiagnostic(null, context),
          "mc",
          context
        )
      ),
      source: "mc",
    });
  }

  const resolveRottenTomatoes = async (): Promise<void> => {
    let result: Awaited<ReturnType<typeof fetchRtRating>>;
    let rtContext = context;
    try {
      const loadRottenTomatoes = (target: ResolutionContext) =>
        fetchRtRating(target, signal, (partial) => {
          if (!signal.aborted) {
            onUpdate({
              result: sourceResult(
                partial.rating,
                addDiagnosticEvidence(rtDiagnostic(partial), "rt", target),
                partial.status === "stale" ? "pending" : "resolved"
              ),
              source: "rt",
            });
          }
        });
      result = await loadRottenTomatoes(context);
      if (result.status === "missing-mapping" && !result.rating) {
        const parentContext = await getParentContext();
        if (parentContext) {
          rtContext = parentContext;
          result = await loadRottenTomatoes(parentContext);
        }
      }
    } catch {
      result = { rating: null, status: "error" };
    }
    if (!signal.aborted) {
      onUpdate({
        result: sourceResult(
          result.rating,
          addDiagnosticEvidence(rtDiagnostic(result), "rt", rtContext)
        ),
        source: "rt",
      });
    }
  };
  void resolveRottenTomatoes();

  const resolveLetterboxd = async (): Promise<void> => {
    let result: Awaited<ReturnType<typeof fetchLetterboxdRating>>;
    try {
      result = await fetchLetterboxdRating(context, signal, (partial) => {
        if (!signal.aborted) {
          onUpdate({
            result: sourceResult(
              partial.rating,
              addDiagnosticEvidence(
                letterboxdDiagnostic(partial),
                "letterboxd",
                context
              ),
              partial.status === "stale" ? "pending" : "resolved"
            ),
            source: "letterboxd",
          });
        }
      });
    } catch {
      result = { rating: null, status: "error" };
    }
    if (!signal.aborted) {
      onUpdate({
        result: sourceResult(
          result.rating,
          addDiagnosticEvidence(
            letterboxdDiagnostic(result),
            "letterboxd",
            context
          )
        ),
        source: "letterboxd",
      });
    }
  };
  void resolveLetterboxd();

  const resolveSerializd = async (): Promise<void> => {
    const { diagnostic, rating } = await fetchSerializdRating(
      context,
      signal,
      getParentContext
    );
    if (!signal.aborted) {
      onUpdate({
        result: sourceResult(rating, diagnostic),
        source: "serializd",
      });
    }
  };
  void resolveSerializd();
};

export { resolveAll };
export type { OnRatingUpdate, RatingUpdate };
