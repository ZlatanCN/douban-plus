// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";

import { parse } from "postcss";
import { describe, expect, it } from "vitest";

const readStyle = (relativePath: string): string =>
  readFileSync(path.resolve(process.cwd(), relativePath), "utf-8");

const posterRatingCss = readStyle("src/shared/styles/poster-rating.css");
const stylesheet = parse(posterRatingCss);

const badgeDeclarations = (): Record<string, string> => {
  const declarations = new Map<string, string>();
  stylesheet.walkRules((rule) => {
    if (
      rule.parent?.type !== "root" ||
      !rule.selectors.includes(".atv-poster-rating-badge")
    ) {
      return;
    }

    rule.walkDecls((declaration) => {
      declarations.set(declaration.prop, declaration.value.trim());
    });
  });
  return Object.fromEntries(declarations);
};

describe("shared poster rating badge", () => {
  it("matches the personage work-rail badge geometry and color", () => {
    expect(badgeDeclarations()).toMatchObject({
      "backdrop-filter": "blur(4px)",
      background: "rgb(0 0 0 / 65%)",
      color: "var(--atv-text-primary)",
      "font-family": "var(--atv-font-display)",
      "font-size": "var(--atv-type-micro)",
      "font-variant-numeric": "tabular-nums",
      "font-weight": "var(--atv-font-weight-bold)",
      height: "22px",
      "letter-spacing": "0.02em",
      "line-height": "1",
      "min-width": "28px",
      padding: "0 7px",
      "border-radius": "20px",
      position: "absolute",
      right: "8px",
      top: "8px",
    });
  });

  it("keeps the badge legible when transparency or contrast preferences change", () => {
    expect(posterRatingCss).toContain(
      "@media (prefers-reduced-transparency: reduce)"
    );
    expect(posterRatingCss).toContain("@media (prefers-contrast: more)");
  });

  it("loads through the single stylesheet manifest", () => {
    expect(readStyle("src/styles.css")).toContain(
      '@import "./shared/styles/poster-rating.css";'
    );
  });
});
