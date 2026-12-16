import { C } from "./constants";
import type {
  AssertCollector,
  AssertResult,
  AssertWarn,
  ScenarioReport,
  WarningCategory,
} from "./types";

const createCollector = (scenario: string): AssertCollector => {
  const results: AssertResult[] = [];
  const warnings: AssertWarn[] = [];

  return {
    record: (name: string, pass: boolean, detail = ""): void => {
      results.push({ detail, name, pass, scenario });
    },
    results,
    warn: (category: WarningCategory, name: string, detail = ""): void => {
      warnings.push({ category, detail, name, scenario });
    },
    warnings,
  };
};

const hasFailures = (reports: readonly ScenarioReport[]): boolean =>
  reports.some((report) => report.results.some((result) => !result.pass));

const printSummary = (
  reports: readonly ScenarioReport[],
  totalElapsedMs: number
): void => {
  const allResults = reports.flatMap((report) => report.results);
  const allWarnings = reports.flatMap((report) => report.warnings);
  const total = allResults.length;
  const passed = allResults.filter((result) => result.pass).length;
  const failed = allResults.filter((result) => !result.pass);
  const ratio = `${passed}/${total}`;
  const elapsedLabel = `${(totalElapsedMs / 1000).toFixed(2)}s`;

  console.log("");
  console.log(`${C.bold}${"─".repeat(60)}${C.reset}`);

  if (failed.length === 0) {
    console.log(
      `  ${C.bgGreen}${C.bold} ALL ${ratio} PASSED ${C.reset}  ${C.dim}douban-plus E2E (${elapsedLabel})${C.reset}`
    );
  } else {
    console.log(
      `  ${C.bgRed}${C.bold} ${ratio} FAILED ${C.reset}  ${C.dim}douban-plus E2E (${elapsedLabel})${C.reset}`
    );
    console.log("");
    console.log(`${C.red}${C.bold}  FAILURES:${C.reset}`);
    console.log("");
    for (const item of failed) {
      console.log(
        `  ${C.red}×${C.reset} ${C.cyan}[${item.scenario}]${C.reset} ${item.name}`
      );
      if (item.detail) {
        console.log(`    ${C.dim}${item.detail}${C.reset}`);
      }
    }
  }

  if (allWarnings.length > 0) {
    console.log("");
    console.log(
      `${C.yellow}${C.bold}  WARNINGS (${allWarnings.length}):${C.reset}`
    );
    console.log("");
    for (const item of allWarnings) {
      console.log(
        `  ${C.yellow}!${C.reset} ${C.cyan}[${item.scenario}]${C.reset} ${C.dim}${item.category}${C.reset} ${item.name}`
      );
      if (item.detail) {
        console.log(`    ${C.dim}${item.detail}${C.reset}`);
      }
    }
  }

  console.log(`${C.bold}${"─".repeat(60)}${C.reset}`);
  console.log("");
};

export { createCollector, hasFailures, printSummary };
