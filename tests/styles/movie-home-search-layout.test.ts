import { readFileSync } from "node:fs";
import path from "node:path";

import { parse } from "postcss";
import { describe, expect, it } from "vitest";

const stylesheet = parse(
  readFileSync(
    path.resolve(process.cwd(), "src/modules/movie-home/styles/search.css"),
    "utf-8"
  )
);

const declarationsFor = (selector: string): Record<string, string> => {
  const declarations = new Map<string, string>();
  stylesheet.walkRules((rule) => {
    if (!rule.selectors.includes(selector)) {
      return;
    }
    rule.walkDecls((declaration) => {
      declarations.set(
        declaration.prop,
        declaration.value.trim().replaceAll(/\s+/gu, " ")
      );
    });
  });
  return Object.fromEntries(declarations);
};

describe("movie homepage search layout", () => {
  it("anchors the suggestion panel to the full search field at narrow widths", () => {
    expect(declarationsFor(".atv-movie-home-search")).toMatchObject({
      position: "relative",
      width: "100%",
    });
    expect(declarationsFor(".atv-movie-home-search-suggestions")).toMatchObject(
      {
        left: "0",
        "max-height": "min(60vh, 420px)",
        overflow: "hidden auto",
        position: "absolute",
        right: "0",
      }
    );
    expect(declarationsFor(".atv-movie-home-search-option")).toMatchObject({
      "grid-template-columns": "42px minmax(0, 1fr) 3px",
      "min-width": "0",
      width: "100%",
    });
  });

  it("distinguishes focus, active, press, hover-capable, and reduced-motion states", () => {
    expect(
      declarationsFor(".atv-movie-home-search-option.is-active")
    ).toMatchObject({ background: "var(--atv-accent-hover)" });
    expect(
      declarationsFor(".atv-movie-home-search-option:active")
    ).toMatchObject({ transform: "scale(0.99)" });

    const source = stylesheet.toString();
    expect(source).toMatch(
      /@media \(hover: hover\) and \(pointer: fine\)\s*\{[^}]*\.atv-movie-home-search-option:hover/su
    );
    expect(source).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.atv-movie-home-search-option/su
    );
  });

  it("uses a stable thumbnail frame with a native inset outline", () => {
    expect(declarationsFor(".atv-movie-home-search-thumbnail")).toMatchObject({
      "aspect-ratio": "2 / 3",
      "box-shadow": "inset 0 0 0 1px rgb(255 255 255 / 14%)",
      width: "42px",
    });
  });
});
