import { readFileSync } from "node:fs";

import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";

import { extractMovieHome } from "@/modules/movie-home/extract/page";
import { Lists } from "@/modules/movie-home/presentation/lists";
import { Ranking } from "@/modules/movie-home/presentation/ranking";
import { Recommendations } from "@/modules/movie-home/presentation/recommendations";
import { Reviews } from "@/modules/movie-home/presentation/reviews";

import { createTestDoc } from "../../helpers/doc";

describe("movie home editorial", () => {
  const fixture = readFileSync("tests/fixtures/movie-home.html", "utf-8");
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("features native counts and lead artwork without dropping irregular labels or secondary items", () => {
    const { doc, cleanup } = createTestDoc(fixture, "/");
    const root = doc.createElement("div");
    try {
      const data = extractMovieHome(doc);
      if (!data?.reviews || !data.recommendations) {
        throw new Error("missing editorial");
      }
      render(
        <>
          <Lists
            lists={{
              items: [
                { href: "/1", title: "A", recommendations: "73推荐" },
                { href: "/2", title: "B", recommendations: "多人推荐" },
              ],
            }}
          />
          <Recommendations recommendations={data.recommendations} />
          <Reviews
            reviews={data.reviews}
            loggedIn={false}
            onLogin={vi.fn<() => void>()}
            refreshSession={vi.fn<() => void>()}
          />
        </>,
        root
      );
      expect(root.querySelector("li strong")?.textContent).toBe("73");
      expect(root.textContent).toContain("多人推荐");
      expect(
        root.querySelector("#atv-movie-home-recommendations h3")?.textContent
      ).toBe(data.recommendations.items[0]?.title);
      expect(root.querySelectorAll("article")).toHaveLength(
        data.reviews.items.length
      );
    } finally {
      render(null, root);
      cleanup();
    }
  });

  it("continues the podium in a fourth-place ledger and omits the native FAQ", () => {
    const { doc, cleanup } = createTestDoc(fixture, "/");
    try {
      const ranking = extractMovieHome(doc)?.ranking;
      if (!ranking) {
        throw new Error("missing ranking");
      }
      ranking.items.push({ href: "/subject/4/", rank: "4", title: "第四名" });
      const root = doc.createElement("div");
      render(<Ranking ranking={ranking} />, root);
      expect(root.querySelector('ol[start="4"] a')?.textContent).toContain(
        "第四名"
      );
      expect(root.textContent).not.toContain("豆瓣电影评分八问");
    } finally {
      cleanup();
    }
  });
});
