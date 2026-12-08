// @vitest-environment node

/**
 * Extended property & formal invariant tests covering:
 * - Interest marking privacy & rating-status coupling (exhaustive)
 * - Discussion URL classification & list href invariants
 * - Wikidata cyclic-graph BFS termination & RT path normalization
 * - Douban image URL validation & single-retry termination
 * - GM request pre-abort, single-settlement & unavailable-error classification
 */

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  classifyDiscussions,
  discussionListHref,
  readNumericParam,
} from "@/domains/subject-discussions/navigation";
import {
  isFilmInstance,
  parseRottenTomatoesPath,
} from "@/modules/subject/api/external-ratings/shared/wikidata-identity";
import type {
  InterestFormState,
  InterestState,
} from "@/shared/components/interest-form/types";
import {
  interestAfterRemoval,
  interestFromSavedForm,
  saveOptionsFromForm,
} from "@/shared/components/interest-form/use-interest-marking";
import {
  isDoubanImageUrl,
  retryDoubanImage,
} from "@/shared/utils/douban-image-url";
import {
  GmResponseUnavailableError,
  gmGetResponse,
} from "@/shared/utils/request";

import { arb, assertInvariant, forAll, forAllExhaustive } from "./pbt";

const gmHandler = vi.hoisted(() => ({
  current: null as
    | ((options: {
        onerror?: () => void;
        onload?: (response: {
          finalUrl: string;
          responseText: string;
          status: number;
        }) => void;
        ontimeout?: () => void;
        url: string;
      }) => unknown)
    | null,
}));

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = ((
    options: Parameters<NonNullable<typeof gmHandler.current>>[0]
  ) => gmHandler.current?.(options)) as never;
});

describe("extended property & formal invariants", () => {
  afterEach(() => {
    gmHandler.current = null;
    vi.restoreAllMocks();
  });

  describe("interest marking privacy & rating-status coupling (exhaustive)", () => {
    it("exhaustively proves isPrivate => !shareToBroadcast, status !== collect => rating === 0, and removal clears state", () => {
      const statuses: InterestFormState["status"][] = ["wish", "do", "collect"];
      const ratings = [0, 1, 2, 3, 4, 5];
      const bools = [false, true];
      const baseInterest: InterestState = {
        ck: "abc",
        comment: "old",
        date: "2026-01-01",
        hasWatching: true,
        loggedIn: true,
        marked: true,
        rating: 4,
        status: "collect",
        tags: ["经典"],
        usefulCount: "12",
      };

      const domain: InterestFormState[] = [];
      for (const status of statuses) {
        for (const rating of ratings) {
          for (const isPrivate of bools) {
            for (const shareToBroadcast of bools) {
              domain.push({
                comment: "short note",
                isPrivate,
                rating,
                shareToBroadcast,
                status,
                tags: ["剧情"],
              });
            }
          }
        }
      }

      const checked = forAllExhaustive(
        domain,
        (form) => {
          const payload = saveOptionsFromForm(form);
          if (form.isPrivate) {
            assertInvariant(
              !payload.shareToBroadcast,
              "Private interest leaked to broadcast"
            );
          }
          if (form.status !== "collect" || form.rating === 0) {
            assertInvariant(
              payload.rating === undefined,
              "Non-collect or zero rating leaked into payload"
            );
          } else {
            assertInvariant(
              payload.rating === form.rating,
              "Collect rating dropped from payload"
            );
          }

          const saved = interestFromSavedForm(baseInterest, form);
          assertInvariant(saved.marked === true, "Saved must be marked");
          assertInvariant(
            saved.status === form.status,
            "Saved status mismatch"
          );
          assertInvariant(
            form.status === "collect"
              ? saved.rating === form.rating
              : saved.rating === 0,
            "Saved rating-status coupling violated"
          );

          const removed = interestAfterRemoval(saved);
          assertInvariant(
            removed.marked === false &&
              removed.status === "none" &&
              removed.rating === 0 &&
              removed.comment === "" &&
              removed.date === "" &&
              removed.tags.length === 0 &&
              removed.usefulCount === "",
            "Removal left stale fields"
          );
          return true;
        },
        "interest-form privacy & rating coupling"
      );
      expect(checked).toBe(72);
    });
  });

  describe("discussion URL classification & list hrefs", () => {
    it("classifies canonical group/forum URLs idempotently and rejects credentials/foreign hosts", () => {
      const idArb = arb.integer(1, 9_999_999);
      const checked = forAll(
        arb.tuple(
          idArb,
          arb.constantFrom("group" as const, "forum" as const),
          arb.constantFrom(
            "recent" as const,
            "hot" as const,
            "elite" as const,
            "time" as const,
            "vote" as const
          ),
          arb.constantFrom("", "12", "abc"),
          arb.constantFrom("", "5", "bad")
        ),
        ([id, kind, view, tab, episode]) => {
          const href =
            kind === "group"
              ? `https://www.douban.com/group/${id}/discussion`
              : `https://movie.douban.com/subject/${id}/discussion/`;
          const source = classifyDiscussions(href);
          assertInvariant(
            source !== undefined &&
              source.kind === kind &&
              source.id === String(id),
            "Failed to classify valid discussion URL"
          );
          if (!source) {
            return false;
          }
          const again = classifyDiscussions(source.href);
          assertInvariant(
            again?.href === source.href && again.kind === source.kind,
            "classifyDiscussions not idempotent"
          );

          const listUrl = new URL(
            discussionListHref(source, view, { episode, tab })
          );
          assertInvariant(
            readNumericParam(listUrl, "tab") !== null &&
              readNumericParam(listUrl, "episode") !== null,
            "Generated invalid numeric filter param"
          );
          return true;
        }
      );

      expect([
        checked,
        classifyDiscussions("https://user:pass@www.douban.com/group/123/"),
        classifyDiscussions("https://evil.example/group/123/"),
        readNumericParam(new URL("https://www.douban.com/?tab=1&tab=2"), "tab"),
      ]).toStrictEqual([200, undefined, undefined, null]);
    });
  });

  describe("Wikidata cyclic-graph BFS termination & RT path normalization", () => {
    it("terminates on cyclic Wikidata graphs (self-loops, 2-cycles) with bounded requests", async () => {
      let fetchCalls = 0;
      gmHandler.current = (options) => {
        fetchCalls += 1;
        const url = new URL(options.url);
        const ids = (url.searchParams.get("ids") ?? "").split("|");
        const entities: Record<string, unknown> = {};
        for (const id of ids) {
          const nextId = id === "Q90001" ? "Q90002" : "Q90001";
          entities[id] = {
            claims: {
              P279: [
                {
                  mainsnak: { datavalue: { value: { id } }, snaktype: "value" },
                  rank: "normal",
                },
                {
                  mainsnak: {
                    datavalue: { value: { id: nextId } },
                    snaktype: "value",
                  },
                  rank: "normal",
                },
              ],
            },
          };
        }
        options.onload?.({
          finalUrl: options.url,
          responseText: JSON.stringify({ entities }),
          status: 200,
        });
        return { abort: () => {} };
      };

      const controller = new AbortController();
      const result = await isFilmInstance(
        ["Q90001", "Q90002"],
        controller.signal
      );
      expect(result).toBeFalsy();
      expect(fetchCalls).toBeLessThanOrEqual(4);
    });

    it("parses valid RT series/season paths and rejects non-positive seasons or unsafe paths", () => {
      const scriptPath = `${"javascript"}:alert(1)`;
      const checked = forAll(
        arb.oneOf(
          arb.constantFrom(
            "m/the_shawshank_redemption",
            "/tv/breaking_bad/s01/",
            "tv/breaking_bad/s00",
            "tv/breaking_bad",
            scriptPath,
            "../../etc/passwd",
            ""
          ),
          arb.string({ maxLength: 30 })
        ),
        (raw) => {
          const parsed = parseRottenTomatoesPath(raw);
          if (parsed === null) {
            return true;
          }
          if (parsed.kind === "season") {
            assertInvariant(
              Number.isSafeInteger(parsed.season) && parsed.season > 0,
              `Non-positive season: ${parsed.season}`
            );
          }
          return parsed.kind === "movie" ? true : parsed.series.length > 0;
        }
      );
      expect([
        checked,
        parseRottenTomatoesPath("tv/breaking_bad/s01"),
        parseRottenTomatoesPath("tv/breaking_bad/s00"),
      ]).toStrictEqual([
        200,
        { kind: "season", season: 1, series: "breaking_bad" },
        null,
      ]);
    });
  });

  describe("Douban image URL safety & single-retry termination", () => {
    it("rejects non-doubanio/port/credential URLs and retryDoubanImage terminates in at most 1 retry", () => {
      const checked = forAll(
        arb.integer(1, 9),
        (shard) => {
          const fakeImg = {
            removeAttribute: () => {},
            src: `https://img${shard}.doubanio.com/view/photo/l/public/p123.jpg`,
            srcset: "",
          } as unknown as HTMLImageElement;

          const first = retryDoubanImage(fakeImg);
          const second = retryDoubanImage(fakeImg);
          assertInvariant(
            !second,
            "retryDoubanImage did not terminate after 1 retry"
          );
          assertInvariant(
            shard === 1
              ? !first
              : first && fakeImg.src.startsWith("https://img1.doubanio.com/"),
            "Unexpected retry transition"
          );
          return true;
        },
        { numRuns: 30 }
      );

      expect([
        checked,
        isDoubanImageUrl("https://img9.doubanio.com/a.jpg"),
        isDoubanImageUrl("https://img9.doubanio.com:443/a.jpg"),
        isDoubanImageUrl("https://img9.doubanio.com:8443/a.jpg"),
        isDoubanImageUrl("https://u:p@img9.doubanio.com/a.jpg"),
        isDoubanImageUrl("http://img9.doubanio.com/a.jpg"),
      ]).toStrictEqual([30, true, true, false, false, false]);
    });
  });

  describe("GM request lifecycle", () => {
    it("rejects immediately on pre-aborted signal without invoking GM_xmlhttpRequest", async () => {
      let called = false;
      gmHandler.current = () => {
        called = true;
        return { abort: () => {} };
      };
      const controller = new AbortController();
      controller.abort();

      await expect(
        gmGetResponse("https://movie.douban.com/", undefined, {
          signal: controller.signal,
        })
      ).rejects.toMatchObject({ name: "AbortError" });
      expect(called).toBeFalsy();
    });

    it("classifies status 0, 408, 5xx, onerror, and ontimeout as GmResponseUnavailableError", async () => {
      const cases = [
        { kind: "status" as const, status: 0 },
        { kind: "status" as const, status: 408 },
        { kind: "status" as const, status: 500 },
        { kind: "status" as const, status: 503 },
        { kind: "error" as const },
        { kind: "timeout" as const },
      ];

      const results = await Promise.all(
        cases.map(async (testCase) => {
          gmHandler.current = (options) => {
            if (testCase.kind === "status") {
              options.onload?.({
                finalUrl: options.url,
                responseText: "",
                status: testCase.status,
              });
            } else if (testCase.kind === "error") {
              options.onerror?.();
            } else {
              options.ontimeout?.();
            }
            return { abort: () => {} };
          };
          try {
            await gmGetResponse("https://movie.douban.com/");
            return false;
          } catch (error: unknown) {
            return error instanceof GmResponseUnavailableError;
          }
        })
      );

      expect(results).toStrictEqual([true, true, true, true, true, true]);
    });
  });
});
