import { fetchImdbRating } from "@/modules/subject/api/external-ratings/imdb";
import type { FetchImdbResult } from "@/modules/subject/api/external-ratings/imdb";
import { createSeasonIdentity } from "@/modules/subject/api/external-ratings/imdb/season-identity";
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

import {
  addDiagnosticEvidence,
  imdbDiagnostic,
  letterboxdDiagnostic,
  metacriticDiagnostic,
  rtDiagnostic,
} from "./diagnostics";
import type { EpisodeResolution } from "./episodes";
import { resolveEpisodes } from "./episodes";
import { runRatingSource, SOURCE_TIMEOUT_MS } from "./run-rating-source";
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

const rtSourceResult = (
  result: Awaited<ReturnType<typeof fetchRtRating>>,
  target: ResolutionContext,
  status?: SourceResult<RtRating>["status"]
) =>
  sourceResult(
    result.rating,
    addDiagnosticEvidence(rtDiagnostic(result), "rt", target),
    status
  );

const resolveAll = (
  context: ResolutionContext,
  signal: AbortSignal,
  onUpdate: OnRatingUpdate,
  episodeResolution?: EpisodeResolution
): void => {
  const { imdbId, kind, season, seasonConflict, unsupportedEpisode } = context;
  const deadline = new AbortController();
  const ratingSignal = AbortSignal.any([signal, deadline.signal]);
  const timer = setTimeout(() => deadline.abort(), SOURCE_TIMEOUT_MS);
  const identity =
    imdbId &&
    kind === "season" &&
    season !== null &&
    !seasonConflict &&
    !unsupportedEpisode
      ? createSeasonIdentity(imdbId, ratingSignal)
      : undefined;
  const getParentContext = async (): Promise<ResolutionContext | null> => {
    const parent = await identity?.getEpisodeParent();
    return !ratingSignal.aborted && parent?.status === "matched"
      ? { ...context, imdbId: parent.parentId }
      : null;
  };

  const episodes = resolveEpisodes(
    context,
    ratingSignal,
    episodeResolution,
    identity,
    getParentContext
  );

  const imdb = runRatingSource<FetchImdbResult>(
    signal,
    async (requestSignal) => {
      let outcome: ExternalRatingDiagnostic | null = null;
      const rating =
        context.subjectId && !seasonConflict && !unsupportedEpisode
          ? await fetchImdbRating(
              {
                imdbId,
                kind,
                season,
                subjectId: context.subjectId,
                ...(episodeResolution
                  ? { episodeScope: episodeResolution.scope }
                  : {}),
              },
              requestSignal,
              (diagnostic) => {
                outcome = diagnostic;
              },
              identity
            )
          : null;
      return sourceResult(
        rating,
        addDiagnosticEvidence(
          outcome ?? imdbDiagnostic(rating, context),
          "imdb",
          context
        )
      );
    },
    (result) => onUpdate({ result, source: "imdb" }),
    ratingSignal
  );

  const metacritic = runRatingSource<McRating>(
    signal,
    async (requestSignal, publish) => {
      const state: { outcome: ExternalRatingDiagnostic | null } = {
        outcome: null,
      };
      const toResult = (rating: McRating | null, target: ResolutionContext) =>
        sourceResult(
          rating,
          addDiagnosticEvidence(
            state.outcome ?? metacriticDiagnostic(rating, target),
            "mc",
            target
          )
        );
      const load = (target: ResolutionContext) =>
        fetchMcRating(
          target,
          requestSignal,
          (rating) => publish(toResult(rating, target)),
          (diagnostic) => {
            state.outcome = diagnostic;
          }
        );
      const rating =
        context.imdbId || context.subjectId ? await load(context) : null;
      if (
        !rating &&
        state.outcome?.reason === "mapping-missing" &&
        !requestSignal.aborted
      ) {
        const parent = await getParentContext();
        if (parent && !requestSignal.aborted) {
          return toResult(await load(parent), parent);
        }
      }
      return toResult(rating, context);
    },
    (result) => onUpdate({ result, source: "mc" }),
    ratingSignal
  );

  const rottenTomatoes = runRatingSource<RtRating>(
    signal,
    async (requestSignal, publish) => {
      const load = (target: ResolutionContext) =>
        fetchRtRating(target, requestSignal, (partial) =>
          publish(
            rtSourceResult(
              partial,
              target,
              partial.status === "stale" ? "pending" : "resolved"
            )
          )
        );
      const result = await load(context);
      if (
        result.status === "missing-mapping" &&
        !result.rating &&
        !requestSignal.aborted
      ) {
        const parent = await getParentContext();
        if (parent && !requestSignal.aborted) {
          return rtSourceResult(await load(parent), parent);
        }
      }
      return rtSourceResult(result, context);
    },
    (result) => onUpdate({ result, source: "rt" }),
    ratingSignal
  );

  const letterboxd = runRatingSource<LetterboxdRating>(
    signal,
    async (requestSignal, publish) => {
      const toResult = (
        result: Awaited<ReturnType<typeof fetchLetterboxdRating>>,
        status?: SourceResult<LetterboxdRating>["status"]
      ) =>
        sourceResult(
          result.rating,
          addDiagnosticEvidence(
            letterboxdDiagnostic(result),
            "letterboxd",
            context
          ),
          status
        );
      const result = await fetchLetterboxdRating(
        context,
        requestSignal,
        (partial) =>
          publish(
            toResult(
              partial,
              partial.status === "stale" ? "pending" : "resolved"
            )
          )
      );
      return toResult(result);
    },
    (result) => onUpdate({ result, source: "letterboxd" }),
    ratingSignal
  );

  const serializd = runRatingSource<SerializdRating>(
    signal,
    async (requestSignal, publish) => {
      const { rating, diagnostic } = await fetchSerializdRating(
        context,
        requestSignal,
        getParentContext,
        (cached) =>
          publish(sourceResult(cached.rating, cached.diagnostic, "pending"))
      );
      return sourceResult(rating, diagnostic);
    },
    (result) => onUpdate({ result, source: "serializd" }),
    ratingSignal
  );

  void Promise.allSettled([
    episodes,
    imdb,
    metacritic,
    rottenTomatoes,
    letterboxd,
    serializd,
  ]).then(() => clearTimeout(timer));
};

export { resolveAll };
export type { OnRatingUpdate, RatingUpdate };
