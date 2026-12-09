import { describe, expect, it, vi } from "vitest";

import type { RatingUpdate } from "@/modules/subject/resolve/orchestrate";
import { SubjectPageRuntime } from "@/modules/subject/runtime/page-runtime";

import { renderIntoRoot } from "../helpers/render";
import {
  makeData,
  mockNetwork,
  setupSubjectRuntimeHooks,
} from "./subject-runtime-test-utils";

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = vi.fn<
    NonNullable<typeof globalThis.GM_xmlhttpRequest>
  >() as never;
});

describe("subject runtime rt single rating", () => {
  setupSubjectRuntimeHooks();

  it("rejects a same-path work with contradictory IMDb ID", async () => {
    mockNetwork((url) => {
      if (url.includes("wikidata.org/w/api.php")) {
        const requestUrl = new URL(url);
        if (requestUrl.searchParams.get("action") === "query") {
          return {
            body: JSON.stringify({
              query: { search: [{ title: "Q172241" }] },
            }),
          };
        }
        return {
          body: JSON.stringify({
            entities: {
              Q172241: {
                claims: {
                  P1258: [
                    {
                      mainsnak: {
                        datavalue: { value: "m/shawshank_redemption" },
                        snaktype: "value",
                      },
                      rank: "normal",
                    },
                  ],
                  P31: [
                    {
                      mainsnak: {
                        datavalue: { value: { id: "Q11424" } },
                        snaktype: "value",
                      },
                      rank: "normal",
                    },
                  ],
                  P4529: [
                    {
                      mainsnak: {
                        datavalue: { value: "1292052" },
                        snaktype: "value",
                      },
                      rank: "normal",
                    },
                  ],
                },
              },
            },
          }),
        };
      }
      if (url === "https://www.rottentomatoes.com/m/shawshank_redemption") {
        return {
          body: `<!doctype html><html><head>
            <link rel="canonical" href="https://www.rottentomatoes.com/m/shawshank_redemption">
            <script type="application/ld+json">{"@type":"Movie","url":"https://www.rottentomatoes.com/m/shawshank_redemption","name":"The Shawshank Redemption","datePublished":"1994","sameAs":"https://www.imdb.com/title/tt9999999/"}</script>
            <script type="application/json" data-json="mediaScorecard">{"criticsScore":{"scorePercent":"89%"},"audienceScore":{"scorePercent":"98%","bandedRatingCount":"100+ Ratings"}}</script>
          </head><body></body></html>`,
        };
      }
      return { body: "", status: 404 };
    });
    const updates: RatingUpdate[] = [];
    const root = renderIntoRoot(
      <SubjectPageRuntime
        data={makeData({ info: { ...makeData().info, imdb: "tt0111161" } })}
        doc={document}
        onRatingUpdate={(update) => updates.push(update)}
      />
    );

    await vi.waitFor(() =>
      expect(
        updates.findLast((update) => update.source === "rt")?.result
      ).toMatchObject({
        diagnostic: { reason: "identity-conflict" },
        rating: null,
      })
    );

    expect(
      root.querySelector(".atv-rt-score-value")?.textContent
    ).toBeUndefined();
  });
});
