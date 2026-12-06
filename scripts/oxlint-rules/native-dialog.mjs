const staticString = (node) => {
  if (node?.type === "Literal" && typeof node.value === "string") {
    return node.value;
  }
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0].value.cooked;
  }
};

export default {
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
          callee.object.name !== "document"
        ) {
          return;
        }

        const method =
          !callee.computed && callee.property.type === "Identifier"
            ? callee.property.name
            : staticString(callee.property);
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
