import type { Page } from "playwright";

type ScenarioKind = "movie" | "movie-home" | "people" | "personage" | "tv";
type ScenarioMode = "fixture" | "live";

type Scenario = {
  kind: ScenarioKind;
  name: string;
  url: string;
};

type AssertResult = {
  detail: string;
  name: string;
  pass: boolean;
  scenario: string;
};

type AssertWarn = {
  category: WarningCategory;
  detail: string;
  name: string;
  scenario: string;
};

type WarningCategory = "auth-dependent" | "browser-policy" | "data-missing";

type AssertCollector = {
  record: (name: string, pass: boolean, detail?: string) => void;
  results: AssertResult[];
  warn: (category: WarningCategory, name: string, detail?: string) => void;
  warnings: AssertWarn[];
};

type ScenarioReport = {
  elapsedMs: number;
  kind: ScenarioKind;
  name: string;
  results: AssertResult[];
  warnings: AssertWarn[];
};

type AssertCtx = {
  captureScreenshots: boolean;
  collector: AssertCollector;
  mode: ScenarioMode;
  ourErrors: string[];
  page: Page;
  scenario: Scenario;
};

export type {
  AssertCollector,
  AssertCtx,
  AssertResult,
  AssertWarn,
  Scenario,
  ScenarioKind,
  ScenarioMode,
  ScenarioReport,
  WarningCategory,
};
