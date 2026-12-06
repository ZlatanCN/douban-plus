const staticString = (node) => {
  if (node?.type === "Literal" && typeof node.value === "string") {
    return node.value;
  }
  if (node?.type === "TemplateLiteral" && node.expressions.length === 0) {
    return node.quasis[0].value.cooked;
  }
};

const staticPropertyName = (property, computed) =>
  !computed && property.type === "Identifier"
    ? property.name
    : staticString(property);

export { staticPropertyName, staticString };
