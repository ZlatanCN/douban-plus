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

import { describe, expect, it } from "vitest";

const root = process.cwd();

const lint = (sources: Record<string, string>, rules: string[]) => {
  const directory = mkdtempSync(path.join(tmpdir(), "douban-plus-oxlint-"));
  try {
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
    for (const [name, source] of Object.entries(sources)) {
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
        ...Object.keys(sources),
      ],
      { cwd: directory, encoding: "utf-8", timeout: 10_000 }
    );
    if (result.error || result.signal || result.stderr) {
      throw new Error(result.stderr || String(result.error ?? result.signal));
    }
    return result.stdout
      .split("\n")
      .filter((line) => rules.some((rule) => line.includes(`(${rule})]`)))
      .map((line) => line.split(":").slice(0, 2).join(":"))
      .toSorted();
  } finally {
    rmSync(directory, { force: true, recursive: true });
  }
};

describe("Oxlint project rules", () => {
  it("keeps privileged HTTP and page imports behind their production entry points", () => {
    expect(
      lint(
        {
          "src/domains/example.ts": [
            'export { GM_xmlhttpRequest as makeRequest } from "$";',
            'export { mountPeople } from "../modules/people";',
            'export { GM_getValue } from "$";',
            'import type { People } from "@/modules/people";',
            'import "../modules/subject-celebrities";',
            'export * from "@/domains/modules/subject";',
          ].join("\n"),
          "src/main.ts": [
            'export { peoplePage } from "@/modules/people";',
            'export const load = () => import("./modules/personage/extract/profile");',
            'export * from "./modules/subject-all-photos/";',
          ].join("\n"),
          "src/modules/people/fixture.ts": [
            'export * from "./presentation/hero";',
            'export * from "@/modules/subject-comments/extract/page";',
            'export const load = () => import("../subject-reviews");',
          ].join("\n"),
          "src/shared/utils/request.ts":
            'export { GM_xmlhttpRequest } from "$";',
          "tests/fixture.ts":
            'export * from "../src/modules/people/presentation/hero";',
        },
        ["no-restricted-imports", "page-module-boundaries"]
      )
    ).toStrictEqual([
      "src/domains/example.ts:1",
      "src/domains/example.ts:2",
      "src/domains/example.ts:4",
      "src/domains/example.ts:5",
      "src/main.ts:2",
      "src/modules/people/fixture.ts:2",
      "src/modules/people/fixture.ts:3",
    ]);
  });

  it("reserves HTML rendering and native dialogs for their shared owners", () => {
    expect(
      lint(
        {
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
          ].join("\n"),
          "src/shared/components/common/html-content.tsx":
            "export const props = { dangerouslySetInnerHTML: value };",
          "src/shared/components/layout/search/global-search.tsx":
            "export const Search = () => <dialog />;",
          "src/shared/components/modal/modal-shell.tsx":
            "export const Shell = () => <dialog />;",
        },
        ["no-raw-html", "prefer-modal-shell", "no-danger"]
      )
    ).toStrictEqual([
      "src/domains/view.tsx:1",
      "src/domains/view.tsx:11",
      "src/domains/view.tsx:2",
      "src/domains/view.tsx:3",
      "src/domains/view.tsx:4",
      "src/domains/view.tsx:7",
      "src/domains/view.tsx:8",
    ]);
  });

  it("finds a complete click check only when all five conditions use the same event", () => {
    const plain =
      "e.button === 0 && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey";
    expect(
      lint(
        {
          "src/domains/click.ts": [
            `export const plain = (e) => ${plain};`,
            "export const modified = (e) => e.shiftKey || (0 !== e.button || e.altKey) || e.metaKey || e.ctrlKey;",
            "export const partial = (e) => e.button === 0 && !e.ctrlKey;",
            "export const mixed = (e, other) => e.button === 0 && !e.altKey && !e.ctrlKey && !e.metaKey && !other.shiftKey;",
            'export const shortcut = (e) => e.key === "/" && !e.ctrlKey && !e.altKey && !e.metaKey && !e.shiftKey;',
            "export const submit = (e) => e.preventDefault();",
          ].join("\n"),
          "src/shared/utils/click.ts": `export const isPlainPrimaryClick = (e) => ${plain};`,
        },
        ["prefer-plain-primary-click"]
      )
    ).toStrictEqual(["src/domains/click.ts:1", "src/domains/click.ts:2"]);
  });
});
