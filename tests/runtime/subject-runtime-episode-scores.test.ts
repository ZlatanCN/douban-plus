import { describe, expect, it, vi } from "vitest";

import { requestVerifiedSeasonEpisodes } from "@/modules/subject/api/external-ratings/serializd/season-episodes";

import {
  mockNetwork,
  setupSubjectRuntimeHooks,
} from "./subject-runtime-test-utils";

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = vi.fn<
    NonNullable<typeof globalThis.GM_xmlhttpRequest>
  >() as never;
});

const seasonUrl = "https://www.serializd.com/show/Example-42/season/91/5";
const numericSeasonUrl = "https://www.serializd.com/show/42/season/91/5";
const identity = { seasonId: "91", seasonNumber: "5", showId: "42" };
const episodeNumber = 2;
const episodeUrl = `${seasonUrl}/episode/${episodeNumber}`;
const episodeId = 800;
const page = (url: string, data: unknown) =>
  `<link rel="canonical" href="${url}"><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script>`;

const seasonHtml = page(seasonUrl, {
  props: {
    pageProps: {
      ...identity,
      data: {
        seasonDetails: {
          episodes: [
            {
              episodeId,
              episodeNumber,
              name: "Example Episode",
              seasonNumber: 5,
            },
          ],
          id: 91,
          seasonId: 91,
          seasonNumber: 5,
        },
      },
      showDetails: { id: 42 },
    },
  },
  query: identity,
});

const mockSeason = (
  apiStatus: number,
  episodePageId: number,
  finalUrl = numericSeasonUrl
) => {
  const requests: string[] = [];
  mockNetwork((url) => {
    requests.push(url);
    if (url === numericSeasonUrl) {
      return { body: seasonHtml, finalUrl };
    }
    if (url.includes("/season_v2_part_3/")) {
      return {
        body: JSON.stringify({
          averageRatingsForEpisodes: [{ averageRating: 8.7, episodeNumber }],
        }),
        status: apiStatus,
      };
    }
    if (url === episodeUrl) {
      return {
        body: page(episodeUrl, {
          props: {
            pageProps: {
              data: {
                averageRating: 8.6,
                episodeNumber,
                id: episodePageId,
                seasonNumber: 5,
              },
            },
          },
          query: { ...identity, episodeNumber: String(episodeNumber) },
        }),
      };
    }
    return { body: "", status: 404 };
  });
  return requests;
};

describe("Serializd episode scores", () => {
  setupSubjectRuntimeHooks();

  it.each([numericSeasonUrl, seasonUrl])(
    "batches ratings when the season request ends at %s",
    async (finalUrl) => {
      const requests = mockSeason(200, episodeId, finalUrl);
      const episodes = await requestVerifiedSeasonEpisodes(
        seasonUrl,
        new AbortController().signal
      );
      expect(episodes).toMatchObject({
        identity: { seriesId: "42", season: 5, seasonId: "91" },
        episodes: [
          {
            episodeId,
            episodeNumber,
            rating: { score: 4.35 },
            sourceUrl: episodeUrl,
          },
        ],
      });
      expect(requests).not.toContain(episodeUrl);
    }
  );

  it("rejects a response redirected to another season", async () => {
    mockSeason(200, episodeId, "https://www.serializd.com/show/42/season/92/6");
    await expect(
      requestVerifiedSeasonEpisodes(seasonUrl, new AbortController().signal)
    ).resolves.toBeNull();
  });

  it.each([
    { expected: { score: 4.3 }, id: episodeId },
    { expected: null, id: 801 },
  ])(
    "checks the episode identity on the public page fallback ($id)",
    async ({ expected, id }) => {
      const requests = mockSeason(503, id);
      const episodes = await requestVerifiedSeasonEpisodes(
        seasonUrl,
        new AbortController().signal
      );
      expect(episodes?.episodes).toMatchObject([
        { episodeId, episodeNumber, rating: expected, sourceUrl: episodeUrl },
      ]);
      expect(requests).toContain(episodeUrl);
    }
  );
});
