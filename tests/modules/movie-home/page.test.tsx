import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { movieHomePage } from "@/modules/movie-home";

import { createTestDoc } from "../../helpers/doc";

const movieHomeFixture = readFileSync(
  path.resolve(process.cwd(), "tests/fixtures/movie-home.html"),
  "utf-8"
);

const movieTitles = (doc: Document): string[] =>
  [
    ...doc.querySelectorAll<HTMLAnchorElement>(
      "#atv-movie-home-now-playing .atv-movie-home-movie-title a"
    ),
  ].map((link) => link.textContent ?? "");

describe("movie homepage interactions", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.history.replaceState(null, "");
    document.body.innerHTML = "";
  });

  it("stores the selected page in the current entry and restores it after remount", async () => {
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    window.history.replaceState({ atvMovieHomePage: 1, retained: true }, "");
    const currentUrl = window.location.href;
    const historyLength = window.history.length;
    const replaceState = vi.spyOn(window.history, "replaceState");
    const pushState = vi.spyOn(window.history, "pushState");

    movieHomePage.mount(doc);

    const next = doc.querySelector<HTMLButtonElement>(".atv-movie-home-next");
    expect({
      count: doc.querySelector(".atv-movie-home-page-count")?.textContent,
      movieCount: movieTitles(doc).length,
    }).toStrictEqual({ count: "1 / 2", movieCount: 5 });

    next?.focus();
    next?.click();
    await vi.waitFor(() =>
      expect(doc.querySelector(".atv-movie-home-page-count")?.textContent).toBe(
        "2 / 2"
      )
    );

    expect({
      activeIsNext: doc.activeElement === next,
      historyState: window.history.state,
      historyLength: window.history.length,
      historyUrl: window.location.href,
      historyWrites: replaceState.mock.calls.length,
      pushedEntries: pushState.mock.calls.length,
      movies: movieTitles(doc),
    }).toStrictEqual({
      activeIsNext: true,
      historyState: { atvMovieHomePage: 2, retained: true },
      historyLength,
      historyUrl: currentUrl,
      historyWrites: 1,
      pushedEntries: 0,
      movies: ["末组作品"],
    });

    cleanup();

    const remounted = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(remounted.doc);

    expect({
      count: remounted.doc.querySelector(".atv-movie-home-page-count")
        ?.textContent,
      movies: movieTitles(remounted.doc),
    }).toStrictEqual({
      count: "2 / 2",
      movies: ["末组作品"],
    });

    remounted.cleanup();
  });

  it("keeps hot movies in one poster grid and preserves native order", () => {
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");

    movieHomePage.mount(doc);

    expect({
      movies: movieTitles(doc),
      posterCards: doc.querySelectorAll(
        ".atv-movie-home-grid > .atv-movie-home-movie"
      ).length,
      nestedBackdrop: doc.querySelector(".atv-movie-home-movie-backdrop"),
    }).toStrictEqual({
      movies: [
        "饥饿游戏：收获日出 The Hunger Games: Sunrise on the Reaping",
        "珠穆朗玛：云中彼岸 Everest: The Other Side",
        "试探",
        "没有海报的作品",
        "一个很长很长很长很长很长很长很长很长很长很长的片名",
      ],
      posterCards: 5,
      nestedBackdrop: null,
    });

    cleanup();
  });

  it("preserves structured history state that is not a plain object", async () => {
    const originalState = new Map([["source", "douban"]]);
    window.history.replaceState(originalState, "");
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");

    movieHomePage.mount(doc);
    doc.querySelector<HTMLButtonElement>(".atv-movie-home-next")?.click();

    await vi.waitFor(() => {
      expect(doc.querySelector(".atv-movie-home-page-count")?.textContent).toBe(
        "2 / 2"
      );
    });

    const historyState = window.history.state as Record<string, unknown>;
    const preservedState = historyState.__atvMovieHomeOriginalHistoryState as {
      value: unknown;
      version: string;
    };
    expect(historyState.atvMovieHomePage).toBe(2);
    expect(preservedState.version).toBe("movie-home-history-state");
    expect(preservedState.value).toBeInstanceOf(Map);
    expect((preservedState.value as Map<string, string>).get("source")).toBe(
      "douban"
    );

    cleanup();
  });

  it("clamps a restored page to the last page when the hot-movie list shrinks", () => {
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    window.history.replaceState(
      { atvMovieHomePage: 2, retained: "preserved" },
      ""
    );
    const movies = [
      ...doc.querySelectorAll<HTMLElement>(".screening-bd .ui-slide-item"),
    ];
    for (const movie of movies.slice(4)) {
      movie.remove();
    }

    movieHomePage.mount(doc);

    expect({
      count: doc.querySelector(".atv-movie-home-page-count")?.textContent,
      movies: movieTitles(doc),
    }).toStrictEqual({
      count: "1 / 1",
      movies: [
        "饥饿游戏：收获日出 The Hunger Games: Sunrise on the Reaping",
        "珠穆朗玛：云中彼岸 Everest: The Other Side",
        "试探",
        "没有海报的作品",
      ],
    });

    cleanup();
  });

  it("restores the seeded page when the homepage mounts", () => {
    window.history.replaceState({ atvMovieHomePage: 2, retained: true }, "");
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");

    movieHomePage.mount(doc);

    expect({
      count: doc.querySelector(".atv-movie-home-page-count")?.textContent,
      historyState: window.history.state,
      movies: movieTitles(doc),
    }).toStrictEqual({
      count: "2 / 2",
      historyState: { atvMovieHomePage: 2, retained: true },
      movies: ["末组作品"],
    });

    cleanup();
  });

  it("starts a fresh homepage history entry at page one", () => {
    window.history.replaceState({ atvMovieHomePage: 2 }, "");
    window.history.pushState(
      { retained: "fresh entry" },
      "",
      window.location.href
    );
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");

    movieHomePage.mount(doc);

    expect({
      count: doc.querySelector(".atv-movie-home-page-count")?.textContent,
      historyState: window.history.state,
      movies: movieTitles(doc),
    }).toStrictEqual({
      count: "1 / 2",
      historyState: { retained: "fresh entry" },
      movies: [
        "饥饿游戏：收获日出 The Hunger Games: Sunrise on the Reaping",
        "珠穆朗玛：云中彼岸 Everest: The Other Side",
        "试探",
        "没有海报的作品",
        "一个很长很长很长很长很长很长很长很长很长很长的片名",
      ],
    });

    cleanup();
  });

  it("submits the native complete search in the current tab", () => {
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");

    movieHomePage.mount(doc);

    const form = doc.querySelector<HTMLFormElement>(
      "#atv-douban-root .atv-movie-home-search"
    );
    const query = form?.querySelector<HTMLInputElement>(
      "input[name='search_text']"
    );
    const category = form?.querySelector<HTMLInputElement>("input[name='cat']");

    expect({
      action: form?.action,
      category: category?.value,
      method: form?.method,
      queryType: query?.type,
      target: form?.target,
    }).toStrictEqual({
      action: "https://search.douban.com/movie/subject_search",
      category: "1002",
      method: "get",
      queryType: "search",
      target: "",
    });

    cleanup();
  });
});
