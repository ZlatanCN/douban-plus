// E2E harness for dist/douban-plus.user.js
// Usage:
//   pnpm run test:e2e                   (deterministic offline fixtures, default)
//   pnpm run test:e2e -- --live         (live Douban smoke test)
//   pnpm run test:e2e -- --filter=movie (subset by scenario name or kind)
//   pnpm run test:e2e -- --screenshots  (save hero/full/mobile PNGs)

import { runQa } from "./qa/runner";

const args = process.argv.slice(2);
const live = args.includes("--live");
const captureScreenshots = args.includes("--screenshots");
const filterArg = args.find((arg) => arg.startsWith("--filter="));
const filter = filterArg?.slice("--filter=".length);

process.exit(
  await runQa({
    captureScreenshots,
    filter,
    mode: live ? "live" : "fixture",
  })
);
