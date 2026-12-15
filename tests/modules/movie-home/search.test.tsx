import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { movieHomePage } from "@/modules/movie-home";
import { stickyNavPreference } from "@/shared/runtime/sticky-nav-preference";
import { gmGetResponse } from "@/shared/utils/request";

import { createTestDoc } from "../../helpers/doc";

vi.mock(import("@/shared/utils/request"), async (importOriginal) => ({
  ...(await importOriginal()),
  gmGetResponse: vi.fn<typeof gmGetResponse>(),
}));

const movieHomeFixture = readFileSync(
  path.resolve(process.cwd(), "tests/fixtures/movie-home.html"),
  "utf-8"
);
const queryInput = (doc: Document): HTMLInputElement => {
  const input = doc.querySelector<HTMLInputElement>("#atv-global-search-query");
  if (!input) {
    throw new Error("Expected the movie-home search input.");
  }
  return input;
};

const typeQuery = async (input: HTMLInputElement, value: string) => {
  const search = input.closest<HTMLElement>(".atv-stickynav-search");
  if (search?.dataset.state !== "open") {
    search?.querySelector<HTMLButtonElement>(".atv-search-trigger")?.click();
  }
  input.value = value;
  input.dispatchEvent(new InputEvent("input", { bubbles: true }));
  await Promise.resolve();
};

const finishSuggestions = async (doc: Document): Promise<void> => {
  await vi.advanceTimersByTimeAsync(250);
  await vi.waitFor(
    () => {
      const panel = doc.querySelector<HTMLElement>(
        ".atv-global-search-suggestions"
      );
      expect(panel).not.toBeNull();
      expect(panel?.getAttribute("aria-busy")).not.toBe("true");
    },
    { interval: 5, timeout: 3000 }
  );
};

const pressKey = async (
  target: EventTarget,
  key: string,
  options: KeyboardEventInit = {}
): Promise<KeyboardEvent> => {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    key,
    ...options,
  });
  if (options.isComposing) {
    Object.defineProperty(event, "isComposing", { value: true });
  }
  target.dispatchEvent(event);
  await Promise.resolve();
  return event;
};

const suggestionResponse = [
  {
    episode: "",
    id: "26967871",
    img: "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2931581706.jpg",
    sub_title: "Silent Friend",
    title: "寂静的朋友",
    type: "movie",
    url: "https://movie.douban.com/subject/26967871/?suggest=%E6%A2%81%E6%9C%9D%E4%BC%9F",
    year: "2025",
  },
  {
    id: "1115918",
    img: "https://img2.doubanio.com/view/personage/m/public/b896568be8b524ede111bedc47c8211e.jpg",
    sub_title: "Tony Leung Chiu Wai",
    title: "梁朝伟",
    type: "celebrity",
    url: "https://movie.douban.com/celebrity/1115918/?suggest=%E6%A2%81%E6%9C%9D%E4%BC%9F",
  },
] as const;

const sameTitleSuggestionResponse = [
  {
    id: "26967871",
    sub_title: "Same Title",
    title: "同名候选",
    type: "movie",
    url: "https://movie.douban.com/subject/26967871/",
    year: "2025",
  },
  {
    id: "1115918",
    sub_title: "Performer Name",
    title: "同名候选",
    type: "celebrity",
    url: "https://movie.douban.com/celebrity/1115918/",
  },
] as const;

describe("movie homepage search", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("opens the single shared dialog from the masthead", async () => {
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);
    const trigger = doc.querySelector<HTMLButtonElement>(
      '.atv-movie-home-header [aria-controls="atv-global-search-dialog"]'
    );
    expect(trigger).not.toBeNull();
    trigger?.click();
    await vi.waitFor(() => expect(doc.activeElement).toBe(queryInput(doc)));
    expect(doc.querySelectorAll("#atv-global-search-dialog")).toHaveLength(1);
    await pressKey(queryInput(doc), "Escape");
    cleanup();
  });

  it("places search in sticky navigation and focuses it with slash", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);
    await Promise.resolve();
    const view = doc.defaultView;
    if (!view) {
      throw new Error("Expected a browser view.");
    }

    const stickyNav = doc.querySelector(".atv-movie-home-sticky-nav");
    const search = stickyNav?.querySelector(".atv-stickynav-search");
    const tools = stickyNav?.querySelector(".atv-stickynav-tools");
    const sectionLinks = stickyNav?.querySelector(".atv-stickynav-jumps");

    expect({
      inputInStickyNav: stickyNav?.contains(queryInput(doc)),
      toolsAfterSectionLinks: sectionLinks?.nextElementSibling === tools,
      searchBeforeAccount:
        tools?.firstElementChild === search &&
        search?.nextElementSibling?.matches(".atv-account-trigger"),
    }).toStrictEqual({
      inputInStickyNav: true,
      toolsAfterSectionLinks: true,
      searchBeforeAccount: true,
    });
    expect(stickyNav?.hasAttribute("inert")).toBeTruthy();
    await pressKey(view, "/");
    await vi.waitFor(() => expect(doc.activeElement).toBe(queryInput(doc)));
    expect(stickyNav?.hasAttribute("inert")).toBeFalsy();

    await pressKey(queryInput(doc), "Escape");
    expect(stickyNav?.hasAttribute("inert")).toBeTruthy();

    const editable = doc.createElement("input");
    doc.body.append(editable);
    editable.focus();
    await pressKey(editable, "/");

    expect(doc.activeElement).toBe(editable);
    cleanup();
  });

  it("keeps popup focus when auto visibility is selected just after slash", async () => {
    await stickyNavPreference.setMode("always");
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    try {
      movieHomePage.mount(doc);
      const view = doc.defaultView;
      if (!view) {
        throw new Error("Expected a browser view.");
      }
      const nav = doc.querySelector(".atv-movie-home-sticky-nav");
      await vi.waitFor(() =>
        expect(nav?.classList.contains("is-scrolling")).toBeTruthy()
      );
      const input = queryInput(doc);
      await pressKey(view, "/");
      expect(doc.activeElement).toBe(input);

      await stickyNavPreference.setMode("auto");

      expect(doc.activeElement).toBe(input);
      expect(nav?.hasAttribute("inert")).toBeFalsy();
      await pressKey(input, "Escape");
      expect(nav?.hasAttribute("inert")).toBeTruthy();
    } finally {
      cleanup();
      await stickyNavPreference.setMode("auto");
    }
  });

  it("renders verified subject and person candidates with distinguishing identity", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json(suggestionResponse));
    vi.stubGlobal("fetch", fetchMock);
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);

    await typeQuery(queryInput(doc), "梁朝伟");
    await finishSuggestions(doc);

    const options = [
      ...doc.querySelectorAll<HTMLElement>(".atv-global-search-option"),
    ];
    expect(
      options.map((option) => ({
        image: option.querySelector("img")?.getAttribute("src"),
        original: option.querySelector(".atv-global-search-original")
          ?.textContent,
        title: option.querySelector(".atv-global-search-title")?.textContent,
        type: option.querySelector(".atv-global-search-kind")?.textContent,
        year: option.querySelector(".atv-global-search-year")?.textContent,
      }))
    ).toStrictEqual([
      {
        image:
          "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2931581706.jpg",
        original: "Silent Friend",
        title: "寂静的朋友",
        type: "影视",
        year: "2025",
      },
      {
        image:
          "https://img2.doubanio.com/view/personage/m/public/b896568be8b524ede111bedc47c8211e.jpg",
        original: "Tony Leung Chiu Wai",
        title: "梁朝伟",
        type: "影人",
        year: undefined,
      },
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      `/j/subject_suggest?q=${encodeURIComponent("梁朝伟")}`,
      { signal: expect.any(AbortSignal) }
    );
    cleanup();
  });

  it("distinguishes same-title subjects and people and opens each destination", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json(sameTitleSuggestionResponse))
    );
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);
    const view = doc.defaultView;
    if (!view) {
      throw new Error("Expected a browser view.");
    }
    const assign = vi.spyOn(view.location, "assign").mockReturnValue();

    await typeQuery(queryInput(doc), "同名候选");
    await finishSuggestions(doc);

    const options = [
      ...doc.querySelectorAll<HTMLButtonElement>(".atv-global-search-option"),
    ];
    expect(
      options.map((option) => ({
        id: option.id,
        original: option.querySelector(".atv-global-search-original")
          ?.textContent,
        title: option.querySelector(".atv-global-search-title")?.textContent,
        type: option.querySelector(".atv-global-search-kind")?.textContent,
        year: option.querySelector(".atv-global-search-year")?.textContent,
      }))
    ).toStrictEqual([
      {
        id: "atv-search-suggestion-subject-26967871",
        original: "Same Title",
        title: "同名候选",
        type: "影视",
        year: "2025",
      },
      {
        id: "atv-search-suggestion-celebrity-1115918",
        original: "Performer Name",
        title: "同名候选",
        type: "影人",
        year: undefined,
      },
    ]);

    options[0]?.click();
    options[1]?.click();
    await vi.waitFor(() =>
      expect(options[1]?.getAttribute("aria-selected")).toBe("true")
    );
    options[1]?.click();

    expect(assign.mock.calls).toStrictEqual([
      ["https://movie.douban.com/subject/26967871/"],
      ["https://movie.douban.com/celebrity/1115918/"],
    ]);
    cleanup();
  });

  it("keeps the row and stable thumbnail frame when a verified image fails to load", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(Response.json(suggestionResponse))
    );
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);

    await typeQuery(queryInput(doc), "梁朝伟");
    await finishSuggestions(doc);
    const firstOption = doc.querySelector<HTMLElement>(
      ".atv-global-search-option"
    );
    const thumbnail = firstOption?.querySelector("img");
    thumbnail?.dispatchEvent(new Event("error"));
    expect(thumbnail?.src).toContain("https://img1.doubanio.com/");
    thumbnail?.dispatchEvent(new Event("error"));
    await vi.waitFor(
      () => expect(firstOption?.querySelector("img")).toBeNull(),
      { timeout: 3000 }
    );

    expect({
      image: firstOption?.querySelector("img"),
      title: firstOption?.querySelector(".atv-global-search-title")
        ?.textContent,
      thumbnail: Boolean(
        firstOption?.querySelector(".atv-global-search-thumbnail")
      ),
    }).toStrictEqual({
      image: null,
      title: "寂静的朋友",
      thumbnail: true,
    });
    cleanup();
  });

  it("selects the first candidate by default and opens the active item in the current tab", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(Response.json(suggestionResponse))
    );
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);
    const view = doc.defaultView;
    if (!view) {
      throw new Error("Expected a browser view.");
    }
    const assign = vi.spyOn(view.location, "assign").mockReturnValue();
    const input = queryInput(doc);

    await typeQuery(input, "梁朝伟");
    await vi.advanceTimersByTimeAsync(250);
    await vi.waitFor(
      () =>
        expect(doc.querySelectorAll(".atv-global-search-option")).toHaveLength(
          2
        ),
      { interval: 5, timeout: 3000 }
    );
    await vi.waitFor(
      () =>
        expect({
          activeOption: doc.querySelector('[aria-selected="true"]')
            ?.textContent,
          activeDescendant: input.getAttribute("aria-activedescendant"),
        }).toStrictEqual({
          activeOption: expect.stringContaining("寂静的朋友"),
          activeDescendant: "atv-search-suggestion-subject-26967871",
        }),
      { timeout: 3000 }
    );

    const firstOption = doc.querySelector(".atv-global-search-option");
    expect(firstOption?.parentElement?.previousElementSibling).toBeNull();
    const submit = vi.fn<(event: SubmitEvent) => void>((event) =>
      event.preventDefault()
    );
    input.form?.addEventListener("submit", submit);
    input.form
      ?.querySelector<HTMLButtonElement>("button[type='submit']")
      ?.click();
    expect(submit).toHaveBeenCalledOnce();
    expect(assign).not.toHaveBeenCalled();

    await pressKey(input, "ArrowDown");
    expect(input.getAttribute("aria-activedescendant")).toBe(
      "atv-search-suggestion-celebrity-1115918"
    );
    await pressKey(input, "ArrowUp");

    await pressKey(input, "Enter");

    expect(assign).toHaveBeenCalledExactlyOnceWith(
      "https://movie.douban.com/subject/26967871/?suggest=%E6%A2%81%E6%9C%9D%E4%BC%9F"
    );
    cleanup();
  });

  it("lets the input method handle keys during composition", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(Response.json(suggestionResponse))
    );
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);
    const view = doc.defaultView;
    if (!view) {
      throw new Error("Expected a browser view.");
    }
    const assign = vi.spyOn(view.location, "assign").mockReturnValue();
    const form = doc.querySelector<HTMLFormElement>(".atv-global-search");
    const submit = vi.fn<(event: SubmitEvent) => void>((event) =>
      event.preventDefault()
    );
    form?.addEventListener("submit", submit);
    const input = queryInput(doc);

    await typeQuery(input, "梁朝伟");
    await finishSuggestions(doc);
    await pressKey(input, "ArrowDown", { isComposing: true });

    expect(input.getAttribute("aria-activedescendant")).toBe(
      "atv-search-suggestion-subject-26967871"
    );

    await pressKey(input, "Enter", { isComposing: true });

    expect(assign).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
    cleanup();
  });

  it("submits the native complete search in the current tab without an active candidate", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(Response.json([]))
    );
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);
    const form = doc.querySelector<HTMLFormElement>(".atv-global-search");
    const submit = vi.fn<(event: SubmitEvent) => void>((event) =>
      event.preventDefault()
    );
    form?.addEventListener("submit", submit);
    const input = queryInput(doc);

    await typeQuery(input, "无间道");
    await vi.advanceTimersByTimeAsync(250);
    await vi.waitFor(
      () =>
        expect(
          doc.querySelector(".atv-global-search-status")?.textContent
        ).toContain("暂无影视直达条目"),
      { interval: 5, timeout: 3000 }
    );

    await pressKey(input, "Enter");

    expect({
      action: form?.action,
      category:
        form?.querySelector<HTMLInputElement>("input[name='cat']")?.value,
      submits: submit.mock.calls.length,
      target: form?.target,
    }).toStrictEqual({
      action: "https://www.douban.com/search",
      category: undefined,
      submits: 1,
      target: "",
    });
    cleanup();
  });

  it("keeps full search available when suggestions fail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockRejectedValue(new Error("unavailable"))
    );
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);
    const form = doc.querySelector<HTMLFormElement>(".atv-global-search");
    const submit = vi.fn<(event: SubmitEvent) => void>((event) =>
      event.preventDefault()
    );
    form?.addEventListener("submit", submit);
    const input = queryInput(doc);

    await typeQuery(input, "沙丘");
    await finishSuggestions(doc);

    expect(
      doc.querySelector(".atv-global-search-status")?.textContent
    ).toContain("联想暂不可用");
    await pressKey(input, "Enter");

    expect(submit).toHaveBeenCalledOnce();
    cleanup();
  });

  it("keeps native full search submitable while suggestions are loading", async () => {
    const pending = Promise.withResolvers<Response>();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockReturnValue(pending.promise)
    );
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);
    const form = doc.querySelector<HTMLFormElement>(".atv-global-search");
    const submit = vi.fn<(event: SubmitEvent) => void>((event) =>
      event.preventDefault()
    );
    form?.addEventListener("submit", submit);
    const input = queryInput(doc);

    await typeQuery(input, "沙丘");
    expect(
      doc.querySelector(".atv-global-search-list-skeleton")
    ).not.toBeNull();
    expect(doc.querySelector('[role="option"]')).toBeNull();
    await pressKey(input, "Enter");

    expect(submit).toHaveBeenCalledOnce();
    pending.resolve(Response.json([]));
    cleanup();
  });

  it("replaces the selected preview skeleton with details and clears it on failure", async () => {
    const pending =
      Promise.withResolvers<Awaited<ReturnType<typeof gmGetResponse>>>();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(Response.json(suggestionResponse))
    );
    vi.mocked(gmGetResponse)
      .mockReset()
      .mockReturnValueOnce(pending.promise)
      .mockRejectedValueOnce(new Error("unavailable"));
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);
    const input = queryInput(doc);
    const selected = () => doc.querySelector('[aria-selected="true"]');

    await typeQuery(input, "梁朝伟");
    await finishSuggestions(doc);
    await vi.advanceTimersByTimeAsync(150);
    await vi.waitFor(() => expect(gmGetResponse).toHaveBeenCalledOnce(), {
      interval: 5,
    });
    expect(
      selected()?.querySelector(".atv-global-search-skeleton-lines")
    ).not.toBeNull();

    pending.resolve({
      finalUrl: "https://movie.douban.com/subject/26967871/",
      responseText:
        '<strong property="v:average">8.2</strong><p property="v:summary">一段新的故事。</p>',
      status: 200,
    });
    await vi.waitFor(
      () => expect(selected()?.textContent).toContain("一段新的故事。"),
      { interval: 5 }
    );
    expect(
      selected()?.querySelector(".atv-global-search-skeleton-lines")
    ).toBeNull();

    await pressKey(input, "ArrowDown");
    expect(
      selected()?.querySelector(".atv-global-search-skeleton-lines")
    ).not.toBeNull();
    await vi.advanceTimersByTimeAsync(150);
    await vi.waitFor(() => expect(gmGetResponse).toHaveBeenCalledTimes(2), {
      interval: 5,
    });
    await vi.waitFor(
      () =>
        expect(
          selected()?.querySelector(".atv-global-search-skeleton-lines")
        ).toBeNull(),
      { interval: 5 }
    );
    expect(selected()?.textContent).toContain("梁朝伟");
    expect(selected()?.textContent).not.toContain("一段新的故事。");
    cleanup();
  });

  it("shows personage biography without the native section heading", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json([
          {
            id: "27321759",
            title: "赞达亚",
            type: "celebrity",
            url: "https://movie.douban.com/celebrity/27321759/",
          },
        ])
      )
    );
    vi.mocked(gmGetResponse).mockReset().mockResolvedValueOnce({
      finalUrl: "https://www.douban.com/personage/27321759/",
      responseText:
        '<section class="subject-intro"><h2>人物简介 &nbsp;·&nbsp;·&nbsp;·</h2><div class="content"><p>演出经历从舞台开始。</p></div></section>',
      status: 200,
    });
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);
    await typeQuery(queryInput(doc), "赞达亚");
    await vi.advanceTimersByTimeAsync(250);
    await vi.advanceTimersByTimeAsync(150);
    await vi.waitFor(
      () =>
        expect(
          doc.querySelector(".atv-global-search-summary")?.textContent
        ).toBe("演出经历从舞台开始。"),
      { interval: 5 }
    );
    cleanup();
  });

  it("limits the visible candidate rail to five stable rows", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(
        Response.json(
          Array.from({ length: 7 }, (_, index) => ({
            id: String(300 + index),
            title: `候选 ${index + 1}`,
            type: "movie",
            url: `https://movie.douban.com/subject/${300 + index}/`,
            year: "2026",
          }))
        )
      )
    );
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);

    await typeQuery(queryInput(doc), "候选");
    await vi.advanceTimersByTimeAsync(250);
    await vi.waitFor(
      () =>
        expect(doc.querySelectorAll(".atv-global-search-option")).toHaveLength(
          5
        ),
      { interval: 5, timeout: 3000 }
    );
    cleanup();
  });

  it("never lets an older request replace the current query", async () => {
    const older = Promise.withResolvers<Response>();
    const fetchMock = vi.fn<typeof fetch>((input) => {
      const query = new URL(
        String(input),
        "https://movie.douban.com"
      ).searchParams.get("q");
      return query === "旧查询"
        ? older.promise
        : Promise.resolve(
            Response.json([
              {
                id: "35575567",
                img: "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2937594025.jpg",
                subtitle: "Dune: Part Two",
                title: "沙丘2",
                type: "movie",
                url: "https://movie.douban.com/subject/35575567/",
                year: "2024",
              },
            ])
          );
    });
    vi.stubGlobal("fetch", fetchMock);
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);
    const input = queryInput(doc);

    await typeQuery(input, "旧查询");
    await vi.advanceTimersByTimeAsync(250);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce(), {
      interval: 5,
      timeout: 3000,
    });

    await typeQuery(input, "新查询");
    await finishSuggestions(doc);
    await vi.waitFor(() => {
      expect(doc.body.textContent).toContain("沙丘2");
    });

    older.resolve(
      Response.json([
        {
          id: "1291841",
          title: "过期的教父",
          type: "movie",
          url: "https://movie.douban.com/subject/1291841/",
        },
      ])
    );
    await Promise.resolve();
    await Promise.resolve();

    expect(doc.body.textContent).not.toContain("过期的教父");
    expect(doc.body.textContent).toContain("沙丘2");
    cleanup();
  });

  it("dismisses suggestions on Escape and closes the search on backdrop click", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(Response.json(suggestionResponse))
    );
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);
    const input = queryInput(doc);

    await typeQuery(input, "梁朝伟");
    await finishSuggestions(doc);
    input.focus();
    await pressKey(input, "Escape");

    expect({
      activeElement: doc.activeElement,
      panel: doc.querySelector(".atv-global-search-suggestions"),
      query: input.value,
    }).toStrictEqual({
      activeElement: input,
      panel: null,
      query: "梁朝伟",
    });

    await typeQuery(input, "梁朝伟");
    await finishSuggestions(doc);
    const dialog = doc.querySelector<HTMLDialogElement>(
      "#atv-global-search-dialog"
    );
    dialog?.click();
    await vi.waitFor(() => expect(dialog?.open).toBeFalsy());
    expect(doc.querySelector(".atv-global-search-suggestions")).toBeNull();
    doc.querySelector<HTMLButtonElement>(".atv-search-trigger")?.click();
    await vi.waitFor(() => expect(input.value).toBe(""));
    cleanup();
  });
});
