import { exportsLast } from "./oxlint-rules/exports-last.mjs";
import { htmlRendering } from "./oxlint-rules/html-rendering.mjs";
import { nativeDialog } from "./oxlint-rules/native-dialog.mjs";
import { pageModuleBoundaries } from "./oxlint-rules/page-module-boundaries.mjs";
import { plainPrimaryClick } from "./oxlint-rules/plain-primary-click.mjs";

const jsxName = (node) =>
  node.type === "JSXIdentifier" ? node.name : undefined;

const childContent = (node) => {
  switch (node.type) {
    case "JSXElement":
    case "JSXFragment": {
      return node.children;
    }
    case "JSXExpressionContainer": {
      return [node.expression];
    }
    case "ConditionalExpression": {
      return [node.consequent, node.alternate];
    }
    case "LogicalExpression": {
      return [node.left, node.right];
    }
    case "ArrayExpression": {
      return node.elements.filter(Boolean);
    }
    default: {
      return [];
    }
  }
};

const matchesContent = (node, predicate) =>
  predicate(node) ||
  childContent(node).some((child) => matchesContent(child, predicate));

const hasClass = (node, className) =>
  node.openingElement.attributes.some(
    (attribute) =>
      attribute.type === "JSXAttribute" &&
      ["class", "className"].includes(jsxName(attribute.name)) &&
      attribute.value?.type === "Literal" &&
      typeof attribute.value.value === "string" &&
      attribute.value.value.split(/\s+/u).includes(className)
  );

const isPotentiallyBusy = (attribute) => {
  if (
    attribute.type !== "JSXAttribute" ||
    jsxName(attribute.name) !== "aria-busy"
  ) {
    return false;
  }
  const { value } = attribute;
  const expression =
    value?.type === "JSXExpressionContainer" ? value.expression : value;
  if (expression?.type === "Identifier" && expression.name === "undefined") {
    return false;
  }
  return (
    expression?.type !== "Literal" ||
    ![false, "false", null].includes(expression.value)
  );
};

const isElement = (node, names) =>
  node.type === "JSXElement" && names.has(jsxName(node.openingElement.name));

const hasLoadingText = (node) =>
  (node.type === "JSXText" || node.type === "Literal") &&
  typeof node.value === "string" &&
  /^(?:(?:加载|载入|读取|保存|提交|发送|上传|删除|处理)中|正在(?:加载|载入|读取|保存|提交|发送|上传|删除|处理)|loading|saving|submitting|sending|uploading|deleting)[.。\s…]*$/iu.test(
    node.value.trim()
  );

export default {
  meta: { name: "douban-plus" },
  rules: {
    "no-raw-html": htmlRendering,
    "exports-last": exportsLast,
    "page-module-boundaries": pageModuleBoundaries,
    "prefer-modal-shell": nativeDialog,
    "prefer-plain-primary-click": plainPrimaryClick,
    "require-busy-button-content": {
      meta: {
        messages: {
          useBusyButtonContent:
            "Use BusyButtonContent for button loading states so the spinner has the correct contrast and preserves the button size.",
        },
        schema: [],
      },
      create(context) {
        const busyContentNames = new Set();
        const spinnerNames = new Set(["LoadingSpinner"]);
        return {
          ImportDeclaration(node) {
            if (!/\/loading-spinner(?:\.[jt]sx?)?$/u.test(node.source.value)) {
              return;
            }
            for (const specifier of node.specifiers) {
              if (specifier.type !== "ImportSpecifier") {
                continue;
              }
              if (specifier.imported.name === "BusyButtonContent") {
                busyContentNames.add(specifier.local.name);
              } else if (specifier.imported.name === "LoadingSpinner") {
                spinnerNames.add(specifier.local.name);
              }
            }
          },
          JSXElement(node) {
            const { attributes, name } = node.openingElement;
            if (jsxName(name) !== "button") {
              return;
            }
            const hasBusyContent = matchesContent(node, (child) =>
              isElement(child, busyContentNames)
            );
            const hasSpinner = matchesContent(
              node,
              (child) =>
                isElement(child, spinnerNames) ||
                (child.type === "JSXElement" &&
                  hasClass(child, "atv-loading-spinner"))
            );
            if (
              hasSpinner ||
              (!hasBusyContent &&
                (attributes.some(isPotentiallyBusy) ||
                  hasClass(node, "atv-busy-btn") ||
                  matchesContent(node, hasLoadingText)))
            ) {
              context.report({ messageId: "useBusyButtonContent", node: name });
            }
          },
        };
      },
    },
    "prefer-safe-image": {
      meta: {
        messages: {
          useSafeImage:
            "Use SafeImage to render remote images with CDN retry and fallback.",
        },
        schema: [],
      },
      create(context) {
        return {
          JSXOpeningElement(node) {
            const { name } = node;
            if (name.type === "JSXIdentifier" && name.name === "img") {
              context.report({ messageId: "useSafeImage", node: name });
            }
          },
        };
      },
    },
  },
};
