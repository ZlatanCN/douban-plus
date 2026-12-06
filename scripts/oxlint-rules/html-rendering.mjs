const staticPropertyName = (property, computed) => {
  if (!computed && property.type === "Identifier") {
    return property.name;
  }
  if (property.type === "Literal") {
    return property.value;
  }
  if (
    property.type === "TemplateLiteral" &&
    property.expressions.length === 0
  ) {
    return property.quasis[0].value.cooked;
  }
};

export default {
  meta: {
    messages: {
      useHtmlContent: "Use HtmlContent to sanitize and render HTML.",
    },
    schema: [],
  },
  create(context) {
    const report = (node) => {
      context.report({ messageId: "useHtmlContent", node });
    };

    const checkWriteTarget = (target) => {
      switch (target.type) {
        case "MemberExpression": {
          const name = staticPropertyName(target.property, target.computed);
          if (name === "innerHTML" || name === "outerHTML") {
            report(target.property);
          }
          break;
        }
        case "ArrayPattern": {
          for (const element of target.elements) {
            if (element) {
              checkWriteTarget(element);
            }
          }
          break;
        }
        case "ObjectPattern": {
          for (const property of target.properties) {
            checkWriteTarget(
              property.type === "RestElement" ? property : property.value
            );
          }
          break;
        }
        case "AssignmentPattern": {
          checkWriteTarget(target.left);
          break;
        }
        case "RestElement": {
          checkWriteTarget(target.argument);
          break;
        }
        case "TSAsExpression":
        case "TSNonNullExpression":
        case "TSSatisfiesExpression":
        case "TSTypeAssertion": {
          checkWriteTarget(target.expression);
          break;
        }
        default: {
          break;
        }
      }
    };

    return {
      AssignmentExpression(node) {
        checkWriteTarget(node.left);
      },
      CallExpression({ callee }) {
        if (
          callee.type === "MemberExpression" &&
          staticPropertyName(callee.property, callee.computed) ===
            "insertAdjacentHTML"
        ) {
          report(callee.property);
        }
      },
      ForInStatement(node) {
        checkWriteTarget(node.left);
      },
      ForOfStatement(node) {
        checkWriteTarget(node.left);
      },
      ObjectExpression(node) {
        for (const property of node.properties) {
          if (
            property.type === "Property" &&
            staticPropertyName(property.key, property.computed) ===
              "dangerouslySetInnerHTML"
          ) {
            report(property.key);
          }
        }
      },
      UpdateExpression(node) {
        checkWriteTarget(node.argument);
      },
    };
  },
};
