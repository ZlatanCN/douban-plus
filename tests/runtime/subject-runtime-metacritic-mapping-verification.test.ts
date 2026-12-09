import { describe, expect, it, vi } from "vitest";

import { fetchMcRating } from "@/modules/subject/api/external-ratings/metacritic";
import type { MetacriticTarget } from "@/modules/subject/api/external-ratings/metacritic/wikidata/claims";
import { resolveIdentifier } from "@/modules/subject/api/external-ratings/metacritic/wikidata/resolve-identifier";
import type { IdentifierResult } from "@/modules/subject/api/external-ratings/metacritic/wikidata/types";
import type { ExternalRatingDiagnostic } from "@/modules/subject/api/external-ratings/outcome";
import { TARGET_REVALIDATION_INTERVAL } from "@/modules/subject/api/external-ratings/shared/verified-target-cache";
import type { ResolutionContext } from "@/modules/subject/resolve/types";

import {
  mockNetwork,
  setupSubjectRuntimeHooks,
} from "./subject-runtime-test-utils";

vi.mock(
  import("@/modules/subject/api/external-ratings/metacritic/wikidata/resolve-identifier")
);

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = vi.fn<
    NonNullable<typeof globalThis.GM_xmlhttpRequest>
  >() as never;
});

const imdbId = "tt1234567";
const origin = "https://www.metacritic.com";
const movieUrl = `${origin}/movie/example/`;
const oldParentUrl = `${origin}/tv/old/`;
const parentUrl = `${origin}/tv/example/`;
const seasonUrl = `${parentUrl}season-2/`;
const context: ResolutionContext = {
  identityEvidence: {
    creators: ["Jane Smith"],
    directors: ["Jane Smith"],
    originalTitle: "Example",
    releaseYear: "2020",
  },
  imdbId,
  kind: "season",
  season: 2,
  seasonConflict: false,
  subjectId: "54321",
  subjectTitle: "Example Season 2",
  unsupportedEpisode: false,
};
const seasonTarget: MetacriticTarget = {
  identityReferences: { creators: [], directors: [] },
  kind: "season",
  metacriticId: "tv/old/season-2",
  season: 2,
  seriesId: "Q1",
  seriesMetacriticId: "tv/old",
  status: "matched",
};
const movieTarget: MetacriticTarget = {
  ...seasonTarget,
  kind: "movie",
  metacriticId: "movie/example",
  season: null,
  seriesId: null,
  seriesMetacriticId: null,
};

const lookup = (target: IdentifierResult["target"]): IdentifierResult => ({
  evidence: {
    acceptedEvidence: [],
    candidateTargets: [],
    missingEvidence: [],
    rejectedEvidence: [],
    unverifiedEvidence: [],
  },
  target,
});

const mockMapping = (target: MetacriticTarget, complete: boolean): void => {
  vi.mocked(resolveIdentifier).mockImplementation((property) => {
    if (property === "P345") {
      return Promise.resolve(lookup(target));
    }
    return complete
      ? Promise.resolve(lookup({ status: "missing" }))
      : Promise.reject(new Error("Wikidata unavailable"));
  });
};

const page = (
  url: string,
  work: Record<string, unknown>,
  userRatingsUrl = `${url}user-reviews/`
): string => `
<link rel="canonical" href="${url}">
<script type="application/ld+json">${JSON.stringify({
  aggregateRating: { ratingValue: 91, reviewCount: 42 },
  datePublished: "2020-03-01",
  name: "Example",
  url,
  ...work,
})}</script>
<div data-testid="global-score-wrapper">
  <span data-testid="global-score-header">User score</span>
  <div data-testid="global-score-value-wrapper" aria-label="User score 8.4 out of 10">
    <span data-testid="global-score-value">8.4</span>
  </div>
  <a data-testid="global-score-review-count-link" href="${userRatingsUrl}">15 User Ratings</a>
</div>`;

const mockSeasonPages = (
  creator: string,
  canonicalSeason = seasonUrl,
  ratingLink = `${parentUrl}user-reviews/?season=season-2`
): void => {
  mockNetwork((url) => {
    if (url === `${oldParentUrl}season-2/`) {
      return {
        body: page(
          canonicalSeason,
          {
            "@type": "TVSeason",
            partOfSeries: { url: parentUrl },
            seasonNumber: 2,
          },
          ratingLink
        ),
        finalUrl: canonicalSeason,
      };
    }
    if (url === oldParentUrl) {
      return {
        body: page(parentUrl, {
          "@type": "TVSeries",
          creator: { name: creator },
        }),
        finalUrl: parentUrl,
      };
    }
    return { body: "", status: 404 };
  });
};

const signal = () => new AbortController().signal;

describe("Metacritic mapping verification", () => {
  setupSubjectRuntimeHooks();

  it("accepts the user ratings link for the verified canonical parent after redirect", async () => {
    mockMapping(seasonTarget, true);
    mockSeasonPages("Jane Smith");

    await expect(fetchMcRating(context, signal())).resolves.toMatchObject({
      audience: { reviewCount: 15, score: 8.4 },
      critics: { score: 91 },
      sourceUrl: seasonUrl,
    });
  });

  it("rejects a user ratings link to the old parent after redirect", async () => {
    mockMapping(seasonTarget, true);
    mockSeasonPages(
      "Jane Smith",
      seasonUrl,
      `${oldParentUrl}user-reviews/?season=season-2`
    );

    await expect(fetchMcRating(context, signal())).resolves.toMatchObject({
      audience: null,
      critics: { score: 91 },
    });
  });

  it.each([
    ["matching IMDb ID", `https://www.imdb.com/title/${imdbId}/`, true],
    ["conflicting IMDb ID", "tt9999999", false],
    ["title, year and director only", undefined, false],
  ])(
    "handles an incomplete movie mapping with %s",
    async (_, sameAs, verified) => {
      mockMapping(movieTarget, false);
      mockNetwork(() => ({
        body: page(movieUrl, {
          "@type": "Movie",
          director: { name: "Jane Smith" },
          sameAs,
        }),
      }));

      const result = await fetchMcRating(
        { ...context, kind: "movie", season: null },
        signal()
      );
      expect(result?.critics?.score ?? null).toBe(verified ? 91 : null);
    }
  );

  it("accepts an incomplete season mapping with a verified parent and the exact season", async () => {
    mockMapping(seasonTarget, false);
    mockSeasonPages("Jane Smith");

    await expect(fetchMcRating(context, signal())).resolves.toMatchObject({
      audience: { score: 8.4 },
      sourceUrl: seasonUrl,
    });
  });

  it.each([
    ["a conflicting parent", "Someone Else", seasonUrl],
    ["a conflicting canonical season", "Jane Smith", `${parentUrl}season-3/`],
  ])(
    "rejects an incomplete season mapping with %s",
    async (_, creator, canonicalSeason) => {
      mockMapping(seasonTarget, false);
      mockSeasonPages(creator, canonicalSeason);

      await expect(fetchMcRating(context, signal())).resolves.toBeNull();
    }
  );

  it("keeps identity conflict as the final outcome when a cached target fails revalidation", async () => {
    mockMapping(seasonTarget, true);
    mockSeasonPages("Jane Smith");
    const initialRating = await fetchMcRating(context, signal());
    expect(initialRating).toMatchObject({ critics: { score: 91 } });
    vi.spyOn(Date, "now").mockReturnValue(
      Date.now() + TARGET_REVALIDATION_INTERVAL
    );
    vi.mocked(resolveIdentifier)
      .mockResolvedValueOnce(lookup(seasonTarget))
      .mockResolvedValueOnce(
        lookup({ ...seasonTarget, metacriticId: "tv/other/season-2" })
      );
    const onUpdate = vi.fn<NonNullable<Parameters<typeof fetchMcRating>[2]>>();
    const onOutcome = vi.fn<(diagnostic: ExternalRatingDiagnostic) => void>();

    await expect(
      fetchMcRating(context, signal(), onUpdate, onOutcome)
    ).resolves.toBeNull();
    expect(onUpdate).toHaveBeenLastCalledWith(null);
    expect(
      onOutcome.mock.calls.map(([outcome]) => outcome.reason)
    ).toStrictEqual(["identity-conflict"]);
  });
});
