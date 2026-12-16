import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { staticString } from "./static-names.mjs";

const sourceRoot = fileURLToPath(new URL("../../src/", import.meta.url));

const resolveSource = (source, importer) => {
  if (source.startsWith("@/")) {
    return path.resolve(sourceRoot, source.slice(2));
  }
  if (source.startsWith("./") || source.startsWith("../")) {
    return path.resolve(path.dirname(importer), source);
  }
  return null;
};

const pageModuleBoundaries = {
  meta: {
    messages: {
      privatePageModule:
        "Page modules may be imported only within the same module or through their directory entry from src/main.ts. Put cross-page code in a shared domain or utility.",
    },
    schema: [],
  },
  create(context) {
    const importer = context.physicalFilename;
    const from = path.relative(sourceRoot, importer);
    const [ownerDirectory, owner] = from.split(path.sep);

    const checkSource = ({ source }) => {
      const specifier = staticString(source);
      if (!specifier) {
        return;
      }
      const target = resolveSource(specifier, importer);
      if (!target) {
        return;
      }
      const [directory, page, ...segments] = path
        .relative(sourceRoot, target)
        .split(path.sep);
      if (directory !== "modules" || !page) {
        return;
      }
      if (ownerDirectory === "modules" && owner === page) {
        return;
      }
      if (
        from === "main.ts" &&
        segments.length === 0 &&
        existsSync(path.join(target, "index.ts"))
      ) {
        return;
      }
      context.report({ messageId: "privatePageModule", node: source });
    };

    return {
      ExportAllDeclaration: checkSource,
      ExportNamedDeclaration: checkSource,
      ImportDeclaration: checkSource,
      ImportExpression: checkSource,
    };
  },
};

export { pageModuleBoundaries };
