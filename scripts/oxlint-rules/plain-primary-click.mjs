import { staticPropertyName } from "./static-names.mjs";

const modifiers = new Set(["altKey", "ctrlKey", "metaKey", "shiftKey"]);

const isZero = (node) => node.type === "Literal" && node.value === 0;

const clickMember = (node, operator) => {
  const buttonOperator = operator === "&&" ? "===" : "!==";
  if (node.type === "BinaryExpression" && node.operator === buttonOperator) {
    if (isZero(node.right)) {
      return node.left;
    }
    if (isZero(node.left)) {
      return node.right;
    }
  }
  if (operator === "||") {
    return node;
  }
  return node.type === "UnaryExpression" && node.operator === "!"
    ? node.argument
    : null;
};

const hasCompleteClickCheck = (root) => {
  const checksByEvent = new Map();
  const pending = [root];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node.type === "LogicalExpression" && node.operator === root.operator) {
      pending.push(node.right, node.left);
      continue;
    }

    const member = clickMember(node, root.operator);
    if (
      member?.type !== "MemberExpression" ||
      member.optional ||
      member.object.type !== "Identifier"
    ) {
      continue;
    }

    const field = staticPropertyName(member.property, member.computed);
    if (
      node.type === "BinaryExpression"
        ? field !== "button"
        : !modifiers.has(field)
    ) {
      continue;
    }

    // Logical operands share a lexical scope, so matching identifiers share a binding.
    const event = member.object.name;
    const checks = checksByEvent.get(event) ?? new Set();
    checks.add(field);
    if (checks.size === modifiers.size + 1) {
      return true;
    }
    checksByEvent.set(event, checks);
  }
  return false;
};

const plainPrimaryClick = {
  meta: {
    messages: {
      usePlainPrimaryClick:
        "Use isPlainPrimaryClick from @/shared/utils/click for the primary-button and modifier checks.",
    },
    schema: [],
  },
  create(context) {
    return {
      LogicalExpression(node) {
        if (node.operator !== "&&" && node.operator !== "||") {
          return;
        }
        if (
          node.parent?.type === "LogicalExpression" &&
          node.parent.operator === node.operator
        ) {
          return;
        }
        if (hasCompleteClickCheck(node)) {
          context.report({ messageId: "usePlainPrimaryClick", node });
        }
      },
    };
  },
};

export { plainPrimaryClick };
