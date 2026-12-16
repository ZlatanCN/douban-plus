import { C } from "./constants";
import { hasFailures, printSummary } from "./logger";
import type {
  Scenario,
  ScenarioKind,
  ScenarioMode,
  ScenarioReport,
} from "./types";

const GROUP_LABELS: Record<ScenarioKind, string> = {
  movie: "电影详情页",
  "movie-home": "电影首页",
  people: "用户主页",
  personage: "影人页",
  tv: "剧集详情页",
};

class Reporter {
  private readonly mode: ScenarioMode;
  private readonly scenarios: Scenario[];
  private readonly startTime: number;
  private readonly reports: ScenarioReport[] = [];
  private sigintCalled = false;

  constructor(opts: { mode: ScenarioMode; scenarios: Scenario[] }) {
    this.mode = opts.mode;
    this.scenarios = opts.scenarios;
    this.startTime = Date.now();
  }

  start(): void {
    const modeLabel =
      this.mode === "fixture" ? "deterministic fixtures" : "live Douban";
    console.log(
      `\n  ${C.dim}Running ${this.scenarios.length} E2E scenarios (${modeLabel})...${C.reset}\n`
    );
  }

  scenarioDone(report: ScenarioReport): void {
    this.reports.push(report);
    const passed = report.results.filter((r) => r.pass).length;
    const total = report.results.length;
    const hasFail = total === 0 || passed < total;
    const icon = hasFail ? `${C.red}✗${C.reset}` : `${C.green}✓${C.reset}`;
    const ratio = `${C.bold}${passed}/${total}${C.reset}`;
    const warnStr =
      report.warnings.length > 0
        ? `${C.yellow}${report.warnings.length} warn${C.reset}`
        : `${C.dim}0 warn${C.reset}`;
    const elapsed = `${(report.elapsedMs / 1000).toFixed(2)}s`;
    const groupLabel = GROUP_LABELS[report.kind];
    const suffix = hasFail ? ` ${C.red}${total - passed} FAIL${C.reset}` : "";

    console.log(
      `  ${icon} ${report.name.padEnd(24)} ${C.dim}${groupLabel.padEnd(7)}${C.reset}  ${ratio.padEnd(16)}  ${warnStr}  ${C.dim}${elapsed}${C.reset}${suffix}`
    );
  }

  finish(): boolean {
    printSummary(this.reports, Date.now() - this.startTime);
    return hasFailures(this.reports);
  }

  onSIGINT(): void {
    if (this.sigintCalled) {
      return;
    }
    this.sigintCalled = true;
    console.log(
      `\n  ${C.yellow}SIGINT${C.reset} — flushing completed results...`
    );
    const failed = this.finish();
    process.exit(failed ? 1 : 0);
  }
}

export { Reporter };
