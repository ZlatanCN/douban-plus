type PageLocation = Pick<Location, "hostname" | "pathname">;

type PageMount = {
  matches: (location: PageLocation) => boolean;
  mount: (doc: Document) => void | Promise<void>;
};

const findMatchingPage = (
  pages: readonly PageMount[],
  location: PageLocation = window.location
): PageMount | undefined => pages.find(({ matches }) => matches(location));

export { findMatchingPage };
export type { PageLocation, PageMount };
