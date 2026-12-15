import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { movieHomePage } from "@/modules/movie-home";
import * as loginSession from "@/shared/components/login-modal/login-session";
import * as profiles from "@/shared/runtime/account-profile";
import { stickyNavPreference } from "@/shared/runtime/sticky-nav-preference";
import * as request from "@/shared/utils/request";

import { createTestDoc, mockCookie } from "../../helpers/doc";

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

  it("shares one login and one avatar lookup between both auto navigation tools", async () => {
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    vi.spyOn(request, "getCk").mockReturnValue("");
    vi.spyOn(stickyNavPreference, "getMode").mockReturnValue("auto");
    const lookup = vi
      .spyOn(profiles, "resolveAccountProfile")
      .mockResolvedValue({
        href: "https://www.douban.com/people/me/",
        name: "Me",
        avatarUrl: "https://example.org/me.jpg",
      });
    const ready = Promise.withResolvers<() => void>();
    vi.spyOn(loginSession, "watchLoginSession").mockImplementation(
      (_doc, onAuthenticated) => {
        ready.resolve(onAuthenticated);
        return () => {};
      }
    );
    try {
      movieHomePage.mount(doc);
      const trigger = () =>
        doc.querySelector<HTMLButtonElement>(
          ".atv-movie-home-tools button.atv-account-trigger"
        );
      expect(doc.querySelectorAll("button.atv-account-trigger")).toHaveLength(
        2
      );
      expect(doc.querySelector(".atv-movie-home-login")).toBeNull();
      trigger()?.click();
      const authenticate = await ready.promise;
      expect(doc.querySelectorAll("#atv-login-modal")).toHaveLength(1);
      authenticate();
      await vi.waitFor(() =>
        expect(
          doc.querySelectorAll(
            'a.atv-account-trigger[href="https://www.douban.com/people/me/"]'
          )
        ).toHaveLength(2)
      );
      expect(lookup).toHaveBeenCalledOnce();
    } finally {
      cleanup();
    }
  });

  it("keeps both tools only in StickyNav in always mode", () => {
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    vi.spyOn(stickyNavPreference, "getMode").mockReturnValue("always");
    try {
      movieHomePage.mount(doc);
      expect(
        doc.querySelector(".atv-movie-home-tools")?.childElementCount
      ).toBe(0);
      expect(
        doc.querySelectorAll(
          ".atv-stickynav-tools .atv-search-trigger, .atv-stickynav-tools .atv-account-trigger"
        )
      ).toHaveLength(2);
    } finally {
      cleanup();
    }
  });

  it("shows a native author rating on the home card and in its review reader", async () => {
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    const rating = doc.createElement("span");
    rating.className = "allstar40";
    doc.querySelector("#reviews .review-meta")?.append(rating);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response('<div class="review-content">影评正文</div>')
    );
    const filledStars = (selector: string) =>
      doc.querySelectorAll(`${selector} svg path:not([fill-opacity])`).length;
    try {
      movieHomePage.mount(doc);
      expect({
        ratedCards: doc.querySelectorAll(".atv-movie-home-review-stars").length,
        stars: filledStars(".atv-movie-home-review-stars"),
      }).toStrictEqual({ ratedCards: 1, stars: 4 });
      doc
        .querySelector<HTMLButtonElement>(".atv-movie-home-review-title")
        ?.click();
      await vi.waitFor(() =>
        expect(filledStars(".atv-review-modal-stars")).toBe(4)
      );
    } finally {
      cleanup();
    }
  });

  it.each([true, false])(
    "reconciles a home review vote (initially logged in: %s)",
    async (loggedIn) => {
      const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
      const restoreCookie = mockCookie(document, loggedIn ? "ck=fixture" : "");
      const session = vi
        .spyOn(request, "getCk")
        .mockReturnValue(loggedIn ? "fixture" : "");
      const loginReady = Promise.withResolvers<() => void>();
      vi.spyOn(loginSession, "watchLoginSession").mockImplementation(
        (_doc, onAuthenticated) => {
          loginReady.resolve(onAuthenticated);
          return () => {};
        }
      );
      const pending = Promise.withResolvers<string>();
      const post = vi.spyOn(request, "gmPost").mockReturnValue(pending.promise);
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(`
        <div class="review-content">完整影评正文</div>
        <div class="main-panel-useful" data-rid="17914142">
          <button class="useful_count disabled">有用 126</button>
          <button class="useless_count">没用 2</button>
        </div>
      `)
      );
      const vote = (direction: "up" | "down") =>
        doc.querySelector<HTMLButtonElement>(
          `.atv-review-comment-votes .atv-vote-btn.${direction}`
        );
      try {
        movieHomePage.mount(doc);
        doc
          .querySelector<HTMLButtonElement>(".atv-movie-home-review-title")
          ?.click();
        await vi.waitFor(() =>
          expect(doc.querySelector(".atv-reader-toggle")).not.toBeNull()
        );
        doc.querySelector<HTMLButtonElement>(".atv-reader-toggle")?.click();
        await vi.waitFor(() =>
          expect({
            selected: vote("up")?.getAttribute("aria-pressed"),
            useful: vote("up")?.textContent,
            useless: vote("down")?.textContent,
          }).toStrictEqual({ selected: "true", useful: "126", useless: "2" })
        );
        vote("down")?.click();
        await vi.waitFor(() =>
          expect({
            open: Boolean(doc.querySelector("#atv-login-modal")),
            writes: post.mock.calls.length,
          }).toStrictEqual(
            loggedIn ? { open: false, writes: 1 } : { open: true, writes: 0 }
          )
        );
        if (!loggedIn) {
          const completeLogin = await loginReady.promise;
          session.mockReturnValue("fixture");
          completeLogin();
        }
        await vi.waitFor(() => expect(vote("down")?.textContent).toBe("3"));
        expect(post).toHaveBeenCalledExactlyOnceWith(
          "https://movie.douban.com/j/review/17914142/useless",
          "ck=fixture",
          "https://movie.douban.com/subject/36847425/",
          { "x-csrf-token": "fixture ck" }
        );
        pending.resolve(
          JSON.stringify({ r: 0, useful_count: 125, useless_count: 3 })
        );
        await vi.waitFor(() =>
          expect({
            selected: vote("down")?.getAttribute("aria-pressed"),
            useful: vote("up")?.textContent,
          }).toStrictEqual({ selected: "true", useful: "125" })
        );
      } finally {
        cleanup();
        restoreCookie();
      }
    }
  );

  it.each([".atv-movie-home-review-title", ".atv-movie-home-review-open"])(
    "opens the shared review reader and comment login from %s",
    async (selector) => {
      const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
      const restoreCookie = mockCookie(document, "");
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        new Response(`
          <div class="main">
            <a class="avatar author-avatar"><img src="https://img2.doubanio.com/icon/u123-1.webp"></a>
            <div class="review-content">完整影评正文</div>
            <div class="comment-item"><div class="author-avatar"><img src="https://img2.doubanio.com/icon/up456-1.jpg"></div></div>
          </div>
        `)
      );
      try {
        movieHomePage.mount(doc);
        doc.querySelector<HTMLButtonElement>(selector)?.click();
        await vi.waitFor(() =>
          expect(
            doc.querySelector(".atv-reader-article")?.textContent
          ).toContain("完整影评正文")
        );
        const comments = doc.querySelector('[aria-label="影评评论列表"]');
        expect(comments?.closest("[inert]")?.id).toBe(
          "atv-review-modal-comments"
        );
        expect(
          doc.querySelector(".atv-review-modal-avatar img")?.getAttribute("src")
        ).toBe("https://img2.doubanio.com/icon/u123-1.webp");
        doc.querySelector<HTMLButtonElement>(".atv-reader-toggle")?.click();
        doc
          .querySelector<HTMLButtonElement>(".atv-photo-comment-login button")
          ?.click();
        await vi.waitFor(() =>
          expect(doc.querySelector("#atv-login-modal-title")?.textContent).toBe(
            "登录豆瓣"
          )
        );
      } finally {
        cleanup();
        restoreCookie();
      }
    }
  );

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

  it("starts at native group one when the carousel has loop copies", async () => {
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    try {
      const list = doc.querySelector("#screening .ui-slide-content");
      const first = list?.querySelector<HTMLElement>(":scope > li:first-child");
      const last = list?.querySelector<HTMLElement>(":scope > li:last-child");
      if (!list || !first || !last) {
        throw new Error("Expected hot movies in the homepage fixture");
      }
      first.dataset.dstatAreaid = "70_1.0";
      last.dataset.dstatAreaid = "70_2.0";
      const placeholder = doc.createElement("li");
      placeholder.className = "ui-slide-item";
      list.prepend(last.cloneNode(true), placeholder);
      list.append(first.cloneNode(true));

      movieHomePage.mount(doc);
      expect(movieTitles(doc).slice(0, 2)).toStrictEqual([
        "饥饿游戏：收获日出 The Hunger Games: Sunrise on the Reaping",
        "珠穆朗玛：云中彼岸 Everest: The Other Side",
      ]);
      doc
        .querySelector<HTMLButtonElement>(
          ".atv-movie-home-hot-pagination .atv-movie-home-next"
        )
        ?.click();
      await vi.waitFor(() =>
        expect(movieTitles(doc)).toStrictEqual(["末组作品"])
      );
    } finally {
      cleanup();
    }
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
      "#atv-douban-root .atv-global-search"
    );
    const query = form?.querySelector<HTMLInputElement>("input[name='q']");
    const category = form?.querySelector<HTMLInputElement>("input[name='cat']");

    expect({
      action: form?.action,
      category: category?.value,
      method: form?.method,
      queryType: query?.type,
      target: form?.target,
    }).toStrictEqual({
      action: "https://www.douban.com/search",
      category: undefined,
      method: "get",
      queryType: "search",
      target: "",
    });

    cleanup();
  });
});
