const movieHomePageStateKey = "atvMovieHomePage";

const isHistoryStateRecord = (
  state: unknown
): state is Record<string, unknown> =>
  typeof state === "object" && state !== null && !Array.isArray(state);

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
  const state: unknown = history.state;
  const existingState = isHistoryStateRecord(state) ? state : {};
  history.replaceState({ ...existingState, [movieHomePageStateKey]: page }, "");
};

export { getMovieHomePage, storeMovieHomePage };
