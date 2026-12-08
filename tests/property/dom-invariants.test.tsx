/**
 * DOM-backed property tests & invariant checks covering HTML sanitization,
 * Draft.js serialization, cache TTL integrity, DOM extractors, and history state.
 */

import { render } from "preact";
import { beforeEach, describe, expect, it } from "vitest";

import type {
  ReviewComposeBlock,
  ReviewComposeDocument,
} from "@/domains/review-compose/domain";
import { serializeToDraftRaw } from "@/domains/review-compose/draft-serializer";
import {
  getMovieHomePage,
  storeMovieHomePage,
} from "@/modules/movie-home/runtime/paging-history";
import { extractRating } from "@/modules/subject/extract/rating";
import { extractStreaming } from "@/modules/subject/extract/streaming";
import {
  HtmlContent,
  isReviewImageUrl,
  normalizeVideoEmbedUrl,
} from "@/shared/components/common/html-content";
import { extractInterestState } from "@/shared/components/interest-form/extract-douban-interest";
import { extractLegacyResponses } from "@/shared/components/media-responses/legacy-responses";
import { createCache } from "@/shared/utils/cache";

import { buildDoc, mockCookie } from "../helpers/doc";
import { arb, assertInvariant, forAll } from "./pbt";

const clampToFive = (page: number) =>
  Math.min(Math.max(Math.trunc(page), 1), 5);

describe("property & formal invariants — DOM & stateful modules", () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = "";
  });

  describe("HTML embed & image URL normalization", () => {
    it("rejects untrusted URLs, ports, userinfo, and invalid params while enforcing idempotency", () => {
      const scriptUrl = `${"javascript"}:alert(1)`;
      const candidateArb = arb.oneOf(
        arb.constantFrom(
          "https://player.bilibili.com/player.html?bvid=BV1xx411c7mD&aid=notdigits&autoplay=1&evil=1",
          "https://www.bilibili.com/blackboard/html5mobileplayer.html?bvid=BV1xx411c7mD&p=2&t=30",
          "https://player.bilibili.com:8443/player.html?bvid=BV1xx411c7mD",
          "https://user:pass@player.bilibili.com/player.html?bvid=BV1xx411c7mD",
          scriptUrl,
          "data:text/html,<script>alert(1)</script>"
        ),
        arb.string({ maxLength: 40 })
      );

      const checked = forAll(candidateArb, (raw) => {
        const normalized = normalizeVideoEmbedUrl(raw);
        if (normalized === null) {
          return true;
        }
        const parsed = new URL(normalized);
        assertInvariant(
          parsed.protocol === "https:" &&
            parsed.port === "" &&
            parsed.username === "" &&
            parsed.password === "",
          `Unsafe normalized URL: ${normalized}`
        );
        if (parsed.hostname === "player.bilibili.com") {
          assertInvariant(
            parsed.searchParams.get("autoplay") === "0",
            "Missing autoplay=0"
          );
        }
        return normalizeVideoEmbedUrl(normalized) === normalized;
      });

      const container = document.createElement("div");
      render(
        <HtmlContent
          // oxlint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: "<b>bypass</b>" }}
        >
          <span>safe</span>
        </HtmlContent>,
        container
      );

      expect([
        checked,
        normalizeVideoEmbedUrl(
          "https://player.bilibili.com/player.html?bvid=BV1xx411c7mD&aid=notdigits"
        ),
        normalizeVideoEmbedUrl(
          "https://player.bilibili.com:8443/player.html?bvid=BV1xx411c7mD"
        ),
        isReviewImageUrl("  https://img1.doubanio.com/view/photo/a.jpg  "),
        isReviewImageUrl("https://img1.doubanio.com:8443/view/photo/a.jpg"),
        isReviewImageUrl(
          "https://user:pass@img1.doubanio.com/view/photo/a.jpg"
        ),
        container.innerHTML,
      ]).toStrictEqual([
        200,
        "https://player.bilibili.com/player.html?bvid=BV1xx411c7mD&autoplay=0",
        null,
        true,
        false,
        false,
        "<div><span>safe</span></div>",
      ]);
    });
  });

  describe("Draft.js serializer", () => {
    it("guarantees non-empty blocks, strictly unique block keys, and valid style/entity ranges", () => {
      const blockArb = arb.transform(
        arb.tuple(
          arb.constantFrom("block-000", "blk-", "item_000"),
          arb.integer(1, 50),
          arb.constantFrom(
            "p" as const,
            "h2" as const,
            "h3" as const,
            "quote" as const
          ),
          arb.constantFrom(
            "Plain text",
            "Hello <strong>bold</strong> world",
            `Check <a href="https://movie.douban.com/subject/1/">link</a> and <b>strong</b>`,
            ""
          )
        ),
        ([prefix, num, type, html]): ReviewComposeBlock => ({
          html,
          id: `${prefix}${num}`,
          type,
        })
      );

      const checked = forAll(
        arb.array(blockArb, { maxLength: 10 }),
        (blocks) => {
          const doc: ReviewComposeDocument = {
            aiGenerated: false,
            blocks,
            donate: false,
            intro: "",
            original: false,
            rating: 4,
            showIntro: false,
            spoiler: false,
            title: "Test Review",
          };
          const raw = serializeToDraftRaw(doc);
          assertInvariant(raw.blocks.length >= 1, "Empty blocks");
          const keys = raw.blocks.map((b) => b.key);
          assertInvariant(
            new Set(keys).size === keys.length,
            `Colliding block keys: ${keys.join(",")}`
          );

          for (const block of raw.blocks) {
            for (const range of block.inlineStyleRanges) {
              assertInvariant(
                range.offset >= 0 &&
                  range.length > 0 &&
                  range.offset + range.length <= block.text.length,
                "Invalid inlineStyleRange"
              );
            }
            for (const range of block.entityRanges) {
              assertInvariant(
                range.offset >= 0 &&
                  range.length > 0 &&
                  range.offset + range.length <= block.text.length &&
                  raw.entityMap[String(range.key)] !== undefined,
                "Invalid entityRange"
              );
            }
            if (block.type !== "unstyled") {
              assertInvariant(
                block.inlineStyleRanges.length === 0,
                "Non-p block emitted inlineStyleRanges"
              );
            }
          }
          return true;
        },
        { numRuns: 100 }
      );
      expect(checked).toBe(100);
    });
  });

  describe("cache TTL integrity & expired-entry pruning", () => {
    it("rejects corrupted/non-finite/expired entries and prunes expired keys on set()", () => {
      const storageKey = "test:pbt-cache";
      const cache = createCache<string>(storageKey, 10_000);

      const corruptedResults = [
        "not-json",
        "{}",
        "null",
        JSON.stringify([["k", { expiresAt: null, value: "bad" }]]),
        JSON.stringify([["k", { expiresAt: "NaN", value: "bad" }]]),
        JSON.stringify([["k", { expiresAt: Date.now() - 1, value: "old" }]]),
      ].map((corrupted) => {
        localStorage.setItem(storageKey, corrupted);
        return cache.get("k");
      });

      localStorage.setItem(
        storageKey,
        JSON.stringify([
          ["expired-1", { expiresAt: Date.now() - 5000, value: "stale" }],
          ["expired-2", { expiresAt: Number.NaN, value: "bad" }],
        ])
      );
      cache.set("fresh", "ok");
      const persisted = JSON.parse(
        localStorage.getItem(storageKey) ?? "[]"
      ) as [string, unknown][];

      expect(corruptedResults.every((v) => v === undefined)).toBeTruthy();
      expect(cache.get("fresh")).toBe("ok");
      expect(persisted.map(([k]) => k)).toStrictEqual(["fresh"]);
    });
  });

  describe("DOM extractors & history state preservation", () => {
    it("rejects invalid ratings in extractRating and extractInterestState", () => {
      const ratingResults = [
        "Infinity",
        "-Infinity",
        "NaN",
        "0",
        "-5",
        "10.1",
        "99",
      ].map((invalid) =>
        extractRating(
          buildDoc(
            `<strong class="rating_num">${invalid}</strong><span property="v:votes">100</span>`
          )
        )
      );
      expect(ratingResults.every((r) => r === null)).toBeTruthy();

      const interestRatings = ["abc", "NaN", "-3", "9", "3.5", ""].map(
        (rawValue) => {
          const doc = buildDoc(
            `<div id="interest_sect_level"><span class="j a_stars"><span>已看过</span></span><input id="n_rating" value="${rawValue}" /></div>`
          );
          const restore = mockCookie(doc, "ck=test;");
          const { rating } = extractInterestState(doc);
          restore();
          return rating;
        }
      );
      expect(
        interestRatings.every((r) => Number.isInteger(r) && r >= 0 && r <= 5)
      ).toBeTruthy();
    });

    it("keeps streaming dedup clean and legacy quote content disjoint from body", () => {
      const streamDoc = buildDoc(`
        <ul class="bs">
          <li><a class="playBtn" href="javascript:void(0)">腾讯视频</a></li>
          <li><a class="playBtn" href="https://v.qq.com/x/cover/123.html">腾讯视频</a></li>
          <li><a class="playBtn" href="https://v.qq.com/x/cover/456.html">腾讯视频</a></li>
        </ul>
      `);
      expect(extractStreaming(streamDoc).map((s) => s.href)).toStrictEqual([
        "https://v.qq.com/x/cover/123.html",
      ]);

      const legacyDoc = buildDoc(`
        <div id="comments">
          <div class="comment-item" data-cid="c1">
            <div class="content">
              <div class="author"><a href="https://www.douban.com/people/u1/">Alice</a></div>
              <div class="reply-quote">
                <span class="short">Quoted text</span>
                <span class="cmt-img">
                  <img src="https://img1.doubanio.com/view/photo/quote.jpg" />
                  <img src="https://img1.doubanio.com/f/shire/loading.gif" />
                </span>
              </div>
              <p>Main reply body</p>
            </div>
          </div>
        </div>
      `);
      const { comments } = extractLegacyResponses(
        legacyDoc,
        new URL("https://movie.douban.com/subject/1/")
      );
      expect(comments).toMatchObject([
        {
          content: "Main reply body",
          replies: [
            {
              content: "Quoted text",
              images: ["https://img1.doubanio.com/view/photo/quote.jpg"],
            },
          ],
        },
      ]);
      expect(comments[0]?.images).toBeUndefined();
    });

    it("preserves arbitrary plain and non-plain history.state values across repeated writes", () => {
      const states: unknown[] = [
        null,
        "primitive-state",
        42,
        [1, 2, 3],
        { foreignKey: "keep-me", nested: { a: 1 } },
      ];
      const results = states.map((originalState) => {
        window.history.replaceState(originalState, "");
        storeMovieHomePage(window.history, 3);
        const first = getMovieHomePage(window.history, clampToFive);
        storeMovieHomePage(window.history, 2);
        const second = getMovieHomePage(window.history, clampToFive);
        const preservedForeign =
          typeof originalState === "object" &&
          originalState !== null &&
          !Array.isArray(originalState)
            ? (window.history.state as Record<string, unknown>).foreignKey
            : "n/a";
        return [first, second, preservedForeign];
      });
      expect(results).toStrictEqual([
        [3, 2, "n/a"],
        [3, 2, "n/a"],
        [3, 2, "n/a"],
        [3, 2, "n/a"],
        [3, 2, "keep-me"],
      ]);
    });
  });
});
