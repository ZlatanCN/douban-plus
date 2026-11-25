import { render } from "preact";
import { describe, expect, it, vi } from "vitest";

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

describe("SubjectPageRuntime IMDb title page retry", () => {
  setupSubjectRuntimeHooks();

  it("recovers The Housemaid's IMDb score after a transient title-page timeout", async () => {
    const imdbId = "tt27543632";
    const imdbUrl = `https://www.imdb.com/title/${imdbId}/`;
    const page = `<script id="__NEXT_DATA__" type="application/json">${JSON.stringify(
      {
        props: {
          pageProps: {
            aboveTheFoldData: {
              id: imdbId,
              ratingsSummary: {
                aggregateRating: 6.7,
                voteCount: 216_000,
              },
              titleText: { text: "The Housemaid" },
              titleType: { id: "movie" },
            },
            tconst: imdbId,
          },
        },
      }
    )}</script>`;
    let imdbPageRequests = 0;
    mockNetwork((url) => {
      if (url === imdbUrl) {
        imdbPageRequests += 1;
        return imdbPageRequests === 1 ? "timeout" : { body: page };
      }
      if (url === "https://graphql.imdb.com/") {
        return { body: JSON.stringify({ errors: [{ message: "offline" }] }) };
      }
      if (url.includes("wikidata.org/w/api.php")) {
        return { body: JSON.stringify({ query: { search: [] } }) };
      }
      return { body: "", status: 404 };
    });
    const data = makeData({
      info: { ...makeData().info, imdb: imdbId, releaseDate: "2025-12-19" },
      subjectId: "36367195",
      title: {
        full: "家弑服务 The Housemaid",
        original: "The Housemaid",
        primary: "家弑服务",
        seasonLabel: "",
      },
      year: "2025",
    });
    const root = renderIntoRoot(
      <SubjectPageRuntime data={data} doc={document} />
    );

    await vi.waitFor(() =>
      expect(
        root.querySelector(".atv-rating-panel-imdb .atv-rating-panel-score")
          ?.textContent
      ).toBe("6.7")
    );
    expect(imdbPageRequests).toBe(2);
    render(null, root);
  });
});
