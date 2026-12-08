import { spawnSync } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = process.cwd();

const fixtureSources: Record<string, string> = {
  "src/domains/click.ts": [
    "export const plain = (e) => e.button === 0 && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;",
    "export const modified = (e) => e.shiftKey || (0 !== e.button || e.altKey) || e.metaKey || e.ctrlKey;",
    "export const partial = (e) => e.button === 0 && !e.ctrlKey;",
    "export const mixed = (e, other) => e.button === 0 && !e.altKey && !e.ctrlKey && !e.metaKey && !other.shiftKey;",
    'export const shortcut = (e) => e.key === "/" && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey;',
    "export const submit = (e) => e.preventDefault();",
    'export const bracket = (e) => e["button"] === 0 && !e[`altKey`] && !e.ctrlKey && !e.metaKey && !e.shiftKey;',
  ].join("\n"),
  "src/domains/example.ts": [
    'export { GM_xmlhttpRequest as makeRequest } from "$";',
    'export { mountPeople } from "../modules/people";',
    'export { GM_getValue } from "$";',
    'import type { People } from "@/modules/people";',
    'import "../modules/subject-celebrities";',
    'export * from "@/domains/modules/subject";',
  ].join("\n"),
  "src/domains/extra.mts":
    "export const load = () => import(`../modules/people`);",
  "src/domains/http.mjs": 'import { GM_xmlhttpRequest as request } from "$";',
  "src/domains/view.tsx": [
    "el.innerHTML = markup;",
    'el["outerHTML"] += markup;',
    'el.insertAdjacentHTML("beforeend", markup);',
    "export const props = { dangerouslySetInnerHTML: { __html: markup } };",
    "export const { dangerouslySetInnerHTML, ...rest } = oldProps;",
    'export const read = new DOMParser().parseFromString(markup, "text/html").body.innerHTML;',
    "export const View = () => <dialog />;",
    'export const shell = document.createElement("dialog");',
    'export const existing = document.querySelector("dialog[open]");',
    "export const shared = () => <ModalShell />;",
    "export const jsx = () => <div dangerouslySetInnerHTML={props.dangerouslySetInnerHTML} />;",
    'export const local = (document) => document.createElement("dialog");',
  ].join("\n"),
  "src/main.ts": [
    'export { peoplePage } from "@/modules/people";',
    'export const load = () => import("./modules/personage/extract/profile");',
    'export * from "./modules/subject-all-photos/";',
    'export * from "./modules/example";',
  ].join("\n"),
  "src/modules/example.ts": "export {};",
  "src/modules/people/fixture.ts": [
    'export * from "./presentation/hero";',
    'export * from "@/modules/subject-comments/extract/page";',
    'export const load = () => import("../subject-reviews");',
  ].join("\n"),
  "src/modules/people/index.ts": "export {};",
  "src/modules/subject-all-photos/index.ts": "export {};",
  "src/shared/components/common/html-content.tsx":
    "export const props = { dangerouslySetInnerHTML: value };",
  "src/shared/components/layout/search/global-search.tsx":
    "export const Search = () => <dialog />;",
  "src/shared/components/modal/modal-shell.tsx":
    "export const Shell = () => <dialog />;",
  "src/shared/utils/click.ts":
    "export const isPlainPrimaryClick = (e) => e.button === 0 && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;",
  "src/shared/utils/request.ts": 'export { GM_xmlhttpRequest } from "$";',
  "tests/fixture.ts":
    'export * from "../src/modules/people/presentation/hero";',
};

describe("Oxlint project rules", () => {
  let directory = "";
  let lines: string[] = [];

  beforeAll(() => {
    directory = mkdtempSync(path.join(tmpdir(), "douban-plus-oxlint-"));
    cpSync(
      path.join(root, "oxlint.config.ts"),
      path.join(directory, "oxlint.config.ts")
    );
    const scripts = path.join(directory, "scripts");
    mkdirSync(scripts);
    cpSync(
      path.join(root, "scripts/oxlint-plugin.mjs"),
      path.join(scripts, "oxlint-plugin.mjs")
    );
    cpSync(
      path.join(root, "scripts/oxlint-rules"),
      path.join(scripts, "oxlint-rules"),
      {
        recursive: true,
      }
    );
    symlinkSync(
      path.join(root, "node_modules"),
      path.join(directory, "node_modules")
    );
    for (const [name, source] of Object.entries(fixtureSources)) {
      const file = path.join(directory, name);
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, source);
    }
    const result = spawnSync(
      process.execPath,
      [
        path.join(root, "node_modules/oxlint/bin/oxlint"),
        "--format",
        "unix",
        ...Object.keys(fixtureSources),
      ],
      { cwd: directory, encoding: "utf-8", timeout: 10_000 }
    );
    if (result.error || result.signal || result.stderr) {
      throw new Error(result.stderr || String(result.error ?? result.signal));
    }
    lines = result.stdout.split("\n");
  });

  afterAll(() => {
    if (directory) {
      rmSync(directory, { force: true, recursive: true });
    }
  });

  const findingsFor = (rules: string[]) =>
    lines
      .filter((line) => rules.some((rule) => line.includes(`(${rule})]`)))
      .map((line) => {
        const position = line.split(":").slice(0, 3).join(":");
        return `${position} ${line.match(/\[Error\/(?<rule>[^\]]+)\]$/u)?.groups?.rule}`;
      })
      .toSorted();

  it("keeps privileged HTTP and page imports behind their production entry points", () => {
    expect(
      findingsFor(["no-restricted-imports", "page-module-boundaries"])
    ).toStrictEqual([
      "src/domains/example.ts:1:10 eslint(no-restricted-imports)",
      "src/domains/example.ts:2:29 douban-plus(page-module-boundaries)",
      "src/domains/example.ts:4:29 douban-plus(page-module-boundaries)",
      "src/domains/example.ts:5:8 douban-plus(page-module-boundaries)",
      "src/domains/extra.mts:1:34 douban-plus(page-module-boundaries)",
      "src/domains/http.mjs:1:10 eslint(no-restricted-imports)",
      "src/main.ts:2:34 douban-plus(page-module-boundaries)",
      "src/main.ts:4:15 douban-plus(page-module-boundaries)",
      "src/modules/people/fixture.ts:2:15 douban-plus(page-module-boundaries)",
      "src/modules/people/fixture.ts:3:34 douban-plus(page-module-boundaries)",
    ]);
  });

  it("reserves HTML rendering and native dialogs for their shared owners", () => {
    expect(
      findingsFor(["no-raw-html", "prefer-modal-shell", "no-danger"])
    ).toStrictEqual([
      "src/domains/view.tsx:11:31 react(no-danger)",
      "src/domains/view.tsx:1:4 douban-plus(no-raw-html)",
      "src/domains/view.tsx:2:4 douban-plus(no-raw-html)",
      "src/domains/view.tsx:3:4 douban-plus(no-raw-html)",
      "src/domains/view.tsx:4:24 douban-plus(no-raw-html)",
      "src/domains/view.tsx:7:28 douban-plus(prefer-modal-shell)",
      "src/domains/view.tsx:8:45 douban-plus(prefer-modal-shell)",
    ]);
  });

  it("finds a complete click check only when all five conditions use the same event", () => {
    expect(findingsFor(["prefer-plain-primary-click"])).toStrictEqual([
      "src/domains/click.ts:1:29 douban-plus(prefer-plain-primary-click)",
      "src/domains/click.ts:2:32 douban-plus(prefer-plain-primary-click)",
      "src/domains/click.ts:7:31 douban-plus(prefer-plain-primary-click)",
    ]);
  });
});
