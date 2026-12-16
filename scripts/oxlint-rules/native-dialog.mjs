import { staticPropertyName, staticString } from "./static-names.mjs";

const hasLocalBinding = (sourceCode, identifier) => {
  for (
    let scope = sourceCode.getScope(identifier);
    scope;
    scope = scope.upper
  ) {
    if (scope.set.get(identifier.name)?.defs.length) {
      return true;
    }
  }
  return false;
};

const nativeDialog = {
  meta: {
    messages: {
      useModalShell: "Use ModalShell to create dialogs.",
    },
    schema: [],
  },
  create(context) {
    const report = (node) => {
      context.report({ messageId: "useModalShell", node });
    };

    return {
      CallExpression(node) {
        const { callee } = node;
        if (
          callee.type !== "MemberExpression" ||
          callee.object.type !== "Identifier" ||
          callee.object.name !== "document" ||
          hasLocalBinding(context.sourceCode, callee.object)
        ) {
          return;
        }

        const method = staticPropertyName(callee.property, callee.computed);
        const [tag] = node.arguments;
        if (
          method === "createElement" &&
          staticString(tag)?.toLowerCase() === "dialog"
        ) {
          report(tag);
        }
      },
      JSXOpeningElement({ name }) {
        if (name.type === "JSXIdentifier" && name.name === "dialog") {
          report(name);
        }
      },
    };
  },
};

export { nativeDialog };
