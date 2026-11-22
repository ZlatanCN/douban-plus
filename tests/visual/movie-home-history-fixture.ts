import type { Page } from "playwright";

const HOME_URL = "https://movie.douban.com/";
const PREVIOUS_URL = "https://movie.douban.com/subject/previous/";
const SEARCH_ORIGIN = "https://search.douban.com";
const STATIC_IMAGE =
  "iVBORw0KGgoAAAANSUhEUgAAAAIAAAADCAIAAAA2iEnWAAAADUlEQVR42mNk+M9QDwADhgGAWJr9awAAAABJRU5ErkJggg==";

const movieHomeHistoryHtmlPage = (title: string, body: string): string =>
  `<!doctype html><html lang="zh-CN"><head><title>${title}</title></head><body>${body}</body></html>`;

const addMoviesForThirdPage = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const content = document.querySelector(".ui-slide-content");
    const source = content?.querySelector<HTMLElement>(
      ".ui-slide-item[data-title]"
    );
    if (!content || !source) {
      throw new Error("The homepage fixture needs one native hot-movie item.");
    }
    for (let index = 0; index < 6; index += 1) {
      const clone = source.cloneNode(true);
      if (!(clone instanceof HTMLElement)) {
        continue;
      }
      const title = `History fixture movie ${index}`;
      const subjectId = index === 0 ? "1292052" : `800000${index}`;
      clone.dataset.title = title;
      const titleLink = clone.querySelector<HTMLAnchorElement>(".title a");
      if (titleLink) {
        titleLink.textContent = title;
        titleLink.href = `https://movie.douban.com/subject/${subjectId}/`;
      }
      content.append(clone);
    }
  });
};

const movieHomePageCount = async (page: Page): Promise<string> => {
  const count = await page.locator(".atv-movie-home-page-count").textContent();
  return count?.trim() ?? "";
};

const injectHomepageUserscript = async (
  page: Page,
  userscript: string
): Promise<void> => {
  if (await page.locator("#atv-douban-root .atv-movie-home").count()) {
    return;
  }
  await addMoviesForThirdPage(page);
  await page.addScriptTag({ content: userscript });
  await page.waitForSelector("#atv-douban-root .atv-movie-home");
};

export {
  HOME_URL,
  PREVIOUS_URL,
  SEARCH_ORIGIN,
  STATIC_IMAGE,
  addMoviesForThirdPage,
  injectHomepageUserscript,
  movieHomeHistoryHtmlPage,
  movieHomePageCount,
};
