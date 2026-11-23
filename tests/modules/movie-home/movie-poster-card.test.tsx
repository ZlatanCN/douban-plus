import { describe, expect, it } from "vitest";

import { MoviePosterCard } from "@/modules/movie-home/presentation/movie-poster-card";

import { renderIntoRoot } from "../../helpers/render";

describe(MoviePosterCard, () => {
  it("formats integer ratings to one decimal place", () => {
    const root = renderIntoRoot(
      <MoviePosterCard
        href="https://movie.douban.com/subject/1/"
        poster="https://img.example.com/poster.jpg"
        rating="8"
        title="电影"
      />
    );

    expect(
      root.querySelector(".atv-movie-home-rating-badge")?.textContent
    ).toBe("8.0");
    expect(
      root.querySelector(".atv-movie-home-poster")?.getAttribute("aria-label")
    ).toContain("评分 8.0");
  });
});
