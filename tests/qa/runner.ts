import { chromium } from "playwright";
import type { Browser } from "playwright";

import { cleanupStaleScreenshots } from "./asserts";
import {
  FIXTURE_SCENARIOS,
  LIVE_CONCURRENCY,
  LIVE_SCENARIOS,
} from "./constants";
import { Reporter } from "./reporter";
import { runScenario } from "./scenario-runner";
import type { Scenario, ScenarioMode, ScenarioReport } from "./types";

type QaRunnerOptions = {
  captureScreenshots?: boolean;
  filter?: string | undefined;
  launchBrowser?: () => Promise<Browser>;
  mode?: ScenarioMode;
  scenarios?: Scenario[];
};

const launchDefaultBrowser = (): Promise<Browser> => {
  const channel = process.env.PLAYWRIGHT_CHANNEL?.trim();
  return chromium.launch({
    ...(channel ? { channel } : {}),
    headless: true,
  });
};

const runWithConcurrency = async <T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> => {
  const results: R[] = [];
  let nextIndex = 0;

  const consume = async (): Promise<void> => {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      const item = items[currentIndex];
      if (item === undefined) {
        return;
      }
      // oxlint-disable-next-line no-await-in-loop
      results[currentIndex] = await worker(item);
    }
  };

  const workers = Array.from({ length: Math.min(limit, items.length) }, () =>
    consume()
  );
  await Promise.all(workers);
  return results;
};

const runQa = async (options: QaRunnerOptions = {}): Promise<number> => {
  const mode: ScenarioMode = options.mode ?? "fixture";
  const captureScreenshots = options.captureScreenshots ?? false;
  const baseScenarios =
    options.scenarios ?? (mode === "live" ? LIVE_SCENARIOS : FIXTURE_SCENARIOS);
  const filter = options.filter?.trim().toLowerCase();
  const scenarios = filter
    ? baseScenarios.filter(
        (scenario) =>
          scenario.name.toLowerCase().includes(filter) ||
          scenario.kind.toLowerCase().includes(filter)
      )
    : baseScenarios;

  if (scenarios.length === 0) {
    throw new Error(
      `No E2E scenarios matched filter "${options.filter ?? ""}".`
    );
  }

  const launchBrowser = options.launchBrowser ?? launchDefaultBrowser;
  const browser = await launchBrowser();
  const reporter = new Reporter({ mode, scenarios });

  reporter.start();
  if (captureScreenshots) {
    cleanupStaleScreenshots(scenarios);
  }

  const handleSigint = (): void => {
    reporter.onSIGINT();
  };
  process.on("SIGINT", handleSigint);

  const concurrency = mode === "live" ? LIVE_CONCURRENCY : scenarios.length;

  try {
    await runWithConcurrency<Scenario, ScenarioReport>(
      scenarios,
      concurrency,
      async (scenario) => {
        const report = await runScenario(browser, scenario, {
          captureScreenshots,
          mode,
        });
        reporter.scenarioDone(report);
        return report;
      }
    );
  } finally {
    process.off("SIGINT", handleSigint);
    await browser.close().catch(() => null);
  }

  return reporter.finish() ? 1 : 0;
};

export { runQa };
export type { QaRunnerOptions };
