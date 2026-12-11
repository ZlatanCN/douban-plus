import { render } from "preact";
import { describe, expect, it, vi } from "vitest";

import { SubjectPageRuntime } from "@/modules/subject/runtime/page-runtime";

import { renderIntoRoot } from "../helpers/render";
import {
  makeClaim,
  makeData,
  mockNetwork,
  setupSubjectRuntimeHooks,
} from "./subject-runtime-test-utils";

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = vi.fn<
    NonNullable<typeof globalThis.GM_xmlhttpRequest>
  >() as never;
});

const imdbId = "tt34794183";
const subjectId = "37144851";
const workId = "Q131360679";
const directorId = "Q722352";
const mcUrl = "https://www.metacritic.com/movie/case-137/";
const rtUrl = "https://www.rottentomatoes.com/m/case_137_2025";

const data = makeData({
  info: {
    ...makeData().info,
    imdb: imdbId,
    releaseDate: "2025-05-15(戛纳电影节)",
  },
  subjectId,
  title: {
    full: "137号案件 Dossier 137",
    original: "Dossier 137",
    primary: "137号案件",
    seasonLabel: "",
  },
  year: "2025",
});

const wikidata = (url: URL) => {
  const action = url.searchParams.get("action");
  if (action === "query") {
    const query = url.searchParams.get("srsearch");
    return {
      body: JSON.stringify({
        query: {
          search:
            query === `haswbstatement:P345=${imdbId}`
              ? [{ title: workId }]
              : [],
        },
      }),
    };
  }
  if (url.searchParams.get("props") === "labels|aliases") {
    return {
      body: JSON.stringify({
        entities: {
          [workId]: {
            labels: { en: { value: "Case 137" }, fr: { value: "Dossier 137" } },
          },
          [directorId]: { labels: { en: { value: "Dominik Moll" } } },
        },
      }),
    };
  }
  return {
    body: JSON.stringify({
      entities: {
        [workId]: {
          id: workId,
          claims: {
            P31: [makeClaim({ id: "Q11424" })],
            P57: [makeClaim({ id: directorId })],
            P345: [makeClaim(imdbId)],
            P1258: [makeClaim("m/dossier_137")],
            P1712: [makeClaim("movie/dossier-137")],
          },
        },
      },
    }),
  };
};

const rtPage = (director: string) => `
  <link rel="canonical" href="${rtUrl}">
  <script type="application/ld+json">{"@type":"Movie","name":"Case 137 (2025)"}</script>
  <dl><dt>Release Date (Theaters)</dt><dd>Oct 16, 2026, Limited</dd><dt>Director</dt><dd>${director}</dd></dl>
  <script id="media-scorecard-json" data-json="mediaScorecard" type="application/json">{"criticsScore":{"scorePercent":"94%","ratingCount":64},"audienceScore":{"bandedRatingCount":"Fewer than 50 Ratings"}}</script>`;

const mockSources = (matches: boolean, firstFailure?: "claims" | "rt") => {
  const requests: string[] = [];
  let claimsRequests = 0;
  let rtRequests = 0;
  mockNetwork((href) => {
    requests.push(href);
    const url = new URL(href);
    if (url.hostname === "www.wikidata.org") {
      if (url.searchParams.get("props") === "claims") {
        claimsRequests += 1;
        if (firstFailure === "claims" && claimsRequests === 1) {
          return { body: "", status: 408 };
        }
      }
      return wikidata(url);
    }
    if (url.pathname === "/movie/dossier-137/") {
      return { body: '{"statusCode":301}', status: 301 };
    }
    if (url.pathname.startsWith("/finder/metacritic/search/")) {
      return {
        body: JSON.stringify({
          data: {
            items: [
              {
                type: "movie",
                slug: "case-137",
                images: [
                  { provider: "5", id: `5-${matches ? imdbId : "tt11111111"}` },
                ],
              },
            ],
          },
        }),
      };
    }
    if (url.pathname.endsWith("/movies/case-137/stats/web")) {
      const critic = url.pathname.includes("/critic/");
      return {
        body: JSON.stringify({
          data: {
            item: {
              max: critic ? 100 : 10,
              reviewCount: critic ? 11 : 8,
              score: critic ? 71 : 5.9,
              url: `/movie/case-137/${critic ? "critic" : "user"}-reviews/`,
            },
          },
        }),
      };
    }
    if (url.pathname === "/m/dossier_137") {
      rtRequests += 1;
      if (firstFailure === "rt" && rtRequests === 1) {
        return { body: "", status: 408 };
      }
      return {
        body: rtPage(matches ? "Dominik Moll" : "Another Director"),
        finalUrl: rtUrl,
      };
    }
    return { body: "", status: 404 };
  });
  return requests;
};

describe("renamed external movie entries", () => {
  setupSubjectRuntimeHooks();

  it("recovers Metacritic by IMDb and verifies the Rotten Tomatoes alias by work title, year and director", async () => {
    mockSources(true);
    const root = renderIntoRoot(
      <SubjectPageRuntime data={data} doc={document} />
    );
    await vi.waitFor(() => {
      expect(
        root.querySelector<HTMLAnchorElement>(".atv-metacritic-source")?.href
      ).toBe(mcUrl);
      expect(
        root.querySelector<HTMLAnchorElement>(`a[href="${rtUrl}"]`)
      ).toBeTruthy();
      expect(root.querySelector(".atv-rating-panel-mc")?.textContent).toContain(
        "71"
      );
      expect(root.querySelector(".atv-rating-panel-mc")?.textContent).toContain(
        "5.9"
      );
      expect(root.querySelector(".atv-rating-panel-rt")?.textContent).toContain(
        "94%"
      );
    });
    render(null, root);
  });

  it("recovers both providers in the same page after their shared claims request times out", async () => {
    const requests = mockSources(true, "claims");
    const root = renderIntoRoot(
      <SubjectPageRuntime data={data} doc={document} />
    );
    await vi.waitFor(() => {
      expect(root.querySelector(".atv-rating-panel-mc.is-loaded")).toBeTruthy();
      expect(root.querySelector(".atv-rating-panel-rt.is-loaded")).toBeTruthy();
    });
    const claims = requests.filter(
      (url) => new URL(url).searchParams.get("props") === "claims"
    );
    expect(claims.slice(0, 2)).toStrictEqual([claims[0], claims[0]]);
    render(null, root);
  });

  it("retries a transient Rotten Tomatoes page failure after identity matching", async () => {
    const requests = mockSources(true, "rt");
    const root = renderIntoRoot(
      <SubjectPageRuntime data={data} doc={document} />
    );
    await vi.waitFor(() => {
      expect(
        root.querySelector(".atv-rating-panel-rt.is-loaded")?.textContent
      ).toContain("94%");
    });
    expect(
      requests.filter((url) => new URL(url).pathname === "/m/dossier_137")
    ).toHaveLength(2);
    render(null, root);
  });

  it("rejects a search result with the wrong IMDb ID and a redirect with the wrong director", async () => {
    const requests = mockSources(false);
    const root = renderIntoRoot(
      <SubjectPageRuntime data={data} doc={document} />
    );
    await vi.waitFor(() => {
      expect(
        requests.some((url) => url.includes("/finder/metacritic/search/"))
      ).toBeTruthy();
      expect(
        requests.some((url) => url.includes("props=labels%7Caliases"))
      ).toBeTruthy();
      expect(root.querySelector(".atv-rating-panel-rt")).toBeNull();
      expect(root.querySelector(".atv-rating-panel-mc")).toBeNull();
    });
    expect(
      requests.some((url) => url.includes("/movies/case-137/stats/web"))
    ).toBeFalsy();
    render(null, root);
  });
});
