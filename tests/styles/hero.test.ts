// @vitest-environment node

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const heroCss = readFileSync(
  path.resolve(process.cwd(), "src/modules/subject/styles/hero.css"),
  "utf-8"
);

describe("hero rank-label typography", () => {
  it("keeps the rank gold and sets the list name at the adjacent chips’ text size", () => {
    expect(heroCss).toContain(
      ".atv-rank-label strong {\n  flex: none;\n  color: var(--atv-rating-gold);\n  font-family: var(--atv-font-mono);\n  font-size: var(--atv-type-caption-sm);"
    );
    expect(heroCss).toContain(
      ".atv-rank-label-title {\n  overflow: hidden;\n  color: var(--atv-text-secondary);\n  font-size: var(--atv-type-caption-sm);\n  font-weight: var(--atv-font-weight-medium);"
    );
  });
});

describe("hero metadata separators", () => {
  it("positions separators in the flex gap instead of the text flow", () => {
    expect(heroCss).toContain(
      ".atv-hero-meta {\n  --atv-meta-column-gap: 18px;"
    );
    expect(heroCss).toContain("  gap: 10px var(--atv-meta-column-gap);");
    expect(heroCss).toContain(
      ".atv-meta-dot {\n  position: relative;\n  display: inline-flex;"
    );
    expect(heroCss).toContain(
      '.atv-meta-dot + .atv-meta-dot::before {\n  position: absolute;\n  width: 4px;\n  color: var(--atv-text-tertiary);\n  content: "·";\n  inset-block-start: 50%;\n  inset-inline-end: calc(100% + (var(--atv-meta-column-gap) - 4px) / 2);'
    );
    expect(heroCss).toContain("  transform: translateY(-50%);");
  });
});
