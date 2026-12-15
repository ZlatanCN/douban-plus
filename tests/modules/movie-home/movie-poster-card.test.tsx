import { describe, expect, it } from "vitest";

import { MoviePosterCard } from "@/modules/movie-home/presentation/movie-poster-card";

import { renderIntoRoot } from "../../helpers/render";

describe(MoviePosterCard, () => {
  it("uses a titled sleeve and keeps episode information off the spotlight artwork", () => {
    const root = renderIntoRoot(
      <MoviePosterCard
        spotlight
        href="/subject/3/"
        poster={null}
        rating={null}
        title="春天 Spring"
        isNew
        episodesInfo="更新至3集"
      />
    );
    expect(root.querySelector(".atv-poster-frame")?.textContent).toBe("春天新");
    expect(root.querySelector("h3")?.textContent).toBe("春天");
    expect(root.querySelector('[dir="auto"]')?.textContent).toBe("Spring");
    expect(root.querySelector("[data-sheen]")?.textContent).toContain(
      "更新至3集"
    );
    expect(root.querySelector(".atv-poster-rating-badge")).toBeNull();
  });

  it("formats integer ratings to one decimal place", () => {
    const root = renderIntoRoot(
      <MoviePosterCard
        href="https://movie.douban.com/subject/1/"
        poster="https://img.example.com/poster.jpg"
        rating="8"
        title="电影"
      />
    );

    expect(root.querySelector(".atv-poster-rating-badge")?.textContent).toBe(
      "8.0"
    );
    expect(
      root.querySelector(".atv-movie-home-poster")?.getAttribute("aria-label")
    ).toContain("评分 8.0");
  });
});
