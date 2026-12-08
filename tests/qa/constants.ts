import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import type { Scenario } from "./types";

const DOUBAN_NOISE_REGEX =
  /verify_users|rexxar|ERR_NAME_NOT_RESOLVED|status of 418|React error|reactjs\.org|ERR_FAILED|Access to XMLHttpRequest|net::ERR/u;
const ATV_NOISE_REGEX = /ATV-Douban|atv-douban-root|atv-/u;
const ATV_STACK_REGEX = /ATV-Douban|atv-/u;

const TIMEOUT_PAGE_LOAD = 45_000;
const TIMEOUT_CONTENT_READY = 8000;
const TIMEOUT_LIVE_CONTENT_READY = 20_000;
const TIMEOUT_MODAL_MS = 4000;
const FIXTURE_DEADLINE_MS = 20_000;
const LIVE_DEADLINE_MS = 60_000;
const LIVE_MAX_RETRIES = 2;
const LIVE_CONCURRENCY = 2;

const SCROLL_TEST_POSITION = 700;
const STICKY_NAV_MIN_OPACITY = 0.8;
const EXTERNAL_URL_REGEX = /^https:\/\//u;
const TV_EPISODE_REGEX = /(?:[集季](?:数)?\s*[：:]?\s*\d+|\d+\s*[集季])/u;
const PERSONAGE_LINK_REGEX = /personage/u;
const SUBJECT_LINK_REGEX = /subject\/\d+/u;
const IMDB_LINK_REGEX = /imdb\.com\/title\/tt/u;
const STICKY_NAV_HIDDEN_REGEX = /rgba\(\d+,\s*\d+,\s*\d+,\s*0\)/u;

const __dirname = import.meta.dirname;
const ROOT = path.dirname(path.dirname(__dirname));
const USERSCRIPT_PATH = path.join(ROOT, "dist/douban-plus.user.js");
const SCREENSHOT_DIR = path.join(path.dirname(__dirname), "screenshots");
const FAILURE_SCREENSHOT_DIR = "/private/tmp/douban-plus-e2e-failures";
const DIST_FRESHNESS_ROOTS = [
  path.join(ROOT, "src"),
  path.join(ROOT, "vite.config.ts"),
];

const newestMtime = (entryPath: string): number => {
  if (!existsSync(entryPath)) {
    return 0;
  }

  const stat = statSync(entryPath);
  if (!stat.isDirectory()) {
    return stat.mtimeMs;
  }

  let latest = stat.mtimeMs;
  for (const child of readdirSync(entryPath)) {
    const childPath = path.join(entryPath, child);
    latest = Math.max(latest, newestMtime(childPath));
  }
  return latest;
};

const assertUserscriptFresh = (): void => {
  if (!existsSync(USERSCRIPT_PATH)) {
    throw new Error(
      `Missing ${path.relative(ROOT, USERSCRIPT_PATH)}. Run pnpm run build before pnpm run test:e2e.`
    );
  }

  const distMtime = statSync(USERSCRIPT_PATH).mtimeMs;
  const sourceMtime = Math.max(...DIST_FRESHNESS_ROOTS.map(newestMtime));
  if (sourceMtime > distMtime) {
    throw new Error(
      `${path.relative(ROOT, USERSCRIPT_PATH)} is older than source files. Run pnpm run build before pnpm run test:e2e.`
    );
  }
};

assertUserscriptFresh();

const userscriptRaw = readFileSync(USERSCRIPT_PATH, "utf-8");

const gmShim = `
(() => {
  const store = new Map();
  window.GM_addStyle = function(css) {
    const s = document.createElement('style');
    s.textContent = css;
    s.setAttribute('data-atv-shim', '1');
    (document.head || document.documentElement).appendChild(s);
    return s;
  };
  window.GM_getValue = function(key, fallback) {
    return store.has(key) ? store.get(key) : fallback;
  };
  window.GM_setValue = function(key, value) {
    store.set(key, value);
  };
  window.GM_registerMenuCommand = function() {
    return 1;
  };
  window.GM_unregisterMenuCommand = function() {};
  window.GM_xmlhttpRequest = function(details) {
    const url = details && details.url ? String(details.url) : '';
    const method = (details && details.method) || 'GET';
    if (window.__atvGmHandler) {
      return window.__atvGmHandler({ ...details, method, url });
    }
    if (typeof details.onload === 'function') {
      details.onload({ finalUrl: url, responseText: '{}', status: 200 });
    }
    return { abort: function() {} };
  };
})();
`;

const injectAfterLoad = userscriptRaw.replace(
  /^\/\/\s*==UserScript==[\s\S]*?\/\/\s*==\/UserScript==\n?/mu,
  ""
);

const FIXTURE_SCENARIOS: Scenario[] = [
  {
    kind: "movie",
    name: "subject-movie",
    url: "https://movie.douban.com/subject/1292052/",
  },
  {
    kind: "tv",
    name: "subject-tv",
    url: "https://movie.douban.com/subject/3016187/",
  },
  {
    kind: "movie-home",
    name: "movie-home",
    url: "https://movie.douban.com/",
  },
  {
    kind: "personage",
    name: "personage-profile",
    url: "https://www.douban.com/personage/27224733/",
  },
  {
    kind: "people",
    name: "people-profile",
    url: "https://www.douban.com/people/184621143/",
  },
];

const LIVE_SCENARIOS: Scenario[] = [
  {
    kind: "movie",
    name: "live-movie-shawshank",
    url: "https://movie.douban.com/subject/1292052/",
  },
  {
    kind: "tv",
    name: "live-tv-got-s1",
    url: "https://movie.douban.com/subject/3016187/",
  },
  {
    kind: "movie",
    name: "live-movie-spirited-away",
    url: "https://movie.douban.com/subject/1291561/",
  },
];

const C = {
  bgGreen: "\u001B[42m",
  bgRed: "\u001B[41m",
  bold: "\u001B[1m",
  cyan: "\u001B[36m",
  dim: "\u001B[2m",
  green: "\u001B[32m",
  red: "\u001B[31m",
  reset: "\u001B[0m",
  white: "\u001B[37m",
  yellow: "\u001B[33m",
};

export {
  ATV_NOISE_REGEX,
  ATV_STACK_REGEX,
  C,
  DOUBAN_NOISE_REGEX,
  EXTERNAL_URL_REGEX,
  FAILURE_SCREENSHOT_DIR,
  FIXTURE_SCENARIOS,
  FIXTURE_DEADLINE_MS,
  gmShim,
  IMDB_LINK_REGEX,
  injectAfterLoad,
  LIVE_CONCURRENCY,
  LIVE_DEADLINE_MS,
  LIVE_MAX_RETRIES,
  LIVE_SCENARIOS,
  PERSONAGE_LINK_REGEX,
  ROOT,
  SCREENSHOT_DIR,
  SCROLL_TEST_POSITION,
  STICKY_NAV_HIDDEN_REGEX,
  STICKY_NAV_MIN_OPACITY,
  SUBJECT_LINK_REGEX,
  TIMEOUT_CONTENT_READY,
  TIMEOUT_LIVE_CONTENT_READY,
  TIMEOUT_MODAL_MS,
  TIMEOUT_PAGE_LOAD,
  TV_EPISODE_REGEX,
};
