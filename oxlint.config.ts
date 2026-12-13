import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import vitest from "ultracite/oxlint/vitest";

const sourceFiles = ["src/**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}"];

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
      files: sourceFiles,
      rules: { "douban-plus/exports-last": "error" },
    },
    {
      files: sourceFiles,
      rules: { "douban-plus/page-module-boundaries": "error" },
    },
    {
      excludeFiles: ["src/shared/utils/click.ts"],
      files: sourceFiles,
      rules: { "douban-plus/prefer-plain-primary-click": "error" },
    },
    {
      excludeFiles: ["src/shared/components/common/html-content.tsx"],
      files: sourceFiles,
      rules: { "douban-plus/no-raw-html": "error" },
    },
    {
      excludeFiles: [
        "src/shared/components/modal/modal-shell.tsx",
        "src/shared/components/layout/search/global-search.tsx",
      ],
      files: sourceFiles,
      rules: { "douban-plus/prefer-modal-shell": "error" },
    },
    {
      excludeFiles: ["src/shared/utils/request.ts"],
      files: sourceFiles,
      rules: {
        "no-restricted-imports": [
          "error",
          {
            paths: [
              {
                importNames: ["GM_xmlhttpRequest"],
                message: "Use the shared request adapter for privileged HTTP.",
                name: "$",
              },
            ],
          },
        ],
      },
    },
  ],
  rules: {
    "no-restricted-imports": "off",
    "typescript/consistent-type-definitions": ["error", "type"],
  },
});
