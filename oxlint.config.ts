import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import vitest from "ultracite/oxlint/vitest";

const restrictImports = (
  patterns: string[],
  message: string
): ["error", { patterns: { group: string[]; message: string }[] }] => [
  "error",
  { patterns: [{ group: patterns, message }] },
];

export default defineConfig({
  extends: [core, react, vitest],
  ignorePatterns: [...(core.ignorePatterns ?? []), ".agents", ".claude"],
  jsPlugins: ["./scripts/oxlint-plugin.mjs"],
  overrides: [
    {
      files: ["src/**/*.{jsx,tsx}"],
      rules: { "douban-plus/require-busy-button-content": "error" },
    },
    {
      excludeFiles: [
        // SafeImage renders the shared image element.
        "src/shared/components/common/safe-image.tsx",
        // Layered previews own independent image lifecycles.
        "src/domains/photo-reader/photo-viewer.tsx",
        "src/shared/components/modal/poster-modal.tsx",
        // These previews use object URLs for user-selected files.
        "src/domains/doulist/doulist-list-creator.tsx",
        "src/shared/components/media-responses/comment-composer.tsx",
      ],
      files: ["src/**/*.{jsx,tsx}"],
      rules: { "douban-plus/prefer-safe-image": "error" },
    },
    {
      files: ["src/main.ts"],
      rules: {
        "no-restricted-imports": restrictImports(
          [
            "@/modules/movie-home/**",
            "@/modules/subject/**",
            "@/modules/personage/**",
          ],
          "Import page modules only through their public entry point."
        ),
      },
    },
    {
      files: ["src/shared/**"],
      rules: {
        "no-restricted-imports": restrictImports(
          [
            "@/modules/movie-home",
            "@/modules/movie-home/**",
            "@/modules/subject",
            "@/modules/subject/**",
            "@/modules/personage",
            "@/modules/personage/**",
          ],
          "Shared code must not depend on page modules."
        ),
      },
    },
    {
      files: ["src/modules/subject/**"],
      rules: {
        "no-restricted-imports": restrictImports(
          [
            "@/modules/movie-home",
            "@/modules/movie-home/**",
            "@/modules/personage",
            "@/modules/personage/**",
          ],
          "Page modules must not depend on each other."
        ),
      },
    },
    {
      files: ["src/modules/personage/**"],
      rules: {
        "no-restricted-imports": restrictImports(
          [
            "@/modules/movie-home",
            "@/modules/movie-home/**",
            "@/modules/subject",
            "@/modules/subject/**",
          ],
          "Page modules must not depend on each other."
        ),
      },
    },
    {
      files: ["src/modules/movie-home/**"],
      rules: {
        "no-restricted-imports": restrictImports(
          [
            "@/modules/personage",
            "@/modules/personage/**",
            "@/modules/subject",
            "@/modules/subject/**",
          ],
          "Page modules must not depend on each other."
        ),
      },
    },
    {
      excludeFiles: [
        "src/main.ts",
        "src/shared/**",
        "src/modules/movie-home/**",
        "src/modules/subject/**",
        "src/modules/personage/**",
      ],
      files: ["src/**"],
      rules: {
        "no-restricted-imports": restrictImports(
          [
            "@/modules/movie-home",
            "@/modules/movie-home/**",
            "@/modules/subject",
            "@/modules/subject/**",
            "@/modules/personage",
            "@/modules/personage/**",
          ],
          "Only src/main.ts may import page modules."
        ),
      },
    },
    {
      // Page-module tests intentionally exercise implementation seams.
      files: ["tests/**"],
      rules: {
        "no-restricted-imports": "off",
      },
    },
  ],
  rules: {
    // Module boundaries need importer-aware rules, so they are defined below.
    "no-restricted-imports": "off",
    "typescript/consistent-type-definitions": ["error", "type"],
  },
});
