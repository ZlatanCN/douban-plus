import selectorParser from "postcss-selector-parser";

const parseSelectorNode = (node) => {
  const classes = new Set();
  const ids = new Set();
  const attributes = new Set();
  const tags = new Set();

  node.walkClasses((item) => classes.add(item.value));
  node.walkIds((item) => ids.add(item.value));
  node.walkTags((item) => tags.add(item.value.toLowerCase()));
  node.walkAttributes((item) => {
    if (item.attribute) {
      attributes.add(item.attribute);
    }
  });

  const classList = [...classes];
  const idList = [...ids];
  return {
    attributes: [...attributes],
    classes: classList,
    ids: idList,
    owned:
      classList.some((name) => name.startsWith("atv")) ||
      idList.some((name) => name.startsWith("atv")),
    selector: node.toString().trim(),
    tags: [...tags],
  };
};

const splitSelectorBranches = (selector) => {
  const branches = [];
  selectorParser((root) => {
    root.each((node) => {
      branches.push(parseSelectorNode(node));
    });
  }).processSync(selector);
  return branches;
};

export { splitSelectorBranches };
