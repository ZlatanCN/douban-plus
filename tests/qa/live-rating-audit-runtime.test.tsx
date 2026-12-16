// @vitest-environment-options {"settings":{"fetch":{"disableSameOriginPolicy":true}}}

import { render } from "preact";
import { describe, expect, it, vi } from "vitest";

import { buildContext } from "@/modules/subject/resolve/context";
import type { RatingUpdate } from "@/modules/subject/resolve/orchestrate";
import { SubjectPageRuntime } from "@/modules/subject/runtime/page-runtime";
import { readSubjectData } from "@/modules/subject/runtime/read-subject-data";

import sampleManifest from "../fixtures/external-ratings/v1/live-audit-samples.json";
import { renderIntoRoot } from "../helpers/render";
import {
  mockGmXmlHttpRequest,
  setupSubjectRuntimeHooks,
} from "../runtime/subject-runtime-test-utils";
import {
  rowsFromDiagnostics,
  unverifiedRows,
  writeAuditReport,
} from "./live-rating-audit-report";
import { createSampleTransport } from "./live-rating-audit-transport";
import { auditSources } from "./live-rating-audit-types";
import type {
  AuditRow,
  AuditSample,
  DiagnosticRecord,
  Source,
} from "./live-rating-audit-types";

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = vi.fn<
    NonNullable<typeof globalThis.GM_xmlhttpRequest>
  >() as never;
});

const outcomeTimeout = 60_000;
const auditSample = async (sample: AuditSample): Promise<AuditRow[]> => {
  const checkedAt = new Date().toISOString();
  const outcomes = new Map<Source, RatingUpdate>();
  const transport = createSampleTransport();
  localStorage.clear();
  mockGmXmlHttpRequest.mockImplementation(transport.request as never);
  let root: HTMLElement | undefined;
  try {
    const snapshot = await readSubjectData(sample.doubanSubjectId).catch(
      () => null
    );
    const blocked = transport.observations.some(
      ({ restricted, status }) => restricted && status !== null
    );
    if (!snapshot || blocked) {
      return unverifiedRows(
        sample,
        checkedAt,
        blocked ? "douban-source-restricted" : "douban-source-unavailable",
        "douban-extraction"
      );
    }
    const context = buildContext(snapshot.data);
    if (
      context.kind !== sample.granularity ||
      context.season !== sample.season
    ) {
      return unverifiedRows(
        sample,
        checkedAt,
        "douban-granularity-unverified",
        "douban-extraction"
      );
    }

    root = renderIntoRoot(
      <SubjectPageRuntime
        data={snapshot.data}
        doc={document}
        onRatingUpdate={(update) => outcomes.set(update.source, update)}
      />
    );
    try {
      await vi.waitFor(
        () => {
          if (
            auditSources.some(
              (source) => outcomes.get(source)?.result.status !== "resolved"
            )
          ) {
            throw new Error("Rating outcomes are still pending");
          }
        },
        { interval: 250, timeout: outcomeTimeout }
      );
    } catch {
      // The report uses the resolved outcomes even when another source times out.
    }
    const records: DiagnosticRecord[] = [];
    const visibleRatings = new Set<Source>();
    for (const [source, update] of outcomes) {
      const { diagnostic, status } = update.result;
      if (status !== "resolved" || !diagnostic) {
        continue;
      }
      const rating = update.source === "imdb" ? null : update.result.rating;
      records.push({
        ...diagnostic,
        ratingKind: rating?.object.kind,
        ratingSeason:
          rating && "season" in rating.object
            ? rating.object.season
            : undefined,
        source,
      });
    }
    for (const source of auditSources) {
      const scores = root.querySelectorAll(
        `.atv-rating-panel-${source} .atv-rating-panel-score`
      );
      if ([...scores].some((node) => Boolean(node.textContent?.trim()))) {
        visibleRatings.add(source);
      }
    }
    return rowsFromDiagnostics(
      sample,
      checkedAt,
      records,
      transport.observations,
      visibleRatings
    );
  } finally {
    if (root) {
      render(null, root);
      root.remove();
    }
    transport.close();
  }
};

const liveAuditEnabled = process.env.DP_LIVE_RATING_AUDIT === "1";

describe.skipIf(!liveAuditEnabled)("opt-in live rating audit", () => {
  setupSubjectRuntimeHooks();

  it(
    "writes pass/fail/unverified outcomes for all five sources",
    async () => {
      const rows: AuditRow[] = [];
      for (const sample of sampleManifest.samples) {
        // eslint-disable-next-line no-await-in-loop -- each sample owns the installed GM transport until unmount.
        rows.push(...(await auditSample(sample)));
      }

      const reportPath = await writeAuditReport(rows);
      console.info(`Live rating audit report: ${reportPath}`);
      expect(rows).toHaveLength(
        sampleManifest.samples.length * auditSources.length
      );
      expect(rows.filter((row) => row.status === "fail")).toStrictEqual([]);
      const unverifiedSources = auditSources.filter(
        (source) =>
          !rows.some((row) => row.source === source && row.status === "pass")
      );
      expect(
        unverifiedSources,
        "No verified sample for these sources"
      ).toStrictEqual([]);
    },
    sampleManifest.samples.length * (outcomeTimeout + 30_000)
  );
});
