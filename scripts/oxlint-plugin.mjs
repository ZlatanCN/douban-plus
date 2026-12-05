export default {
  meta: { name: "douban-plus" },
  rules: {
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
