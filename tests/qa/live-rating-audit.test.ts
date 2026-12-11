// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";

import sampleManifest from "../fixtures/external-ratings/v1/live-audit-samples.json";
import {
  classifyDiagnostic,
  responseIsRestricted,
} from "./live-rating-audit-classification";
import {
  renderAuditReport,
  rowsFromDiagnostics,
} from "./live-rating-audit-report";
import { createSampleTransport } from "./live-rating-audit-transport";
import type { DiagnosticRecord } from "./live-rating-audit-types";

describe("live rating audit classification", () => {
  it("keeps request restrictions and missing outcomes unverified", () => {
    expect(
      classifyDiagnostic({
        errorCode: "network-failure",
        reason: "request-error",
        source: "rt",
        stage: "request",
        target: null,
      })
    ).toBe("unverified");
    expect(classifyDiagnostic(undefined)).toBe("unverified");
    expect(
      classifyDiagnostic(
        {
          errorCode: "invalid-page",
          reason: "parse-error",
          source: "mc",
          stage: "parse",
          target: null,
        },
        [
          {
            finalUrl: "https://www.metacritic.com/",
            restricted: true,
            requestUrl: "https://www.metacritic.com/movie/sample/",
            status: 200,
          },
        ]
      )
    ).toBe("unverified");
    expect(
      classifyDiagnostic({
        errorCode: null,
        reason: "source-no-rating",
        source: "rt",
        stage: "rating",
        target: "m/sample",
      })
    ).toBe("pass");
  });

  it("recognizes new provider blocks without treating ordinary title paths as challenges", () => {
    const url = "https://letterboxd.com/film/casablanca/";
    const response = { finalUrl: url, requestUrl: url, status: 200 };
    expect(
      responseIsRestricted({
        ...response,
        responseText: "<title>Casablanca</title>",
      })
    ).toBeFalsy();
    expect(
      responseIsRestricted({
        ...response,
        responseText: "<title>Just a moment...</title>",
      })
    ).toBeTruthy();
    expect(
      responseIsRestricted({
        ...response,
        finalUrl: "https://login.example.com/",
        responseText: "",
      })
    ).toBeTruthy();
  });
});

const letterboxdRecord: DiagnosticRecord = {
  errorCode: null,
  reason: "rating",
  source: "letterboxd",
  stage: "rating",
  target: "the-shawshank-redemption",
};
const serializdRecord: DiagnosticRecord = {
  errorCode: null,
  reason: "rating",
  source: "serializd",
  stage: "rating",
  target: "https://www.serializd.com/show/Breaking-Bad-1396/season/3572/1",
  ratingKind: "season",
  ratingSeason: 1,
};

const checkedAt = "2026-12-11T00:00:00Z";

describe("five-source audit report", () => {
  const [film, season] = sampleManifest.samples;
  if (!(film && season)) {
    throw new Error("Expected film and season audit samples");
  }

  it("keeps completed ratings when a source is missing and labels unsupported combinations", () => {
    const rows = rowsFromDiagnostics(
      film,
      checkedAt,
      [letterboxdRecord],
      [],
      new Set(["letterboxd"])
    );
    expect(rows.map(({ source, status }) => [source, status])).toStrictEqual([
      ["imdb", "unverified"],
      ["letterboxd", "pass"],
      ["mc", "unverified"],
      ["rt", "unverified"],
      ["serializd", "unverified"],
    ]);
    expect(rows.find(({ source }) => source === "serializd")?.reason).toBe(
      "unsupported-subject"
    );
    expect(renderAuditReport(rows)).toContain(
      "1 passed, 0 failed, 4 unverified"
    );
  });

  it("checks season ratings and keeps restricted pages unverified", () => {
    const visible = new Set([serializdRecord.source]);
    const rows = rowsFromDiagnostics(
      season,
      checkedAt,
      [serializdRecord],
      [],
      visible
    );
    expect(rows.find(({ source }) => source === "serializd")?.status).toBe(
      "pass"
    );
    const wrongSeason = rowsFromDiagnostics(
      season,
      checkedAt,
      [{ ...serializdRecord, ratingSeason: 2 }],
      [],
      visible
    );
    expect(
      wrongSeason.find(({ source }) => source === "serializd")?.reason
    ).toBe("rating-granularity-mismatch");
    const restricted = rowsFromDiagnostics(
      season,
      checkedAt,
      [{ ...serializdRecord, reason: "source-no-rating" }],
      [
        {
          finalUrl: "https://www.serializd.com/captcha",
          requestUrl: "https://www.serializd.com/show/1396",
          restricted: true,
          status: 200,
        },
      ],
      new Set()
    );
    expect(
      restricted.find(({ source }) => source === "serializd")
    ).toMatchObject({
      reason: "network-unavailable-or-restricted",
      status: "unverified",
    });
  });
});

describe("sample network transport", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("isolates completed observations and discards late responses after cleanup", async () => {
    const late = Promise.withResolvers<Response>();
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response("blocked", { status: 403 }))
        .mockReturnValueOnce(late.promise)
        .mockResolvedValueOnce(new Response("ok"))
    );
    const first = createSampleTransport();
    const second = createSampleTransport();
    const url = "https://letterboxd.com/film/the-shawshank-redemption/";
    const blocked = Promise.withResolvers<unknown>();
    first.request({ onload: blocked.resolve, url });
    await blocked.promise;
    const lateLoad = vi.fn<() => void>();
    const lateAbort = vi.fn<() => void>();
    first.request({ onabort: lateAbort, onload: lateLoad, url });
    first.close();
    const available = Promise.withResolvers<unknown>();
    second.request({ onload: available.resolve, url });
    late.resolve(new Response("late block", { status: 403 }));
    await available.promise;
    second.close();

    expect(lateAbort).toHaveBeenCalledOnce();
    expect(lateLoad).not.toHaveBeenCalled();
    expect(
      [first, second].map(({ observations }) =>
        observations.map(({ status }) => status)
      )
    ).toStrictEqual([[403], [200]]);
    expect(
      classifyDiagnostic(
        { ...letterboxdRecord, reason: "parse-error" },
        first.observations,
        false
      )
    ).toBe("unverified");
    expect([
      classifyDiagnostic(letterboxdRecord, first.observations, true),
      classifyDiagnostic(letterboxdRecord, second.observations, true),
    ]).toStrictEqual(["pass", "pass"]);
  });

  it("audits the normal anonymous Serializd API request and observes its response", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("blocked", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    const transport = createSampleTransport();
    const loaded = Promise.withResolvers<unknown>();
    const url = "https://serializddesktop.onrender.com/api/show/1396";
    const headers = { "X-Requested-With": "serializd_vercel" };
    transport.request({ headers, onload: loaded.resolve, url });
    await loaded.promise;
    transport.close();
    expect(fetchMock).toHaveBeenCalledWith(
      url,
      expect.objectContaining({ credentials: "omit", headers })
    );
    expect(transport.observations).toStrictEqual([
      expect.objectContaining({
        requestUrl: url,
        restricted: true,
        status: 403,
      }),
    ]);
  });
});
