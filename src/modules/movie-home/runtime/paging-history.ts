const movieHomePageStateKey = "atvMovieHomePage";
const originalHistoryStateKey = "__atvMovieHomeOriginalHistoryState";

const isHistoryStateRecord = (
  state: unknown
): state is Record<string, unknown> =>
  typeof state === "object" && state !== null && !Array.isArray(state);

const isPlainHistoryStateRecord = (
  state: unknown
): state is Record<string, unknown> => {
  if (!isHistoryStateRecord(state)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(state);
  return prototype === null || Object.getPrototypeOf(prototype) === null;
};

const originalHistoryStateOf = (state: unknown): unknown => {
  if (!isPlainHistoryStateRecord(state)) {
    return state;
  }

  const preserved = state[originalHistoryStateKey];
  return isPlainHistoryStateRecord(preserved) &&
    preserved.version === "movie-home-history-state" &&
    Object.hasOwn(preserved, "value")
    ? preserved.value
    : state;
};

const getMovieHomePage = (
  history: History,
  clampPage: (page: number) => number
): number => {
  const state: unknown = history.state;
  const page = isHistoryStateRecord(state)
    ? state[movieHomePageStateKey]
    : undefined;
  return clampPage(typeof page === "number" ? page : 1);
};

const storeMovieHomePage = (history: History, page: number): void => {
  const originalState = originalHistoryStateOf(history.state);
  const nextState = isPlainHistoryStateRecord(originalState)
    ? { ...originalState }
    : {};
  nextState[movieHomePageStateKey] = page;
  if (originalState !== null && !isPlainHistoryStateRecord(originalState)) {
    nextState[originalHistoryStateKey] = {
      value: originalState,
      version: "movie-home-history-state",
    };
  }
  history.replaceState(nextState, "");
};

export { getMovieHomePage, storeMovieHomePage };
