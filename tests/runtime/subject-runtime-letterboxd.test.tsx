import { render } from "preact";
import { describe, expect, it, vi } from "vitest";

import type { LetterboxdRating } from "@/modules/subject/domain";
import { extractDoubanData } from "@/modules/subject/runtime/extract-data";
import { SubjectPageRuntime } from "@/modules/subject/runtime/page-runtime";

import { buildDoc } from "../helpers/doc";
import { renderIntoRoot } from "../helpers/render";
import {
  createRatingOutcomeCapture,
  waitForRatingOutcome,
} from "./subject-runtime-rating-outcomes-test-support";
import {
  makeClaim,
  makeData,
  mockNetwork,
  setupSubjectRuntimeHooks,
} from "./subject-runtime-test-utils";
import type { MockReply } from "./subject-runtime-test-utils";

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = vi.fn<
    NonNullable<typeof globalThis.GM_xmlhttpRequest>
  >() as never;
});

type LetterboxdPageOptions = {
  dateCreated?: string;
  directors?: string[];
  imdbId?: string | null;
  includeOgUrl?: boolean;
  name?: string;
  ratingCount?: number | string | null;
  ratingValue?: number | string | null;
  reviewCount?: number;
  slug: string;
  withAggregateRating?: boolean;
};

const buildLetterboxdHtml = ({
  dateCreated = "1994-09-10",
  directors = ["Frank Darabont"],
  imdbId = "tt0111161",
  includeOgUrl = true,
  name = "The Shawshank Redemption",
  ratingCount = 3_307_105,
  ratingValue = 4.6,
  reviewCount = 375_110,
  slug,
  withAggregateRating = true,
}: LetterboxdPageOptions): string => {
  const url = `https://letterboxd.com/film/${slug}/`;
  const ld: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@id": url,
    "@type": "Movie",
    dateCreated,
    director: directors.map((director) => ({
      "@type": "Person",
      name: director,
    })),
    name,
    url,
  };
  if (withAggregateRating) {
    ld.aggregateRating = {
      "@type": "AggregateRating",
      bestRating: 5,
      ...(ratingCount === undefined ? {} : { ratingCount }),
      ...(ratingValue === undefined ? {} : { ratingValue }),
      reviewCount,
      worstRating: 0.5,
    };
  }
  const ogTag = includeOgUrl ? `<meta property="og:url" content="${url}">` : "";
  const imdbAnchor = imdbId
    ? `<a href="http://www.imdb.com/title/${imdbId}/maindetails" class="micro-button track-event" data-track-action="IMDb" target="_blank">IMDb</a>`
    : "";
  return `<!doctype html><html><head>${ogTag}<script type="application/ld+json">\n/* <![CDATA[ */\n${JSON.stringify(ld)}\n/* ]]> */\n</script></head><body class="film" data-type="film">${imdbAnchor}</body></html>`;
};

const makeLetterboxdSnapshot = (
  overrides?: Partial<LetterboxdRating>,
  fetchedAt: number = Date.now()
): LetterboxdRating => ({
  count: 3_307_105,
  fetchedAt,
  object: {
    kind: "movie",
    letterboxdId: "the-shawshank-redemption",
    subjectId: "1292052",
  },
  score: 4.6,
  sourceUrl: "https://letterboxd.com/film/the-shawshank-redemption/",
  stale: false,
  ...overrides,
});

const wikidataRouter =
  (
    searches: Record<string, string[]>,
    entities: Record<string, unknown>,
    names?: Record<string, { aliases?: unknown; labels?: unknown }>
  ) =>
  (url: string): MockReply | null => {
    if (!url.includes("wikidata.org/w/api.php")) {
      return null;
    }
    const parsed = new URL(url);
    const action = parsed.searchParams.get("action");
    if (action === "query") {
      const srsearch = parsed.searchParams.get("srsearch") ?? "";
      const key = srsearch.replace(/^haswbstatement:/u, "");
      const ids = searches[key] ?? [];
      return {
        body: JSON.stringify({
          query: { search: ids.map((title) => ({ title })) },
        }),
      };
    }
    if (action === "wbgetentities") {
      const props = parsed.searchParams.get("props") ?? "";
      const ids = (parsed.searchParams.get("ids") ?? "").split("|");
      const source = props.includes("labels") ? (names ?? entities) : entities;
      return {
        body: JSON.stringify({
          entities: Object.fromEntries(
            ids.filter((id) => id in source).map((id) => [id, source[id]])
          ),
        }),
      };
    }
    return { body: "{}", status: 404 };
  };

describe("SubjectPageRuntime Letterboxd resolution", () => {
  setupSubjectRuntimeHooks();

  it("resolves and renders a movie rating via Wikidata P6127 using the JSON-LD ratingCount", async () => {
    const { onRatingUpdate, outcomes } = createRatingOutcomeCapture();
    const lbUrl = "https://letterboxd.com/film/the-shawshank-redemption/";
    const wd = wikidataRouter(
      { "P345=tt0111161": ["Q172241"], "P4529=1292052": ["Q172241"] },
      {
        Q172241: {
          claims: {
            P31: [makeClaim({ id: "Q11424" })],
            P345: [makeClaim("tt0111161")],
            P4529: [makeClaim("1292052")],
            P6127: [makeClaim("the-shawshank-redemption")],
          },
          id: "Q172241",
        },
      }
    );
    mockNetwork((url) => {
      const wdReply = wd(url);
      if (wdReply) {
        return wdReply;
      }
      if (url === lbUrl) {
        return {
          body: buildLetterboxdHtml({ slug: "the-shawshank-redemption" }),
        };
      }
      return { body: "", status: 404 };
    });

    const data = makeData({
      info: { ...makeData().info, imdb: "tt0111161" },
    });
    const root = renderIntoRoot(
      <SubjectPageRuntime
        data={data}
        doc={document}
        onRatingUpdate={onRatingUpdate}
      />
    );

    const update = await waitForRatingOutcome(outcomes, "letterboxd", "rating");
    expect(update.source).toBe("letterboxd");
    expect(update.result.status).toBe("resolved");
    expect(update.result.rating).toMatchObject({
      count: 3_307_105,
      object: {
        kind: "movie",
        letterboxdId: "the-shawshank-redemption",
        subjectId: "1292052",
      },
      score: 4.6,
      sourceUrl: lbUrl,
      stale: false,
    });
    expect(update.result.diagnostic).toMatchObject({
      reason: "rating",
      stage: "rating",
      target: "the-shawshank-redemption",
    });
    await vi.waitFor(() => {
      const reading = root.querySelector(
        ".atv-rating-panel-letterboxd .atv-rating-score-reading"
      );
      expect(reading?.textContent).toBe("4.6/5");
    });
    render(null, root);
  });

  it("resolves an anime film subclass (Q20650540 -> Q11424) without a Douban IMDb ID via P4529", async () => {
    const { onRatingUpdate, outcomes } = createRatingOutcomeCapture();
    const lbUrl = "https://letterboxd.com/film/spirited-away/";
    const wd = wikidataRouter(
      { "P4529=1291561": ["Q155653"] },
      {
        Q155653: {
          claims: {
            P31: [makeClaim({ id: "Q20650540" })],
            P345: [makeClaim("tt0245429")],
            P4529: [makeClaim("1291561")],
            P6127: [makeClaim("spirited-away")],
          },
          id: "Q155653",
        },
        Q20650540: {
          claims: {
            P279: [makeClaim({ id: "Q11424" })],
          },
          id: "Q20650540",
        },
      }
    );
    mockNetwork((url) => {
      const wdReply = wd(url);
      if (wdReply) {
        return wdReply;
      }
      if (url === lbUrl) {
        return {
          body: buildLetterboxdHtml({
            dateCreated: "2001-07-20",
            directors: ["Hayao Miyazaki"],
            imdbId: "tt0245429",
            name: "Spirited Away",
            ratingCount: 2_500_000,
            ratingValue: 4.46,
            slug: "spirited-away",
          }),
        };
      }
      return { body: "", status: 404 };
    });

    const data = makeData({
      info: { ...makeData().info, imdb: "" },
      subjectId: "1291561",
      title: {
        full: "千与千寻 千と千尋の神隠し",
        original: "千と千尋の神隠し",
        primary: "千与千寻",
        seasonLabel: "",
      },
      year: "2001",
    });
    const root = renderIntoRoot(
      <SubjectPageRuntime
        data={data}
        doc={document}
        onRatingUpdate={onRatingUpdate}
      />
    );

    const update = await waitForRatingOutcome(outcomes, "letterboxd", "rating");
    expect(update.result.rating).toMatchObject({
      count: 2_500_000,
      score: 4.46,
      sourceUrl: lbUrl,
    });
    render(null, root);
  });

  it.each([false, true])(
    "validates the IMDb redirect when the verified entity has missing or multiple film IDs (multiple: %s)",
    async (multiple) => {
      const { onRatingUpdate, outcomes } = createRatingOutcomeCapture();
      const lbImdbUrl = "https://letterboxd.com/imdb/tt7605074/";
      const lbFilmUrl = "https://letterboxd.com/film/the-wandering-earth/";
      let pageImdbId: string | null = "tt7605074";
      const wd = wikidataRouter(
        { "P345=tt7605074": ["Q57966215"], "P4529=26266893": ["Q57966215"] },
        {
          Q57966215: {
            claims: {
              P31: [makeClaim({ id: "Q11424" })],
              P345: [makeClaim("tt7605074")],
              P4529: [makeClaim("26266893")],
              ...(multiple
                ? {
                    P6127: [
                      makeClaim("the-wandering-earth"),
                      makeClaim("the-wandering-earth-1"),
                    ],
                  }
                : {}),
            },
            id: "Q57966215",
          },
        }
      );
      mockNetwork((url) => {
        const wdReply = wd(url);
        if (wdReply) {
          return wdReply;
        }
        if (url === lbImdbUrl) {
          return {
            body: buildLetterboxdHtml({
              dateCreated: "2019-02-05",
              directors: ["Frant Gwo"],
              imdbId: pageImdbId,
              name: "The Wandering Earth",
              ratingCount: 45_000,
              ratingValue: 3.12,
              slug: "the-wandering-earth",
            }),
            finalUrl: lbFilmUrl,
          };
        }
        return { body: "", status: 404 };
      });

      const data = makeData({
        info: { ...makeData().info, imdb: "tt7605074" },
        subjectId: "26266893",
        title: {
          full: "流浪地球 The Wandering Earth",
          original: "The Wandering Earth",
          primary: "流浪地球",
          seasonLabel: "",
        },
        year: "2019",
      });

      const root1 = renderIntoRoot(
        <SubjectPageRuntime
          data={data}
          doc={document}
          onRatingUpdate={onRatingUpdate}
        />
      );
      const ok = await waitForRatingOutcome(outcomes, "letterboxd", "rating");
      expect(ok.result.rating).toMatchObject({
        count: 45_000,
        score: 3.12,
        sourceUrl: lbFilmUrl,
      });
      await vi.waitFor(() => {
        const cell = root1.querySelector(".atv-rating-panel-letterboxd");
        expect(
          cell?.querySelector(".atv-rating-score-reading")?.textContent
        ).toBe("3.1/5");
        expect(
          cell?.querySelector(".atv-rating-panel-count")?.textContent
        ).toBe("45,000");
        expect(cell?.querySelector("a:has(svg)")?.getAttribute("href")).toBe(
          lbFilmUrl
        );
      });
      expect(root1.querySelector(".atv-rating-panel-serializd")).toBeNull();
      render(null, root1);

      // Mismatched outbound IMDb link on redirected page -> identity-conflict
      localStorage.clear();
      outcomes.clear();
      pageImdbId = "tt9999999";
      const root2 = renderIntoRoot(
        <SubjectPageRuntime
          data={data}
          doc={document}
          onRatingUpdate={onRatingUpdate}
        />
      );
      const conflict = await waitForRatingOutcome(
        outcomes,
        "letterboxd",
        "identity-conflict"
      );
      expect(conflict.result.rating).toBeNull();
      render(null, root2);

      // Missing outbound IMDb link on /imdb/ redirect -> request-error (identity-unavailable)
      localStorage.clear();
      outcomes.clear();
      pageImdbId = null;
      const root3 = renderIntoRoot(
        <SubjectPageRuntime
          data={data}
          doc={document}
          onRatingUpdate={onRatingUpdate}
        />
      );
      const unavailable = await waitForRatingOutcome(
        outcomes,
        "letterboxd",
        "request-error"
      );
      expect(unavailable.result.rating).toBeNull();
      expect(unavailable.result.diagnostic?.errorCode).toBe(
        "identity-unavailable"
      );
      render(null, root3);
    }
  );

  it("treats Letterboxd /imdb/<ttId>/ HTTP 200 'IMDb ID Not found' as mapping-missing for a movie", async () => {
    const { onRatingUpdate, outcomes } = createRatingOutcomeCapture();
    const lbImdbUrl = "https://letterboxd.com/imdb/tt99999999/";
    mockNetwork((url) => {
      if (url.includes("wikidata.org/w/api.php")) {
        return { body: JSON.stringify({ query: { search: [] } }) };
      }
      if (url === lbImdbUrl) {
        return {
          body: `<!doctype html><html><head><title>&lrm;IMDb ID Not found &bull; Letterboxd</title><meta property="og:url" content="${lbImdbUrl}"></head><body class=""></body></html>`,
          finalUrl: lbImdbUrl,
          status: 200,
        };
      }
      return { body: "", status: 404 };
    });

    const data = makeData({
      info: { ...makeData().info, imdb: "tt99999999" },
      isTV: false,
      subjectId: "3016187",
    });
    const root = renderIntoRoot(
      <SubjectPageRuntime
        data={data}
        doc={document}
        onRatingUpdate={onRatingUpdate}
      />
    );

    const update = await waitForRatingOutcome(
      outcomes,
      "letterboxd",
      "mapping-missing"
    );
    expect(update.result.rating).toBeNull();
    expect(update.result.diagnostic?.errorCode).toBe(
      "letterboxd-imdb-not-found"
    );
    render(null, root);
  });

  it.each([
    {
      data: makeData({
        info: {
          ...makeData().info,
          episodes: "5",
          firstAired: "2019-05-06",
          imdb: "tt7366338",
        },
        isTV: true,
        subjectId: "30181230",
        title: {
          full: "切尔诺贝利 Chernobyl",
          original: "Chernobyl",
          primary: "切尔诺贝利",
          seasonLabel: "",
        },
        year: "2019",
      }),
      name: "TV miniseries (Chernobyl)",
    },
    {
      data: makeData({
        info: {
          ...makeData().info,
          episodes: "7",
          firstAired: "2019-06-09",
          imdb: "tt3920596",
          seasons: "第2季",
          selectedSeason: "2",
        },
        isTV: true,
        subjectId: "27605698",
        title: {
          full: "大小谎言 第二季 Big Little Lies Season 2",
          original: "Big Little Lies Season 2",
          primary: "大小谎言 第二季",
          seasonLabel: "第二季",
        },
        year: "2019",
      }),
      name: "TV single season (Big Little Lies S2)",
    },
    {
      data: makeData({
        info: {
          ...makeData().info,
          episodes: "18",
          firstAired: "2017-05-21",
          imdb: "tt4093826",
          seasons: "第3季",
          selectedSeason: "3",
        },
        isTV: true,
        subjectId: "26088510",
        title: {
          full: "双峰 第三季 Twin Peaks Season 3",
          original: "Twin Peaks Season 3",
          primary: "双峰 第三季",
          seasonLabel: "第三季",
        },
        year: "2017",
      }),
      name: "TV season with P6127 in Wikidata (Twin Peaks: The Return)",
    },
  ])(
    "skips non-movie subject ($name) without hitting Letterboxd",
    async ({ data }) => {
      const { onRatingUpdate, outcomes } = createRatingOutcomeCapture();
      const requests: string[] = [];
      mockNetwork((url) => {
        requests.push(url);
        return { body: "", status: 404 };
      });

      const root = renderIntoRoot(
        <SubjectPageRuntime
          data={data}
          doc={document}
          onRatingUpdate={onRatingUpdate}
        />
      );

      const update = await waitForRatingOutcome(
        outcomes,
        "letterboxd",
        "mapping-missing"
      );
      expect(update.result.rating).toBeNull();
      expect(update.result.diagnostic?.errorCode).toBe("non-movie");
      expect(
        requests.some((url) => url.startsWith("https://letterboxd.com/"))
      ).toBeFalsy();
      render(null, root);
    }
  );

  it("handles Douban DOM ambiguous IMDb links, season conflicts, and episode titles without mis-resolving", async () => {
    const ambiguousDoc = buildDoc(`<!DOCTYPE html>
<html><body>
<div id="content"><h1><span property="v:itemreviewed">肖申克的救赎 The Shawshank Redemption</span><span class="year">(1994)</span></h1></div>
<div id="info">
  <span class="pl">IMDb:</span>
  <a href="https://www.imdb.com/title/tt0111161/">tt0111161</a> /
  <a href="https://www.imdb.com/title/tt9999999/">tt9999999</a><br/>
</div>
</body></html>`);
    const extracted = {
      ...extractDoubanData(ambiguousDoc),
      subjectId: "1292052",
    };
    expect(extracted.info.imdb).toBe("");

    const requests: string[] = [];
    const lbUrl = "https://letterboxd.com/film/the-shawshank-redemption/";
    const wd = wikidataRouter(
      { "P4529=1292052": ["Q172241"] },
      {
        Q172241: {
          claims: {
            P31: [makeClaim({ id: "Q11424" })],
            P345: [makeClaim("tt0111161")],
            P4529: [makeClaim("1292052")],
            P6127: [makeClaim("the-shawshank-redemption")],
          },
          id: "Q172241",
        },
      }
    );
    mockNetwork((url) => {
      requests.push(url);
      if (url === lbUrl) {
        return {
          body: buildLetterboxdHtml({ slug: "the-shawshank-redemption" }),
        };
      }
      return wd(url) ?? { body: "", status: 404 };
    });

    const { onRatingUpdate, outcomes } = createRatingOutcomeCapture();
    const root = renderIntoRoot(
      <SubjectPageRuntime
        data={extracted}
        doc={document}
        onRatingUpdate={onRatingUpdate}
      />
    );
    const resolved = await waitForRatingOutcome(
      outcomes,
      "letterboxd",
      "rating"
    );
    expect(resolved.result.rating).toMatchObject({ score: 4.6 });
    expect(
      requests.some((url) => url.startsWith("https://letterboxd.com/imdb/"))
    ).toBeFalsy();
    render(null, root);
  });

  it.each([
    {
      entities: {
        Q1: {
          claims: {
            P31: [makeClaim({ id: "Q11424" })],
            P345: [makeClaim("tt0111161")],
            P6127: [makeClaim("film-a")],
          },
          id: "Q1",
        },
        Q2: {
          claims: {
            P31: [makeClaim({ id: "Q11424" })],
            P4529: [makeClaim("1292052")],
            P6127: [makeClaim("film-b")],
          },
          id: "Q2",
        },
      },
      expectedReason: "identity-conflict" as const,
      name: "P345 vs P4529 slug conflict",
      searches: { "P345=tt0111161": ["Q1"], "P4529=1292052": ["Q2"] },
    },
    {
      entities: {
        Q1: {
          claims: {
            P31: [makeClaim({ id: "Q5398426" })],
            P345: [makeClaim("tt0111161")],
            P4529: [makeClaim("1292052")],
            P6127: [makeClaim("wrong-series")],
          },
          id: "Q1",
        },
      },
      expectedReason: "identity-conflict" as const,
      name: "Wikidata TV series type vs Douban movie",
      searches: { "P345=tt0111161": ["Q1"], "P4529=1292052": ["Q1"] },
    },
    {
      entities: {
        Q1: {
          claims: {
            P31: [makeClaim({ id: "Q11424" })],
            P345: [makeClaim("tt0111161")],
            P4529: [makeClaim("1292052")],
            P6127: [
              { ...makeClaim("old-deprecated-slug"), rank: "deprecated" },
            ],
          },
          id: "Q1",
        },
      },
      expectedReason: "mapping-missing" as const,
      name: "deprecated P6127",
      searches: { "P345=tt0111161": ["Q1"], "P4529=1292052": ["Q1"] },
    },
  ])(
    "does not bypass $name via /imdb/ fallback",
    async ({ entities, expectedReason, searches }) => {
      const requests: string[] = [];
      const { onRatingUpdate, outcomes } = createRatingOutcomeCapture();
      const wd = wikidataRouter(searches, entities);
      mockNetwork((url) => {
        requests.push(url);
        return wd(url) ?? { body: "", status: 404 };
      });
      const root = renderIntoRoot(
        <SubjectPageRuntime
          data={makeData({ info: { ...makeData().info, imdb: "tt0111161" } })}
          doc={document}
          onRatingUpdate={onRatingUpdate}
        />
      );
      const outcome = await waitForRatingOutcome(
        outcomes,
        "letterboxd",
        expectedReason
      );
      expect(outcome.result.rating).toBeNull();
      expect(
        requests.some((url) => url.startsWith("https://letterboxd.com/"))
      ).toBeFalsy();
      render(null, root);
    }
  );

  it("verifies slug redirects by IMDb ID or title+year+director metadata, and rejects unverified redirects", async () => {
    const oldUrl = "https://letterboxd.com/film/shawshank-old/";
    const newUrl = "https://letterboxd.com/film/the-shawshank-redemption/";
    let directorOnPage = "Frank Darabont";
    let includeDirectorInWd = true;

    const runCase = () => {
      localStorage.clear();
      const { onRatingUpdate, outcomes } = createRatingOutcomeCapture();
      const wd = wikidataRouter(
        { "P4529=1292052": ["Q172241"] },
        {
          Q172241: {
            claims: {
              P31: [makeClaim({ id: "Q11424" })],
              P4529: [makeClaim("1292052")],
              ...(includeDirectorInWd
                ? { P57: [makeClaim({ id: "Q211564" })] }
                : {}),
              P6127: [makeClaim("shawshank-old")],
            },
            id: "Q172241",
          },
        },
        {
          Q211564: {
            labels: { en: { value: "Frank Darabont" } },
          },
        }
      );
      mockNetwork((url) => {
        const wdReply = wd(url);
        if (wdReply) {
          return wdReply;
        }
        if (url === oldUrl) {
          return {
            body: buildLetterboxdHtml({
              dateCreated: "1994-09-10",
              directors: [directorOnPage],
              imdbId: null,
              name: "The Shawshank Redemption",
              slug: "the-shawshank-redemption",
            }),
            finalUrl: newUrl,
          };
        }
        return { body: "", status: 404 };
      });
      const data = makeData({
        info: { ...makeData().info, imdb: "", releaseDate: "1994-09-10" },
        title: {
          full: "肖申克的救赎 The Shawshank Redemption",
          original: "The Shawshank Redemption",
          primary: "肖申克的救赎",
          seasonLabel: "",
        },
      });
      const root = renderIntoRoot(
        <SubjectPageRuntime
          data={data}
          doc={document}
          onRatingUpdate={onRatingUpdate}
        />
      );
      return { outcomes, root };
    };

    // Matching title + year + Wikidata P57 director -> succeeds
    const okRun = runCase();
    const ok = await waitForRatingOutcome(
      okRun.outcomes,
      "letterboxd",
      "rating"
    );
    expect(ok.result.rating?.sourceUrl).toBe(newUrl);
    render(null, okRun.root);

    // Wrong director on redirected page -> identity-conflict
    directorOnPage = "Different Director";
    const conflictRun = runCase();
    const conflict = await waitForRatingOutcome(
      conflictRun.outcomes,
      "letterboxd",
      "identity-conflict"
    );
    expect(conflict.result.rating).toBeNull();
    render(null, conflictRun.root);

    // Missing Wikidata director evidence -> identity-unavailable (request-error)
    directorOnPage = "Frank Darabont";
    includeDirectorInWd = false;
    const unverifiedRun = runCase();
    const unverified = await waitForRatingOutcome(
      unverifiedRun.outcomes,
      "letterboxd",
      "request-error"
    );
    expect(unverified.result.rating).toBeNull();
    expect(unverified.result.diagnostic?.errorCode).toBe(
      "identity-unavailable"
    );
    render(null, unverifiedRun.root);
  });

  it("distinguishes source-no-rating (unrated film), missing ratingCount, parse-error, and Cloudflare 403", async () => {
    const lbUrl = "https://letterboxd.com/film/avatar-5/";
    const wd = wikidataRouter(
      { "P4529=100001": ["Q55555"] },
      {
        Q55555: {
          claims: {
            P31: [makeClaim({ id: "Q11424" })],
            P345: [makeClaim("tt5637536")],
            P4529: [makeClaim("100001")],
            P6127: [makeClaim("avatar-5")],
          },
          id: "Q55555",
        },
      }
    );
    const data = makeData({
      info: { ...makeData().info, imdb: "" },
      subjectId: "100001",
    });

    const now = Date.now();
    const snapshotKey = "dp:letterboxd-snapshots:v1";
    const snapshot = JSON.stringify({
      [JSON.stringify(["100001", "movie", "avatar-5"])]: {
        ...makeLetterboxdSnapshot(
          {
            object: {
              kind: "movie",
              letterboxdId: "avatar-5",
              subjectId: "100001",
            },
            sourceUrl: lbUrl,
          },
          now - 8 * 24 * 60 * 60 * 1000
        ),
        contextImdbId: null,
      },
    });
    localStorage.setItem(snapshotKey, snapshot);
    let lbReply: MockReply = {
      body: buildLetterboxdHtml({
        imdbId: "tt5637536",
        name: "Avatar 5",
        slug: "avatar-5",
        withAggregateRating: false,
      }),
    };
    mockNetwork((url) =>
      url === lbUrl ? lbReply : (wd(url) ?? { body: "", status: 404 })
    );
    const { onRatingUpdate: handleMissing, outcomes: missingOutcomes } =
      createRatingOutcomeCapture();
    const missingRoot = renderIntoRoot(
      <SubjectPageRuntime
        data={data}
        doc={document}
        onRatingUpdate={handleMissing}
      />
    );
    const missing = await waitForRatingOutcome(
      missingOutcomes,
      "letterboxd",
      "parse-error"
    );
    expect({
      rating: missing.result.rating,
      stored: localStorage.getItem(snapshotKey),
    }).toMatchObject({ rating: { score: 4.6, stale: true }, stored: snapshot });
    render(null, missingRoot);

    lbReply = {
      body: buildLetterboxdHtml({
        imdbId: "tt5637536",
        name: "Avatar 5",
        ratingCount: 0,
        ratingValue: null,
        reviewCount: 0,
        slug: "avatar-5",
      }),
    };
    const { onRatingUpdate: handleNoRating, outcomes: outcomes1 } =
      createRatingOutcomeCapture();
    const r1 = renderIntoRoot(
      <SubjectPageRuntime
        data={data}
        doc={document}
        onRatingUpdate={handleNoRating}
      />
    );
    const noRating = await waitForRatingOutcome(
      outcomes1,
      "letterboxd",
      "source-no-rating"
    );
    expect({
      rating: noRating.result.rating,
      stored: JSON.parse(localStorage.getItem(snapshotKey) ?? "{}"),
    }).toStrictEqual({ rating: null, stored: {} });
    render(null, r1);

    // 2. Valid ratingValue with missing ratingCount -> count is null (never 0)
    localStorage.clear();
    lbReply = {
      body: buildLetterboxdHtml({
        imdbId: "tt5637536",
        name: "Avatar 5",
        ratingCount: null,
        ratingValue: 3.85,
        slug: "avatar-5",
      }),
    };
    const { onRatingUpdate: handleNullCount, outcomes: outcomes2 } =
      createRatingOutcomeCapture();
    const r2 = renderIntoRoot(
      <SubjectPageRuntime
        data={data}
        doc={document}
        onRatingUpdate={handleNullCount}
      />
    );
    const nullCount = await waitForRatingOutcome(
      outcomes2,
      "letterboxd",
      "rating"
    );
    expect(nullCount.result.rating).toMatchObject({ count: null, score: 3.85 });
    render(null, r2);

    // 3. Out-of-range score -> parse-error
    localStorage.clear();
    lbReply = {
      body: buildLetterboxdHtml({
        imdbId: "tt5637536",
        name: "Avatar 5",
        ratingValue: 6.2,
        slug: "avatar-5",
      }),
    };
    const { onRatingUpdate: handleParseError, outcomes: outcomes3 } =
      createRatingOutcomeCapture();
    const r3 = renderIntoRoot(
      <SubjectPageRuntime
        data={data}
        doc={document}
        onRatingUpdate={handleParseError}
      />
    );
    const parseErr = await waitForRatingOutcome(
      outcomes3,
      "letterboxd",
      "parse-error"
    );
    expect(parseErr.result).toMatchObject({
      diagnostic: { errorCode: "out-of-range-rating" },
      rating: null,
    });
    render(null, r3);

    // 4. Cloudflare 403 challenge -> request-error
    localStorage.clear();
    lbReply = {
      body: "<html><head><title>Just a moment...</title></head></html>",
      status: 403,
    };
    const { onRatingUpdate: handleBlocked, outcomes: outcomes4 } =
      createRatingOutcomeCapture();
    const r4 = renderIntoRoot(
      <SubjectPageRuntime
        data={data}
        doc={document}
        onRatingUpdate={handleBlocked}
      />
    );
    const blocked = await waitForRatingOutcome(
      outcomes4,
      "letterboxd",
      "request-error"
    );
    expect(blocked.result.rating).toBeNull();
    render(null, r4);
  });

  it("supports 7/30-day stale snapshots, rejects expired/future snapshots, and aborts cleanly on unmount", async () => {
    const now = 1_800_000_000_000;
    vi.spyOn(Date, "now").mockReturnValue(now);
    const lbUrl = "https://letterboxd.com/film/the-shawshank-redemption/";
    const snapshotKey = JSON.stringify([
      "1292052",
      "movie",
      "the-shawshank-redemption",
    ]);

    // Stale (10 days old) snapshot survives a transient 503 during refresh
    localStorage.setItem(
      "dp:letterboxd-snapshots:v1",
      JSON.stringify({
        [snapshotKey]: {
          ...makeLetterboxdSnapshot({}, now - 10 * 24 * 60 * 60 * 1000),
          contextImdbId: null,
        },
      })
    );
    mockNetwork(() => ({ body: "unavailable", status: 503 }));
    const { onRatingUpdate: handleStale, outcomes: staleOutcomes } =
      createRatingOutcomeCapture();
    const r1 = renderIntoRoot(
      <SubjectPageRuntime
        data={makeData()}
        doc={document}
        onRatingUpdate={handleStale}
      />
    );
    await vi.waitFor(() => {
      const update = staleOutcomes.get("letterboxd");
      expect(update?.result.status).toBe("resolved");
      expect(update?.result.rating).toMatchObject({
        score: 4.6,
        stale: true,
      });
    });
    render(null, r1);

    // Future-dated snapshot is rejected
    localStorage.setItem(
      "dp:letterboxd-snapshots:v1",
      JSON.stringify({
        [snapshotKey]: {
          ...makeLetterboxdSnapshot({}, now + 1000),
          contextImdbId: null,
        },
      })
    );
    const { onRatingUpdate: handleFuture, outcomes: futureOutcomes } =
      createRatingOutcomeCapture();
    const r2 = renderIntoRoot(
      <SubjectPageRuntime
        data={makeData()}
        doc={document}
        onRatingUpdate={handleFuture}
      />
    );
    const rejectedFuture = await waitForRatingOutcome(
      futureOutcomes,
      "letterboxd",
      "request-error"
    );
    expect(rejectedFuture.result.rating).toBeNull();
    render(null, r2);

    // Unmount aborts in-flight fetch and never persists snapshot
    localStorage.clear();
    const deferred = Promise.withResolvers<MockReply>();
    let started = false;
    const wd = wikidataRouter(
      { "P4529=1292052": ["Q172241"] },
      {
        Q172241: {
          claims: {
            P31: [makeClaim({ id: "Q11424" })],
            P345: [makeClaim("tt0111161")],
            P4529: [makeClaim("1292052")],
            P6127: [makeClaim("the-shawshank-redemption")],
          },
          id: "Q172241",
        },
      }
    );
    mockNetwork((url) => {
      if (url === lbUrl) {
        started = true;
        return deferred.promise;
      }
      return wd(url) ?? { body: "", status: 404 };
    });
    const r3 = renderIntoRoot(
      <SubjectPageRuntime data={makeData()} doc={document} />
    );
    await vi.waitFor(() => expect(started).toBeTruthy());
    render(null, r3);
    deferred.resolve({
      body: buildLetterboxdHtml({ slug: "the-shawshank-redemption" }),
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(localStorage.getItem("dp:letterboxd-snapshots:v1")).toBeNull();
  });
});
