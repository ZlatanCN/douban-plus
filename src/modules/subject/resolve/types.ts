import type { FetchImdbResult } from "@/modules/subject/api/external-ratings/imdb";
import type { ExternalRatingDiagnostic } from "@/modules/subject/api/external-ratings/outcome";
import type {
  LetterboxdRating,
  McRating,
  RtObjectKind,
  RtRating,
  SerializdRating,
} from "@/modules/subject/domain";

type WorkIdentityEvidence = {
  creators: string[];
  directors: string[];
  originalTitle: string;
  releaseYear: string;
};

type ResolutionContext = {
  identityEvidence: WorkIdentityEvidence;
  imdbId: string | null;
  kind: RtObjectKind;
  season: number | null;
  seasonConflict: boolean;
  subjectId: string;
  subjectTitle: string;
  unsupportedEpisode: boolean;
};

type SourceResult<T> = {
  diagnostic: ExternalRatingDiagnostic | null;
  rating: T | null;
  status: "pending" | "resolved";
};

type RatingResultMap = {
  imdb: SourceResult<FetchImdbResult>;
  letterboxd: SourceResult<LetterboxdRating>;
  mc: SourceResult<McRating>;
  rt: SourceResult<RtRating>;
  serializd: SourceResult<SerializdRating>;
};

const emptyRatingResults = (): RatingResultMap => ({
  imdb: { diagnostic: null, rating: null, status: "pending" },
  letterboxd: { diagnostic: null, rating: null, status: "pending" },
  mc: { diagnostic: null, rating: null, status: "pending" },
  rt: { diagnostic: null, rating: null, status: "pending" },
  serializd: { diagnostic: null, rating: null, status: "pending" },
});

export type {
  RatingResultMap,
  ResolutionContext,
  SourceResult,
  WorkIdentityEvidence,
};
export { emptyRatingResults };
