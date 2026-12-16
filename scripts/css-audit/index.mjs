import path from "node:path";
import { pathToFileURL } from "node:url";

import { parseCssSources } from "./css-source.mjs";
import { matchesHostDom, parseHostHtmlSources } from "./host-dom.mjs";
import { createAuditState } from "./model.mjs";
import {
  listRuntimeSources,
  loadCssSources,
  loadHtmlSources,
} from "./project.mjs";
import { parseRuntimeSources } from "./runtime-source.mjs";

const createBranchEvaluator = (state) => {
  const dynamicPrefixes = [...state.dynamicClassPrefixes];
  const hostMatchCache = new Map();
  const hasHostDocs = state.hostDocuments.length > 0;

  const matchesHostCached = (selector) => {
    const cached = hostMatchCache.get(selector);
    if (cached !== undefined) {
      return cached;
    }
    const matched = matchesHostDom(selector, state);
    hostMatchCache.set(selector, matched);
    return matched;
  };

  return (branch) => {
    const hasStaticToken =
      branch.classes.some((name) => state.staticClasses.has(name)) ||
      branch.ids.some((name) => state.staticIds.has(name)) ||
      branch.tags.some((name) => state.staticTags.has(name));
    if (!branch.owned) {
      if (hasStaticToken || matchesHostCached(branch.selector)) {
        return "live";
      }
      return hasHostDocs ? "dead" : "unverified";
    }
    if (hasStaticToken) {
      return "live";
    }
    const hasDynamicToken = branch.classes.some((name) =>
      dynamicPrefixes.some((prefix) => name.startsWith(prefix))
    );
    return hasDynamicToken ? "unverified" : "dead";
  };
};

const liveCustomProperties = (state, statuses, customPropsByName) => {
  const live = new Set(state.customRoots);
  const pending = [...live];
  for (const declaration of state.declarations) {
    if (statuses.get(declaration.ruleId) !== "dead") {
      for (const name of declaration.dependencies) {
        if (!live.has(name)) {
          live.add(name);
          pending.push(name);
        }
      }
    }
  }
  while (pending.length > 0) {
    const name = pending.pop();
    const declarations = customPropsByName.get(name);
    if (!declarations) {
      continue;
    }
    for (const declaration of declarations) {
      for (const dependency of declaration.dependencies) {
        if (!live.has(dependency)) {
          live.add(dependency);
          pending.push(dependency);
        }
      }
    }
  }
  return live;
};

const locationFor = (finding, state) => {
  if (finding.file) {
    return finding;
  }
  const declaration = state.declarations.find((item) =>
    item.dependencies.includes(finding.name)
  );
  return declaration ?? state.customRootLocations.get(finding.name) ?? finding;
};

const evaluateRules = (state, findings) => {
  const evaluateBranch = createBranchEvaluator(state);
  const statuses = new Map();

  for (const rule of state.cssRules) {
    let hasLive = false;
    let hasUnverified = false;
    for (const branch of rule.branches) {
      const status = evaluateBranch(branch);
      if (status === "live") {
        hasLive = true;
      } else if (status === "dead") {
        findings.push({
          file: branch.file,
          kind: rule.branches.length > 1 ? "dead-selector-branch" : "dead-rule",
          line: branch.line,
          selector: branch.selector,
        });
      } else {
        hasUnverified = true;
        state.unverified.push({
          file: branch.file,
          kind: "host-dependent",
          line: branch.line,
          reason: "host-dependent selector",
          selector: branch.selector,
        });
      }
    }
    let ruleStatus = "dead";
    if (hasUnverified) {
      ruleStatus = "unverified";
    }
    if (hasLive) {
      ruleStatus = "live";
    }
    statuses.set(rule.id, ruleStatus);
  }
  return statuses;
};

const analyzeSources = ({
  cssSources,
  hostHtmlSources = [],
  runtimeSources = [],
}) => {
  const state = createAuditState();
  parseCssSources(cssSources, state);
  parseRuntimeSources(runtimeSources, state);
  parseHostHtmlSources(hostHtmlSources, state);

  const findings = [];
  const statuses = evaluateRules(state, findings);

  const customPropsByName = new Map();
  for (const declaration of state.customProperties) {
    let list = customPropsByName.get(declaration.name);
    if (!list) {
      list = [];
      customPropsByName.set(declaration.name, list);
    }
    list.push(declaration);
  }

  const liveProperties = liveCustomProperties(
    state,
    statuses,
    customPropsByName
  );
  for (const declaration of state.customProperties) {
    if (!liveProperties.has(declaration.name)) {
      findings.push({ ...declaration, kind: "dead-custom-property" });
    }
  }

  for (const name of liveProperties) {
    if (
      name.startsWith("--atv-") &&
      !customPropsByName.has(name) &&
      !state.runtimeProvided.has(name)
    ) {
      findings.push({
        ...locationFor({ name }, state),
        kind: "unresolved-custom-property",
        name,
      });
    }
  }

  const liveKeyframes = new Set(
    state.animationReferences
      .filter((reference) => statuses.get(reference.ruleId) !== "dead")
      .map((reference) => reference.name)
  );
  for (const keyframe of state.keyframes) {
    if (!liveKeyframes.has(keyframe.name)) {
      findings.push({ ...keyframe, kind: "dead-keyframes" });
    }
  }

  const result = {
    errors: state.errors,
    findings,
    runtimeExpressions: state.runtimeExpressions,
    unverified: state.unverified,
  };
  for (const window of state.hostWindows) {
    window.close();
  }
  return result;
};

const printLocation = (finding) => {
  const location = finding.file
    ? `${path.relative(process.cwd(), finding.file)}:${finding.line ?? "?"}`
    : "unknown location";
  const subject = finding.selector ?? finding.name ?? finding.reason ?? "";
  console.error(`  ${location} ${subject}`.trimEnd());
};

const printSummary = (result) => {
  const counts = new Map();
  for (const finding of result.unverified) {
    counts.set(finding.reason, (counts.get(finding.reason) ?? 0) + 1);
  }
  for (const [reason, count] of counts) {
    console.warn(`unverified: ${reason} (${count})`);
  }
};

const main = () => {
  const root = path.resolve("src");
  const result = analyzeSources({
    cssSources: loadCssSources(path.join(root, "styles.css")),
    hostHtmlSources: loadHtmlSources(path.resolve("tests/fixtures")),
    runtimeSources: listRuntimeSources(root),
  });
  if (process.argv.includes("--json")) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const error of result.errors) {
      console.error(
        `CSS audit parse error: ${path.relative(process.cwd(), error.file)} ${error.message}`
      );
    }
    for (const finding of result.findings) {
      console.error(`${finding.kind}:`);
      printLocation(finding);
    }
    printSummary(result);
    if (result.findings.length === 0 && result.errors.length === 0) {
      console.log(
        result.unverified.length > 0
          ? `CSS audit passed with ${result.unverified.length} unverified boundary(s).`
          : "CSS audit passed."
      );
    }
  }
  process.exitCode =
    result.errors.length > 0 ||
    result.findings.length > 0 ||
    result.unverified.length > 0
      ? 1
      : 0;
};

export { analyzeSources };

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
