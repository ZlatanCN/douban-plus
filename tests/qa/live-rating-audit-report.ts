import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  classifyDiagnostic,
  hasRestrictedObservation,
} from "./live-rating-audit-classification";
import { auditSources } from "./live-rating-audit-types";
import type {
  AuditRow,
  AuditSample,
  DiagnosticRecord,
  NetworkObservation,
  Source,
} from "./live-rating-audit-types";

const sampleRow = (sample: AuditSample, checkedAt: string, source: Source) => ({
  checkedAt,
  expectedGranularity: sample.granularity,
  historicalExpected:
    sample.sources[source].historicalExpected ?? "not captured",
  sampleId: sample.id,
  source,
  sourceUrl: sample.sources[source].url,
});

const seasonTarget = /(?:\/season\/\d+\/|\/season-|\/s)(?<season>\d+)\/?$/u;

const granularityOutcome = (
  sample: AuditSample,
  record: DiagnosticRecord,
  status: AuditRow["status"]
): Pick<AuditRow, "reason" | "status"> | null => {
  const { ratingKind, ratingSeason, reason, target } = record;
  if (
    status !== "unverified" &&
    reason === "rating" &&
    ratingKind &&
    (ratingKind !== sample.granularity ||
      (sample.season !== null &&
        ratingSeason !== undefined &&
        ratingSeason !== sample.season))
  ) {
    return { reason: "rating-granularity-mismatch", status: "fail" };
  }
  if (
    status === "pass" &&
    reason === "source-no-rating" &&
    sample.season !== null &&
    Number(target?.match(seasonTarget)?.groups?.season) !== sample.season
  ) {
    return { reason: "no-rating-season-unverified", status: "unverified" };
  }
  return null;
};

const diagnosticReason = (
  record: DiagnosticRecord | undefined,
  status: AuditRow["status"]
): string => {
  if (!record) {
    return "runtime-outcome-incomplete";
  }
  if (record.reason === "source-no-rating" && status === "unverified") {
    return "no-rating-unverified";
  }
  if (record.reason === "source-no-rating" && status === "fail") {
    return "unexpected-rendered-rating";
  }
  if (record.reason === "rating" && status === "fail") {
    return "rating-not-rendered";
  }
  return record.reason;
};

const rowsFromDiagnostics = (
  sample: AuditSample,
  checkedAt: string,
  records: DiagnosticRecord[],
  observations: NetworkObservation[],
  visibleRatings: ReadonlySet<Source>
): AuditRow[] =>
  auditSources.map((source) => {
    const record = records.find((candidate) => candidate.source === source);
    const row = {
      ...sampleRow(sample, checkedAt, source),
      errorCode: record?.errorCode ?? null,
      stage: record?.stage ?? "runtime",
      target: record?.target ?? null,
    };
    const { unverifiedReason } = sample.sources[source];
    if (unverifiedReason) {
      return { ...row, reason: unverifiedReason, status: "unverified" };
    }
    const status = classifyDiagnostic(
      record,
      observations,
      visibleRatings.has(source)
    );
    if (
      status === "unverified" &&
      hasRestrictedObservation(source, observations)
    ) {
      return {
        ...row,
        reason: "network-unavailable-or-restricted",
        status,
      };
    }
    const granularity = record && granularityOutcome(sample, record, status);
    return {
      ...row,
      ...(granularity ?? {
        reason: diagnosticReason(record, status),
        status,
      }),
    };
  });

const unverifiedRows = (
  sample: AuditSample,
  checkedAt: string,
  reason: string,
  stage: string
): AuditRow[] =>
  auditSources.map((source) => ({
    ...sampleRow(sample, checkedAt, source),
    errorCode: null,
    reason,
    stage,
    status: "unverified",
    target: null,
  }));

const escapeCell = (value: string): string =>
  value.replaceAll("|", "\\|").replaceAll(/[\r\n]+/gu, " ");

const renderAuditReport = (rows: AuditRow[]): string => {
  const count = (status: AuditRow["status"]) =>
    rows.filter((row) => row.status === status).length;
  const lines = [
    "# Live rating audit",
    "",
    "This report checks current source reachability and parsing through SubjectPageRuntime. Reference URLs identify sample pages. The runtime discovers its own targets and uses its regular transports.",
    "",
    `${count("pass")} passed, ${count("fail")} failed, ${count("unverified")} unverified. Captured fixture outcomes describe historical evidence.`,
    "",
    "| Checked at (UTC) | Sample | Granularity | Source | Status | Current outcome | Stage | Error | Runtime target | Reference URL | Historical expectation |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const row of rows) {
    const cells = [
      row.checkedAt,
      row.sampleId,
      row.expectedGranularity,
      row.source,
      `**${row.status}**`,
      row.reason,
      row.stage,
      row.errorCode,
      row.target,
      row.sourceUrl,
      row.historicalExpected,
    ];
    lines.push(
      `| ${cells.map((value) => escapeCell(value ?? "—")).join(" | ")} |`
    );
  }
  lines.push(
    "",
    "The audit requires at least one verified passing sample per provider. Unverified rows report gaps in live coverage.",
    ""
  );
  return lines.join("\n");
};

const writeAuditReport = async (rows: AuditRow[]): Promise<string> => {
  const reportPath = path.resolve(
    process.env.DP_RATING_AUDIT_OUTPUT ?? "artifacts/live-rating-audit.md"
  );
  await mkdir(path.dirname(reportPath), { recursive: true });
  await writeFile(reportPath, renderAuditReport(rows), "utf-8");
  return reportPath;
};

export {
  renderAuditReport,
  rowsFromDiagnostics,
  unverifiedRows,
  writeAuditReport,
};
