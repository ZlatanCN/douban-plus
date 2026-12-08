// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";

import { parse } from "postcss";
import { describe, expect, it } from "vitest";

const readStyles = (file: string) =>
  parse(
    readFileSync(
      path.resolve(process.cwd(), "src/shared/styles", file),
      "utf-8"
    )
  );

const dialog = readStyles("global-search.css");
const suggestions = readStyles("search-suggestions.css");

describe("global search layout", () => {
  it("keeps suggestions in the independently scrollable dialog body", () => {
    expect(dialog.toString()).toMatch(
      /\.atv-global-search-expanded \{[^}]*position: fixed;/u
    );
    expect(dialog.toString()).toMatch(
      /\.atv-global-search-field \{[^}]*flex: none;/u
    );
    expect(suggestions.toString()).toMatch(
      /\.atv-global-search-suggestions \{[^}]*overflow: hidden auto;[^}]*min-height: 0;/u
    );
  });

  it("expands the active preview and respects reduced motion", () => {
    expect(suggestions.toString()).toMatch(
      /\.atv-global-search-option\.is-active \.atv-global-search-preview \{[^}]*grid-template-rows: 1fr;/u
    );
    expect(suggestions.toString()).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{[^}]*\.atv-global-search-preview \{\s*transition: none;/u
    );
  });

  it("keeps the poster at a consistent aspect ratio as it expands", () => {
    expect(suggestions.toString()).toMatch(
      /\.atv-global-search-thumbnail \{[^}]*aspect-ratio: 2 \/ 3;/u
    );
    expect(suggestions.toString()).toMatch(
      /\.atv-global-search-thumbnail img \{[^}]*object-fit: cover;/u
    );
  });
});
