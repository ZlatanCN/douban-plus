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
  it("keeps the masthead and editorial chapters on the shared frame", () => {
    const layout = readMovieHomeStyle("layout.css");
    for (const selector of [
      ".atv-movie-home-header",
      ".atv-movie-home-section",
    ]) {
      const rule = layout.split(`${selector} {`)[1]?.split("}")[0];
      expect(rule).toContain("var(--atv-page-frame-width)");
      expect(rule).toContain("var(--atv-page-frame-gutter)");
    }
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
