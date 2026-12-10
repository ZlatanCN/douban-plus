import { readFileSync } from "node:fs";

import preactPreset from "@preact/preset-vite";
import { build, defineConfig } from "vite";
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

// The Serializd frame cannot rely on a page-script request to the local Vite server.
const buildSeasonFrameScript = async (): Promise<string> => {
  const result = await build({
    build: {
      lib: {
        entry: new URL(
          "src/modules/subject/api/external-ratings/serializd/season-entry.ts",
          import.meta.url
        ).pathname,
        formats: ["iife"],
        name: "DoubanPlusSerializdSeason",
      },
      write: false,
    },
    configFile: false,
    logLevel: "silent",
  });
  const chunk =
    Array.isArray(result) &&
    result[0]?.output.find((file) => file.type === "chunk");
  if (!chunk) {
    throw new Error("Could not bundle the Serializd season reader");
  }
  return chunk.code;
};

export default defineConfig(({ command }) => {
  const seasonFrameScript =
    command === "serve" ? buildSeasonFrameScript() : null;
  return {
    build: {
      cssMinify: true,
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
        generate: async ({ mode, userscript }) => {
          if (mode === "meta") {
            return userscript;
          }
          const frameScript = mode === "serve" ? await seasonFrameScript : null;
          return `${userscript}\n\n${startupScript}${frameScript ? `\n\n${frameScript}` : ""}`;
        },
        server: {
          mountGmApi: true,
          open: true,
          prefix: "dev:",
        },
        userscript: {
          connect: [
            "douban.com",
            "doubanio.com",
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
            "backend.metacritic.com",
            "letterboxd.com",
            "www.serializd.com",
            "serializddesktop.onrender.com",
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
            "https://www.serializd.com/show/*/season/*/*",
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
  };
});
