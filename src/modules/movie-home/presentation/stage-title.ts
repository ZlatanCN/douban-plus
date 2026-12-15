type MovieTitleParts = {
  originalTitle: string | null;
  title: string;
};

const cjkCharacters = (value: string): string[] =>
  [...value].filter((character) => /\p{Script=Han}/u.test(character));

const hasCjkAlias = (title: string, alias: string): boolean => {
  const titleCharacters = new Set(cjkCharacters(title));
  const aliasCharacters = new Set(cjkCharacters(alias));
  const comparisonLength = Math.min(titleCharacters.size, aliasCharacters.size);
  if (comparisonLength < 3) {
    return false;
  }

  const sharedCharacters = [...aliasCharacters].filter((character) =>
    titleCharacters.has(character)
  );
  return sharedCharacters.length / comparisonLength >= 0.65;
};

const splitMovieTitle = (value: string): MovieTitleParts => {
  const normalized = value
    .trim()
    .replaceAll(/\s+/gu, " ")
    .replace(/^电影\s+/u, "");
  const match = normalized.match(/^(?<title>.+?)\s+(?<originalTitle>.+)$/u);
  const title = match?.groups?.title;
  const originalTitle = match?.groups?.originalTitle;
  if (!(title && originalTitle)) {
    return { originalTitle: null, title: normalized };
  }

  const hasOriginalScript =
    /[\p{Script=Latin}\p{Script=Arabic}]/u.test(originalTitle) &&
    !/\p{Script=Han}/u.test(originalTitle);
  return hasOriginalScript || hasCjkAlias(title, originalTitle)
    ? { originalTitle, title }
    : { originalTitle: null, title: normalized };
};

export { splitMovieTitle };
