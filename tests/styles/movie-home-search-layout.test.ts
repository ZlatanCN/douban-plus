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
      display: "flex",
      "min-width": "0",
      width: "100%",
    });
  });

  it("distinguishes focus, selection, pointer hover, keyboard, and reduced-motion states", () => {
    expect(
      declarationsFor(".atv-movie-home-search-option.is-active")
    ).toMatchObject({ background: "var(--atv-bg-elevated)" });
    expect(
      declarationsFor(
        ".atv-movie-home-search-option.is-active .atv-movie-home-search-marker"
      )
    ).toMatchObject({ opacity: "1", transform: "scaleY(1)" });

    const source = stylesheet.toString();
    expect(source).toMatch(
      /@media \(hover: hover\) and \(pointer: fine\)\s*\{[^}]*\.atv-movie-home-search-option:hover/su
    );
    expect(source).toContain(
      ".atv-movie-home-search-suggestions.is-keyboard-navigating"
    );
    expect(source).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.atv-movie-home-search-marker/su
    );
  });

  it("uses a compact portrait thumbnail frame", () => {
    expect(declarationsFor(".atv-movie-home-search-thumbnail")).toMatchObject({
      "border-radius": "4px",
      height: "54px",
      overflow: "hidden",
      width: "36px",
    });
    expect(
      declarationsFor(".atv-movie-home-search-thumbnail img")
    ).toMatchObject({
      "object-fit": "cover",
    });
  });
});
