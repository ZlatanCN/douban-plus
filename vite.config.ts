import { readFileSync } from "node:fs";

import preactPreset from "@preact/preset-vite";
import { defineConfig } from "vite";
import monkey from "vite-plugin-monkey";

import {
  enhancedPageRoutes,
  matchesPageRoute,
} from "./src/shared/runtime/page-routes.ts";
import {
  installStartupCover,
  STARTUP_COVER_ID,
} from "./src/shared/runtime/startup-cover.ts";

const startupCss = ["tokens.css", "page-startup.css"]
  .map((file) =>
    readFileSync(new URL(`src/shared/styles/${file}`, import.meta.url), "utf-8")
  )
  .join("\n");

const startupRoutes = Object.values(enhancedPageRoutes)
  .map(
    (route) =>
      `{hostname:${JSON.stringify(route.hostname)},path:${route.path}${"exclude" in route ? `,exclude:${route.exclude}` : ""}}`
  )
  .join(",");

// The plugin puts the generated text ahead of the async dev loader or production bundle.
const startupScript = `;(() => {
  if (window.self !== window.top) return;
  const matchesPageRoute = ${matchesPageRoute.toString()};
  if ([${startupRoutes}].some(route => matchesPageRoute(route, window.location))) {
    (${installStartupCover.toString()})(document, ${JSON.stringify(startupCss)}, ${JSON.stringify(STARTUP_COVER_ID)});
  }
})();`;

export default defineConfig({
  build: {
    cssMinify: false,
    minify: false,
    rolldownOptions: {
      output: { comments: { annotation: false, jsdoc: false, legal: true } },
    },
  },
  plugins: [
    preactPreset(),
    monkey({
      build: {
        autoGrant: true,
        fileName: "douban-plus.user.js",
        metaFileName: true,
      },
      entry: "src/main.ts",
      generate: ({ mode, userscript }) =>
        mode === "meta" ? userscript : `${userscript}\n\n${startupScript}`,
      server: {
        mountGmApi: true,
        open: true,
        prefix: "dev:",
      },
      userscript: {
        connect: [
          "douban.com",
          "movie.douban.com",
          "book.douban.com",
          "music.douban.com",
          "m.douban.com",
          "www.douban.com",
          "accounts.douban.com",
          "graphql.imdb.com",
          "www.imdb.com",
          "www.wikidata.org",
          "www.rottentomatoes.com",
          "www.metacritic.com",
        ],
        copyright: "Gabriel Zhu (MIT)",
        downloadURL:
          "https://raw.githubusercontent.com/ZlatanCN/douban-plus/master/dist/douban-plus.user.js",
        exclude: [
          "*://movie.douban.com/subject/*/photos*",
          "*://movie.douban.com/subject/*/photos[?]*",
        ],
        grant: [
          "GM.getValue",
          "GM.registerMenuCommand",
          "GM.setValue",
          "GM.unregisterMenuCommand",
          "GM.setClipboard",
          "GM_setClipboard",
          "GM_addStyle",
          "GM_xmlhttpRequest",
        ],
        homepageURL: "https://github.com/ZlatanCN/douban-plus",
        icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDAgMTAwIj4KICA8cmVjdCB4PSIzIiB5PSIzIiB3aWR0aD0iOTQiIGhlaWdodD0iOTQiIHJ4PSIyMCIgZmlsbD0iIzFjMWMxZSIvPgogIDxyZWN0IHg9IjE0IiB5PSIyNCIgd2lkdGg9IjcyIiBoZWlnaHQ9IjUyIiByeD0iNiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjZmZmZmZmIiBzdHJva2Utd2lkdGg9IjEuOCIvPgogIDxjaXJjbGUgY3g9IjcyIiBjeT0iNjIiIHI9IjgiIGZpbGw9IiM0MmJkNTYiLz4KPC9zdmc+Cg==",
        icon64:
          "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDAgMTAwIj4KICA8cmVjdCB4PSIzIiB5PSIzIiB3aWR0aD0iOTQiIGhlaWdodD0iOTQiIHJ4PSIyMCIgZmlsbD0iIzFjMWMxZSIvPgogIDxyZWN0IHg9IjE0IiB5PSIyNCIgd2lkdGg9IjcyIiBoZWlnaHQ9IjUyIiByeD0iNiIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjZmZmZmZmIiBzdHJva2Utd2lkdGg9IjEuOCIvPgogIDxjaXJjbGUgY3g9IjcyIiBjeT0iNjIiIHI9IjgiIGZpbGw9IiM0MmJkNTYiLz4KPC9zdmc+Cg==",
        match: [
          "*://movie.douban.com/*",
          "*://www.douban.com/people/*",
          "*://www.douban.com/personage/*",
          "https://accounts.douban.com/passport/login*",
        ],
        name: "Douban Plus",
        namespace: "https://github.com/ZlatanCN/douban-plus",
        "run-at": "document-start",
        supportURL: "https://github.com/ZlatanCN/douban-plus/issues",
        tag: [
          "douban",
          "豆瓣",
          "movie",
          "电影",
          "enhancement",
          "增强",
          "rating",
          "评分",
          "apple-tv",
          "dark-mode",
          "暗色模式",
          "redesign",
          "tampermonkey",
          "scriptcat",
          "userscript",
          "油猴脚本",
        ],
        updateURL:
          "https://raw.githubusercontent.com/ZlatanCN/douban-plus/master/dist/douban-plus.meta.js",
      },
    }),
  ],
  resolve: {
    alias: {
      "@": new URL("src", import.meta.url).pathname,
    },
  },
});
