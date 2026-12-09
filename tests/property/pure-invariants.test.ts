// @vitest-environment node

/**
 * Pure-domain property tests and exhaustive formal invariant verifications
 * mined from the 97 historical fix commits and implicit codebase invariants.
 */

import { describe, expect, it } from "vitest";

import type { UploadEntry } from "@/domains/photo-upload/upload-api";
import { showsUploadCountry } from "@/domains/photo-upload/upload-api";
import {
  getEntryErrors,
  isValidUploadEntry,
} from "@/domains/photo-upload/use-photo-upload";
import type { Review } from "@/domains/review-reader/domain";
import { reviewVoteApi } from "@/domains/review-reader/review-vote-state";
import { searchComments } from "@/domains/subject-comments/browse";
import {
  reviewScoreCounts,
  searchReviews,
} from "@/domains/subject-reviews/browse";
import { createMovieHomePaging } from "@/modules/movie-home/paging";
import {
  moveLayoutModule,
  SIDES,
  swapLayoutModules,
} from "@/modules/people/settings/layout/layout";
import type { Layout } from "@/modules/people/settings/layout/layout";
import {
  parseResponse,
  parseSeasonEpisodes,
} from "@/modules/subject/api/external-ratings/imdb/parsers";
import { feedHref } from "@/modules/subject/comments/comments-feed";
import {
  thumbnailPhoto,
  upgradePhoto,
  upgradePoster,
} from "@/modules/subject/extract/image-urls";
import {
  extractEnglishSeriesName,
  extractYearFromH1,
} from "@/modules/subject/extract/title-helpers";
import {
  nextPage,
  reviewsFeedHref,
} from "@/modules/subject/reviews/reviews-feed";
import { normalizeInterestTags } from "@/shared/components/interest-form/normalize-tags";
import {
  enhancedPageRoutes,
  matchesPageRoute,
} from "@/shared/runtime/page-routes";
import { formatDoubanRating } from "@/shared/utils/format-douban-rating";
import {
  ratingDistribution,
  ratingScoreCounts,
  scoreOf,
} from "@/shared/utils/rating-bands";
import type { ScoreFilterKey } from "@/shared/utils/rating-bands";
import { runVoteTransition } from "@/shared/voting/use-vote-action";

import { arb, assertInvariant, forAll, forAllExhaustive } from "./pbt";

const routes = Object.values(enhancedPageRoutes);
const scoreKeys: readonly ScoreFilterKey[] = ["all", "h", "m", "l"];
const validRatingFormat = /^(?:[0-9]\.[0-9]|10\.0)$/u;

const makeLayoutModule = (id: string, verticalOnly: boolean) => ({
  empty: false,
  id,
  label: id,
  token: id,
  verticalOnly,
});

describe("property & formal invariants — pure domains", () => {
  describe("page route matching", () => {
    const hostArb = arb.constantFrom(
      "movie.douban.com",
      "www.douban.com",
      "book.douban.com",
      "music.douban.com",
      "evil.douban.com"
    );
    const pathArb = arb.oneOf(
      arb.constantFrom(
        "/",
        "/explore",
        "/subject/1292052",
        "/subject/1292052/",
        "/subject/1292052/comments",
        "/subject/1292052/reviews/",
        "/subject/1292052/all_photos",
        "/subject/1292052/celebrities/",
        "/subject/new",
        "/subject/mine/",
        "/subject/abc",
        "/people/mine",
        "/people/MINE/",
        "/people/new",
        "/people/settings/",
        "/people/ahbei",
        "/people/123456/",
        "/personage/27258384",
        "/personage/not-a-number"
      ),
      arb.transform(
        arb.tuple(
          arb.constantFrom("/subject/", "/people/", "/personage/", "/other/"),
          arb.string({
            alphabet: "abc0123456789_-",
            maxLength: 10,
            minLength: 1,
          }),
          arb.constantFrom(
            "",
            "/",
            "/comments",
            "/reviews",
            "/all_photos",
            "/celebrities",
            "/photos"
          )
        ),
        ([prefix, seg, suffix]) => `${prefix}${seg}${suffix}`
      )
    );

    it("proves mutual exclusion and trailing-slash invariance", () => {
      const checked = forAll(
        arb.tuple(hostArb, pathArb),
        ([hostname, pathname]) => {
          const matched = routes.filter((route) =>
            matchesPageRoute(route, { hostname, pathname })
          );
          assertInvariant(
            matched.length <= 1,
            `Matched ${matched.length} routes`
          );
          if (pathname !== "/" && !pathname.endsWith("/")) {
            for (const route of routes) {
              assertInvariant(
                matchesPageRoute(route, { hostname, pathname }) ===
                  matchesPageRoute(route, {
                    hostname,
                    pathname: `${pathname}/`,
                  }),
                "Trailing-slash mismatch"
              );
            }
          }
          return true;
        }
      );
      expect(checked).toBe(200);
    });

    it("rejects non-numeric /subject/* and reserved /people/* paths", () => {
      const nonNumericSubjects = [
        "/subject/new",
        "/subject/mine",
        "/subject/explore/",
        "/subject/123abc",
      ];
      const reservedPeople = [
        "/people/mine",
        "/people/MINE/",
        "/people/New",
        "/people/SETTINGS/",
      ];
      expect(
        nonNumericSubjects.every(
          (pathname) =>
            !matchesPageRoute(enhancedPageRoutes.subject, {
              hostname: "movie.douban.com",
              pathname,
            })
        )
      ).toBeTruthy();
      expect(
        reservedPeople.every(
          (pathname) =>
            !matchesPageRoute(enhancedPageRoutes.people, {
              hostname: "www.douban.com",
              pathname,
            })
        )
      ).toBeTruthy();
    });
  });

  describe(formatDoubanRating, () => {
    it("never emits invalid strings or '0.0' and is strictly idempotent", () => {
      const valueArb = arb.oneOf(
        arb.double({ max: 15, min: -5 }),
        arb.constantFrom<unknown>(
          0,
          0.001,
          0.04,
          0.049,
          0.05,
          0.1,
          9.99,
          10,
          10.01,
          "0.0",
          "0.04",
          " 8.7 ",
          "10",
          "Infinity",
          "",
          null,
          undefined
        ),
        arb.string({ maxLength: 10 })
      );

      const checked = forAll(
        valueArb,
        (input) => {
          const out = formatDoubanRating(input);
          if (out === null) {
            return true;
          }
          assertInvariant(validRatingFormat.test(out), `Bad format: ${out}`);
          assertInvariant(out !== "0.0", "Emitted 0.0");
          assertInvariant(formatDoubanRating(out) === out, "Not idempotent");
          return true;
        },
        { numRuns: 400 }
      );
      expect(checked).toBe(400);
    });
  });

  describe("rating-bands & Hamilton exact sum", () => {
    it("keeps scoreOf, ratingScoreCounts, and ratingDistribution consistent on arbitrary numbers", () => {
      const ratingArb = arb.oneOf(
        arb.constantFrom(null, 0, 1, 2, 3, 4, 5),
        arb.constantFrom(
          Number.NaN,
          Number.POSITIVE_INFINITY,
          Number.NEGATIVE_INFINITY,
          -1,
          2.5,
          6
        )
      );

      const checked = forAll(
        arb.array(
          arb.transform(ratingArb, (rating) => ({ rating })),
          { maxLength: 40 }
        ),
        (items) => {
          const counts = ratingScoreCounts(items);
          const validCount = items.filter(
            ({ rating }) =>
              rating !== null &&
              Number.isInteger(rating) &&
              rating >= 1 &&
              rating <= 5
          ).length;
          assertInvariant(counts.all === items.length, "counts.all mismatch");
          assertInvariant(
            counts.h + counts.m + counts.l === validCount,
            "counts sum mismatch"
          );

          for (const key of scoreKeys) {
            const dist = ratingDistribution(items, key);
            const expectedNonEmpty =
              key === "all" ? validCount > 0 : counts[key] > 0;
            assertInvariant(
              dist.length > 0 === expectedNonEmpty,
              `emptiness disagreement for ${key}`
            );
            if (dist.length > 0) {
              const percentSum = dist.reduce((s, seg) => s + seg.percent, 0);
              const fractionSum = dist.reduce((s, seg) => s + seg.fraction, 0);
              assertInvariant(percentSum === 100, `sum=${percentSum}`);
              assertInvariant(
                Math.abs(fractionSum - 1) < 1e-12,
                `fractionSum=${fractionSum}`
              );
            }
          }
          return true;
        },
        { numRuns: 300 }
      );
      expect(checked).toBe(300);
      expect([scoreOf(Number.NaN), scoreOf(6), scoreOf(-1)]).toStrictEqual([
        "all",
        "all",
        "all",
      ]);
    });

    it("exhaustively proves Hamilton sum === 100 over all 3,124 star-count combinations up to 4 per star", () => {
      const domain: number[][] = [];
      for (let s1 = 0; s1 <= 4; s1 += 1) {
        for (let s2 = 0; s2 <= 4; s2 += 1) {
          for (let s3 = 0; s3 <= 4; s3 += 1) {
            for (let s4 = 0; s4 <= 4; s4 += 1) {
              for (let s5 = 0; s5 <= 4; s5 += 1) {
                if (s1 + s2 + s3 + s4 + s5 > 0) {
                  domain.push([s1, s2, s3, s4, s5]);
                }
              }
            }
          }
        }
      }

      const checked = forAllExhaustive(
        domain,
        ([s1, s2, s3, s4, s5]) => {
          const items = [
            ...Array.from({ length: s1 }, () => ({ rating: 1 })),
            ...Array.from({ length: s2 }, () => ({ rating: 2 })),
            ...Array.from({ length: s3 }, () => ({ rating: 3 })),
            ...Array.from({ length: s4 }, () => ({ rating: 4 })),
            ...Array.from({ length: s5 }, () => ({ rating: 5 })),
          ];
          const dist = ratingDistribution(items, "all");
          return dist.reduce((sum, seg) => sum + seg.percent, 0) === 100;
        },
        "Hamilton 5-star distribution"
      );
      expect(checked).toBe(3124);
    });
  });

  describe("title-helpers & image-urls", () => {
    it("extractYearFromH1 reads only trailing (YYYY) and extractEnglishSeriesName preserves s-ending words", () => {
      const checked = forAll(
        arb.tuple(
          arb.string({ alphabet: "abc 0123456789中文", maxLength: 20 }),
          arb.integer(1900, 2030),
          arb.integer(1900, 2030)
        ),
        ([prefix, midYear, endYear]) =>
          extractYearFromH1(`${prefix} ${midYear} (${endYear})`) ===
          String(endYear)
      );
      expect(checked).toBe(200);
      expect([
        extractEnglishSeriesName("Ocean's 11 (2001)"),
        extractEnglishSeriesName("Fast & Furious 9 (2021)"),
        extractEnglishSeriesName("The Boys 2"),
        extractEnglishSeriesName(
          "权力的游戏 第五季 Game of Thrones Season 5 (2015)"
        ),
        extractEnglishSeriesName("Breaking Bad S3 (2010)"),
        extractEnglishSeriesName("Kill Bill Vol 2 (2004)"),
      ]).toStrictEqual([
        "Ocean's 11",
        "Fast & Furious 9",
        "The Boys 2",
        "Game of Thrones",
        "Breaking Bad",
        "Kill Bill",
      ]);
    });

    it("proves upgradePoster, upgradePhoto, and thumbnailPhoto are idempotent on percent-encoded URLs", () => {
      const urlArb = arb.transform(
        arb.tuple(
          arb.constantFrom(
            "https://img1.doubanio.com/view/photo/s_ratio_poster/public/",
            "https://img2.doubanio.com/view/photo/sqxs/public/",
            "https://img9.doubanio.com/view/photo/m/public/"
          ),
          arb.string({
            alphabet: "abc123 _-%20%2F%25中文",
            maxLength: 16,
            minLength: 1,
          })
        ),
        ([base, tail]) => `${base}${tail}.jpg`
      );

      const checked = forAll(urlArb, (url) => {
        const p1 = upgradePoster(url);
        const h1 = upgradePhoto(url);
        const t1 = thumbnailPhoto(url);
        return (
          upgradePoster(p1) === p1 &&
          upgradePhoto(h1) === h1 &&
          thumbnailPhoto(t1) === t1
        );
      });
      expect(checked).toBe(200);
    });
  });

  describe("movie-home paging", () => {
    it("enforces finite pageCount >= 1 and exact list partition", () => {
      const checkedBounds = forAll(
        arb.double({ max: 500, min: -50 }),
        (count) => {
          const paging = createMovieHomePaging(count);
          assertInvariant(
            Number.isSafeInteger(paging.pageCount) && paging.pageCount >= 1,
            `Invalid pageCount=${paging.pageCount}`
          );
          for (const probe of [
            Number.NaN,
            -5,
            0,
            1,
            2,
            999,
            Number.POSITIVE_INFINITY,
          ]) {
            const clamped = paging.clampPage(probe);
            assertInvariant(
              Number.isSafeInteger(clamped) &&
                clamped >= 1 &&
                clamped <= paging.pageCount,
              `Out-of-bounds clamp=${clamped}`
            );
          }
          return true;
        }
      );

      const checkedPartition = forAll(
        arb.array(arb.integer(1, 1000), { maxLength: 35 }),
        (movies) => {
          const paging = createMovieHomePaging(movies.length);
          const reassembled: number[] = [];
          for (let page = 1; page <= paging.pageCount; page += 1) {
            const slice = paging.moviesOnPage(movies, page);
            assertInvariant(
              slice.length <= paging.pageSize,
              "Page exceeded pageSize"
            );
            reassembled.push(...slice);
          }
          return (
            reassembled.length === movies.length &&
            reassembled.every((item, idx) => item === movies[idx])
          );
        }
      );

      expect([checkedBounds, checkedPartition]).toStrictEqual([200, 200]);
    });
  });

  describe("IMDb parsers", () => {
    const edgeArb = arb.record({
      node: arb.record({
        ratingsSummary: arb.record({
          aggregateRating: arb.oneOf(
            arb.double({
              max: 10,
              min: 0.1,
              noDefaultInfinity: true,
              noNaN: true,
            }),
            arb.constantFrom(-1, 0, 10.5, Number.NaN, undefined)
          ),
          voteCount: arb.oneOf(
            arb.integer(1, 50_000),
            arb.constantFrom(0, -5, 1.5, Number.NaN, undefined)
          ),
        }),
      }),
    });

    it("satisfies weighted-mean convexity, permutation invariance, and parseResponse safety", () => {
      const checkedEdges = forAll(
        arb.array(edgeArb, { maxLength: 20 }),
        (edges) => {
          const result = parseSeasonEpisodes(edges);
          const valid = edges
            .map((e) => e.node.ratingsSummary)
            .filter(
              (r): r is { aggregateRating: number; voteCount: number } =>
                typeof r.aggregateRating === "number" &&
                Number.isFinite(r.aggregateRating) &&
                r.aggregateRating >= 0 &&
                r.aggregateRating <= 10 &&
                typeof r.voteCount === "number" &&
                Number.isSafeInteger(r.voteCount) &&
                r.voteCount > 0
            );

          if (valid.length === 0) {
            return result === null;
          }
          assertInvariant(result !== null, "Expected non-null rating");
          if (!result) {
            return false;
          }
          const scores = valid.map((v) => v.aggregateRating);
          const minScore = Math.floor(Math.min(...scores) * 10) / 10;
          const maxScore = Math.ceil(Math.max(...scores) * 10) / 10;
          assertInvariant(
            result.rating.score >= minScore - 1e-9 &&
              result.rating.score <= maxScore + 1e-9,
            "Convexity violated"
          );
          assertInvariant(
            result.rating.count === valid.reduce((s, v) => s + v.voteCount, 0),
            "Vote sum mismatch"
          );
          const reversed = parseSeasonEpisodes([...edges].toReversed());
          return (
            reversed?.rating.score === result.rating.score &&
            reversed?.rating.count === result.rating.count
          );
        }
      );

      const checkedParse = forAll(arb.string({ maxLength: 60 }), (raw) => {
        parseResponse(raw);
        return true;
      });
      expect([checkedEdges, checkedParse]).toStrictEqual([200, 200]);
    });
  });

  describe("vote state machine (exhaustive transition proof)", () => {
    it("verifies all 18 (initialVoted x dir x outcome) transitions and reviewVoteApi.toItem", async () => {
      const initialVoteds = [null, "useful", "useless"] as const;
      const dirs = ["useful", "useless"] as const;
      const outcomes = [
        { ok: true as const, usefulCount: 11, uselessCount: 4 },
        { ok: false as const },
        { ok: false as const, unconfirmed: true as const },
      ];

      const cases = initialVoteds.flatMap((initialVoted) =>
        dirs.flatMap((dir) =>
          outcomes.map((outcome) => ({ dir, initialVoted, outcome }))
        )
      );

      await Promise.all(
        cases.map(async ({ dir, initialVoted, outcome }) => {
          let state: {
            unconfirmed?: true;
            usefulCount: number;
            uselessCount: number;
            voted: "useful" | "useless" | null;
          } = {
            usefulCount: 5,
            uselessCount: 2,
            voted: initialVoted,
          };
          const initialSnapshot = { ...state };
          await runVoteTransition(
            reviewVoteApi,
            {
              getState: () => state,
              onVote: () => Promise.resolve(outcome),
              setState: (next) => {
                state = next;
              },
            },
            dir
          );

          if (outcome.ok) {
            assertInvariant(
              state.usefulCount === 11 &&
                state.uselessCount === 4 &&
                state.voted === dir,
              "Server reconciliation failed"
            );
          } else if ("unconfirmed" in outcome && outcome.unconfirmed) {
            assertInvariant(
              state.unconfirmed === true &&
                state.usefulCount === initialSnapshot.usefulCount &&
                state.uselessCount === initialSnapshot.uselessCount &&
                state.voted === initialSnapshot.voted,
              "Unconfirmed lock failed"
            );
          } else {
            assertInvariant(
              state.unconfirmed === undefined &&
                state.usefulCount === initialSnapshot.usefulCount &&
                state.uselessCount === initialSnapshot.uselessCount &&
                state.voted === initialSnapshot.voted,
              "Rollback failed"
            );
          }

          const baseReview: Review = {
            avatar: "",
            content: "",
            id: "123",
            link: "",
            name: "u",
            ratingWord: "",
            spoiler: false,
            stars: 4,
            time: "",
            title: "t",
            usefulCount: 5,
            uselessCount: 2,
            ...(initialVoted ? { voted: initialVoted } : {}),
          };
          const synced = reviewVoteApi.toItem(baseReview, state);
          assertInvariant(
            synced.usefulCount === state.usefulCount &&
              synced.uselessCount === state.uselessCount &&
              (synced.voted ?? null) === state.voted,
            "toItem failed to sync voted/counts"
          );
        })
      );
      expect(cases).toHaveLength(18);
    });
  });

  describe("tags, layout editor, feeds, search, and photo upload", () => {
    it("proves normalizeInterestTags idempotency and deduplication", () => {
      const checked = forAll(arb.string({ maxLength: 40 }), (raw) => {
        const once = normalizeInterestTags(raw);
        const twice = normalizeInterestTags(once.join("  "));
        return (
          twice.length === once.length &&
          twice.every((t, i) => t === once[i]) &&
          new Set(once).size === once.length &&
          once.every((tag) => tag.trim() === tag && tag.length > 0)
        );
      });
      expect(checked).toBe(200);
    });

    it("proves layout swap involution and move multiset/verticalOnly preservation", () => {
      const layoutArb = arb.transform(
        arb.array(arb.boolean(), { maxLength: 8, minLength: 2 }),
        (flags): Layout => {
          const split = Math.max(1, Math.floor(flags.length / 2));
          return {
            left: flags
              .slice(0, split)
              .map((v, i) => makeLayoutModule(`l${i}`, v)),
            right: flags
              .slice(split)
              .map((v, i) => makeLayoutModule(`r${i}`, v)),
          };
        }
      );

      const checkedSwap = forAll(
        arb.tuple(
          layoutArb,
          arb.constantFrom(...SIDES),
          arb.nat(6),
          arb.nat(6)
        ),
        ([layout, side, i, j]) => {
          const col = layout[side];
          if (col.length === 0) {
            return true;
          }
          const a = (col[i % col.length] as (typeof col)[number]).id;
          const b = (col[j % col.length] as (typeof col)[number]).id;
          const swapped = swapLayoutModules(layout, side, a, b);
          const restored = swapLayoutModules(swapped, side, a, b);
          return JSON.stringify(restored) === JSON.stringify(layout);
        }
      );

      const checkedMove = forAll(
        arb.tuple(
          layoutArb,
          arb.constantFrom(...SIDES),
          arb.constantFrom(...SIDES),
          arb.nat(6),
          arb.nat(6),
          arb.boolean()
        ),
        ([layout, from, to, srcIdx, anchorIdx, after]) => {
          const srcCol = layout[from];
          if (srcCol.length === 0) {
            return true;
          }
          const moving = srcCol[
            srcIdx % srcCol.length
          ] as (typeof srcCol)[number];
          const targetCol = layout[to];
          const anchor =
            targetCol.length > 0
              ? (
                  targetCol[
                    anchorIdx % targetCol.length
                  ] as (typeof targetCol)[number]
                ).id
              : undefined;
          const next = moveLayoutModule(layout, from, moving.id, {
            after,
            anchor,
            side: to,
          });
          const beforeIds = [...layout.left, ...layout.right]
            .map((m) => m.id)
            .toSorted()
            .join(",");
          const afterIds = [...next.left, ...next.right]
            .map((m) => m.id)
            .toSorted()
            .join(",");
          if (moving.verticalOnly && from !== to) {
            return next === layout;
          }
          return beforeIds === afterIds;
        }
      );
      expect([checkedSwap, checkedMove]).toStrictEqual([200, 200]);
    });

    it("enforces feedHref cleanup and reviews nextPage strict forward monotonicity", () => {
      const checkedComments = forAll(
        arb.tuple(
          arb.constantFrom("hot" as const, "new" as const, "follows" as const),
          arb.constantFrom(
            "all" as const,
            "h" as const,
            "m" as const,
            "l" as const
          )
        ),
        ([sort, score]) => {
          const result = new URL(
            feedHref(
              "https://movie.douban.com/subject/1292052/comments?start=40&percent_type=h&sort=new_score",
              sort,
              score
            )
          );
          if (result.searchParams.has("start")) {
            return false;
          }
          return sort === "hot" && score !== "all"
            ? result.searchParams.get("percent_type") === score
            : !result.searchParams.has("percent_type");
        }
      );

      const checkedReviews = forAll(
        arb.oneOf(
          arb.string({ maxLength: 30 }),
          arb.transform(
            arb.integer(-20, 100),
            (offset) =>
              `https://movie.douban.com/subject/1292052/reviews?start=${offset}`
          ),
          arb.constantFrom(
            "?start=40",
            "https://evil.example/subject/1292052/reviews?start=40",
            "https://movie.douban.com/subject/1292052/reviews?start=40&sort=time",
            "https://movie.douban.com/subject/1292052/reviews?start=40&rating=5",
            "://malformed"
          )
        ),
        (candidate) => {
          const result = nextPage(
            "https://movie.douban.com/subject/1292052/reviews?start=20",
            candidate
          );
          if (!result) {
            return true;
          }
          const parsed = new URL(result);
          return (
            parsed.origin === "https://movie.douban.com" &&
            Number(parsed.searchParams.get("start")) > 20
          );
        }
      );

      expect([
        checkedComments,
        checkedReviews,
        reviewsFeedHref(
          "https://movie.douban.com/subject/1292052/reviews?start=20",
          "hot"
        ),
      ]).toStrictEqual([
        200,
        200,
        "https://movie.douban.com/subject/1292052/reviews",
      ]);
    });

    it("proves search monotonicity and exhaustive photo-upload validation agreement", () => {
      const commentArb = arb.record({
        author: arb.record({
          avatar: arb.constant(null),
          href: arb.constant(null),
          name: arb.string({ alphabet: "abc中文 ", maxLength: 10 }),
        }),
        content: arb.string({ alphabet: "abc电影好评 ", maxLength: 20 }),
        id: arb.string({ alphabet: "0123456789", maxLength: 6, minLength: 1 }),
        location: arb.constant(null),
        rating: arb.constantFrom(null, 1, 2, 3, 4, 5),
        status: arb.constant(null),
        time: arb.constant(null),
        votes: arb.record({
          canVote: arb.constant(true),
          count: arb.nat(100),
          requiresLogin: arb.constant(false),
          voted: arb.constant(false),
        }),
      });

      const checkedSearch = forAll(
        arb.tuple(
          arb.array(commentArb, { maxLength: 15 }),
          arb.string({ alphabet: "abc电影", maxLength: 4 }),
          arb.string({ alphabet: "abc电影", maxLength: 3 })
        ),
        ([comments, q1, q2]) => {
          const idResult = searchComments(comments, "", "all");
          if (idResult.length !== comments.length) {
            return false;
          }
          const r1 = new Set(searchComments(comments, q1, "all"));
          return searchComments(comments, q1 + q2, "all").every((item) =>
            r1.has(item)
          );
        }
      );

      const reviewItems = [
        {
          author: { avatar: "", href: "", name: "Alice" },
          content: "great film",
          href: "https://movie.douban.com/review/1/",
          id: "1",
          ratingWord: "力荐",
          reply: null,
          spoiler: false,
          stars: 5,
          time: "",
          title: "Masterpiece",
          usefulCount: 1,
          uselessCount: 0,
        },
        {
          author: { avatar: "", href: "", name: "Bob" },
          content: "boring",
          href: "https://movie.douban.com/review/2/",
          id: "2",
          ratingWord: "较差",
          reply: null,
          spoiler: false,
          stars: 2,
          time: "",
          title: "Skip it",
          usefulCount: 0,
          uselessCount: 1,
        },
      ];
      expect(searchReviews(reviewItems, "", "all")).toStrictEqual(reviewItems);
      expect(reviewScoreCounts(reviewItems, [], 2)).toStrictEqual({
        all: 2,
        h: 1,
        l: 1,
        m: 0,
      });

      const types = ["", "101", "102", "103", "104", "999"];
      const countries = ["", "china", "add"];
      const customCountries = ["", "   ", "日本"];
      const descriptions = ["", "a".repeat(140), "a".repeat(141)];
      const typeGroups = [
        {
          label: "海报",
          options: [
            { label: "官方海报", value: "101" },
            { label: "剧照", value: "102" },
            { label: "壁纸", value: "103" },
            { label: "截图", value: "104" },
          ],
        },
      ];
      const domain: UploadEntry[] = [];
      for (const type of types) {
        for (const country of countries) {
          for (const customCountry of customCountries) {
            for (const description of descriptions) {
              domain.push({
                countries: [],
                country,
                customCountry,
                description,
                id: "1",
                name: "photo.jpg",
                src: "",
                type,
                typeGroups,
              });
            }
          }
        }
      }
      const checkedUpload = forAllExhaustive(
        domain,
        (entry) => {
          const errors = getEntryErrors(entry);
          const expectedValid = !(
            errors.country ||
            errors.description ||
            errors.type
          );
          if (!showsUploadCountry(entry.type) && errors.country) {
            return false;
          }
          return isValidUploadEntry(entry) === expectedValid;
        },
        "photo-upload entry validation"
      );
      expect([checkedSearch, checkedUpload]).toStrictEqual([200, 162]);
    });
  });
});
