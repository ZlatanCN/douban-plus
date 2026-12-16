const isExport = (node) =>
  node.type === "ExportNamedDeclaration" ||
  node.type === "ExportDefaultDeclaration" ||
  node.type === "ExportAllDeclaration";

const exportsLast = {
  meta: {
    messages: {
      exportsLast:
        "Move exports into a single block at the bottom of the file.",
    },
    schema: [],
  },
  create(context) {
    return {
      Program({ body }) {
        let tailStart = body.length;
        while (tailStart > 0 && isExport(body[tailStart - 1])) {
          tailStart -= 1;
        }
        for (let index = 0; index < tailStart; index += 1) {
          if (isExport(body[index])) {
            context.report({ messageId: "exportsLast", node: body[index] });
          }
        }
      },
    };
  },
};

export { exportsLast };
