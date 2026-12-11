import type { ExternalRatingDiagnostic } from "@/modules/subject/api/external-ratings/outcome";
import type { RatingUpdate } from "@/modules/subject/resolve/orchestrate";

const auditSources = [
  "imdb",
  "letterboxd",
  "mc",
  "rt",
  "serializd",
] as const satisfies readonly RatingUpdate["source"][];

type Source = (typeof auditSources)[number];
type AuditStatus = "fail" | "pass" | "unverified";
type AuditSample = {
  id: string;
  doubanSubjectId: string;
  granularity: string;
  season: number | null;
  sources: Record<
    Source,
    {
      historicalExpected?: string;
      unverifiedReason?: string;
      url: string | null;
    }
  >;
};
type DiagnosticRecord = Pick<
  ExternalRatingDiagnostic,
  "errorCode" | "reason" | "stage" | "target"
> & {
  source: Source;
  ratingKind?: string;
  ratingSeason?: number | null;
};
type AuditRow = {
  checkedAt: string;
  errorCode: string | null;
  expectedGranularity: string;
  historicalExpected: string;
  reason: string;
  sampleId: string;
  source: Source;
  sourceUrl: string | null;
  stage: string;
  status: AuditStatus;
  target: string | null;
};
type NetworkObservation = {
  finalUrl: string;
  restricted: boolean;
  requestUrl: string;
  status: number | null;
};

export { auditSources };
export type {
  AuditRow,
  AuditSample,
  AuditStatus,
  DiagnosticRecord,
  NetworkObservation,
  Source,
};
