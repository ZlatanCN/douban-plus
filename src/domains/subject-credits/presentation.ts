type NameHierarchy = {
  original: string | null;
  primary: string;
};

type CreditPresentation = {
  character: NameHierarchy | null;
  detail: string | null;
  role: NameHierarchy;
  title: string;
};

const chineseLabel = (label: string): string => {
  const latinIndex = label.search(/\p{Script=Latin}/u);

  if (latinIndex < 0) {
    return label;
  }

  return label.slice(0, latinIndex).trim() || label;
};

const nameHierarchy = (name: string): NameHierarchy => {
  const parts = name.match(
    /^(?<primary>.*[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}].*?)\s*(?<original>\p{Script=Latin}.*)$/u
  )?.groups;
  return parts?.primary && parts.original
    ? { original: parts.original.trim(), primary: parts.primary.trim() }
    : { original: null, primary: name };
};

const creditPresentation = (
  credit: string | null
): CreditPresentation | null => {
  if (!credit) {
    return null;
  }

  const parentheticalDetail = credit.match(/\s*\((?<detail>[^)]+)\)\s*$/u);
  const roleLabel = parentheticalDetail
    ? credit.slice(0, parentheticalDetail.index).trim()
    : credit;
  const detail = parentheticalDetail?.groups?.detail ?? null;
  const characterName = detail?.match(/^饰\s+(?<name>.+)$/u)?.groups?.name;

  return {
    character: characterName ? nameHierarchy(characterName) : null,
    detail,
    role: nameHierarchy(characterName ?? detail ?? roleLabel),
    title: chineseLabel(roleLabel),
  };
};

export { chineseLabel, creditPresentation, nameHierarchy };
