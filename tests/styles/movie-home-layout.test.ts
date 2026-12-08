// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const readMovieHomeStyle = (name: string): string =>
  readFileSync(
    path.resolve(process.cwd(), `src/modules/movie-home/styles/${name}`),
    "utf-8"
  );

describe("movie homepage responsive sections", () => {
  it("uses the shared section header layout from subject pages", () => {
    expect(readMovieHomeStyle("responsive.css")).not.toContain(
      "atv-section-h-row"
    );
    const recentHotCss = readMovieHomeStyle("recent-hot.css");
    expect(recentHotCss).toMatch(
      /\.atv-section-h-row:has\(\+\s*\.atv-movie-home-recent-hot-controls\)\s*\{\s*margin-bottom:\s*16px;\s*\}/su
    );
    expect(recentHotCss).not.toMatch(
      /\.atv-section-h-row[^{}]*\{[^}]*\b(?:display|flex-direction|align-items|justify-content|flex-wrap):/su
    );
  });
});

describe("movie homepage interaction feedback", () => {
  it("keeps shared section actions out of homepage press feedback", () => {
    const layoutCss = readMovieHomeStyle("layout.css");
    const contentCss = readMovieHomeStyle("content.css");
    const editorialCss = readMovieHomeStyle("editorial.css");
    const allCss = `${layoutCss}\n${contentCss}\n${editorialCss}`;

    expect(allCss).toContain(".atv-movie-home a:not(.atv-section-more):active");
    expect(allCss).toMatch(
      /\.atv-movie-home a:not\(\.atv-section-more\):active\s*\{[^}]*opacity:\s*0\.72;/su
    );
    expect(allCss).toMatch(
      /@media \(prefers-reduced-motion: no-preference\)\s*\{/u
    );
    expect(allCss).toMatch(
      /@media \(hover: hover\) and \(pointer: fine\)\s*\{/u
    );
  });

  it("releases the native host desktop minimum only for the enhanced movie homepage", () => {
    const layoutCss = readMovieHomeStyle("layout.css");

    expect(layoutCss).toMatch(
      /html:has\(body\.atv-enhanced \.atv-movie-home\)\s*\{[^}]*min-width:\s*0;/su
    );
    expect(layoutCss).toMatch(
      /body\.atv-enhanced:has\(\.atv-movie-home\)\s*\{[^}]*min-width:\s*0;/su
    );
    expect(layoutCss).toMatch(
      /body\.atv-enhanced:has\(\.atv-movie-home\)\s*\{[^}]*width:\s*100%;/su
    );
  });
});
