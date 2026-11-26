import { readFileSync } from "node:fs";
import path from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { movieHomePage } from "@/modules/movie-home";

import { createTestDoc } from "../../helpers/doc";

const movieHomeFixture = readFileSync(
  path.resolve(process.cwd(), "tests/fixtures/movie-home.html"),
  "utf-8"
);
const queryInput = (doc: Document): HTMLInputElement => {
  const input = doc.querySelector<HTMLInputElement>("#atv-movie-home-query");
  if (!input) {
    throw new Error("Expected the movie-home search input.");
  }
  return input;
};

const typeQuery = async (input: HTMLInputElement, value: string) => {
  const stickyNav = input.closest<HTMLElement>(".atv-stickynav");
  stickyNav?.removeAttribute("inert");
  stickyNav?.classList.add("is-visible");
  const switcher = input.closest<HTMLElement>(".atv-subject-switcher");
  if (switcher?.dataset.state !== "open") {
    stickyNav?.querySelector<HTMLButtonElement>(".atv-search-trigger")?.click();
  }
  input.value = value;
  input.dispatchEvent(new InputEvent("input", { bubbles: true }));
  await Promise.resolve();
};

const finishSuggestions = async (doc: Document): Promise<void> => {
  await vi.waitFor(
    () => {
      const panel = doc.querySelector<HTMLElement>(
        ".atv-movie-home-search-suggestions"
      );
      expect(panel).not.toBeNull();
      expect(panel?.getAttribute("aria-busy")).not.toBe("true");
    },
    { timeout: 3000 }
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
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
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
    const search = stickyNav?.querySelector(".atv-movie-home-sticky-search");
    const sectionLinks = stickyNav?.querySelector(".atv-stickynav-jumps");

    expect({
      inputInStickyNav: stickyNav?.contains(queryInput(doc)),
      searchBeforeSectionLinks: search?.nextElementSibling === sectionLinks,
    }).toStrictEqual({
      inputInStickyNav: true,
      searchBeforeSectionLinks: true,
    });
    stickyNav?.removeAttribute("inert");
    stickyNav?.classList.add("is-visible");
    await vi.waitFor(() => {
      view.dispatchEvent(new KeyboardEvent("keydown", { key: "/" }));
      expect(doc.activeElement).toBe(queryInput(doc));
    });

    const editable = doc.createElement("input");
    doc.body.append(editable);
    editable.focus();
    editable.dispatchEvent(new KeyboardEvent("keydown", { key: "/" }));

    expect(doc.activeElement).toBe(editable);
    cleanup();
  });

  it("preserves the subject navigation gap when expanding search", async () => {
    const { cleanup, doc } = createTestDoc(movieHomeFixture, "/");
    movieHomePage.mount(doc);

    const stickyNav = doc.querySelector<HTMLElement>(
      ".atv-movie-home-sticky-nav"
    );
    const title = stickyNav?.querySelector<HTMLElement>(".atv-stickynav-title");
    const switcher = stickyNav?.querySelector<HTMLElement>(
      ".atv-subject-switcher"
    );
    const expanded = stickyNav?.querySelector<HTMLElement>(
      ".atv-subject-switcher-expanded"
    );
    if (!(stickyNav && title && switcher && expanded)) {
      throw new Error("Expected the sticky search controls.");
    }

    stickyNav.style.columnGap = "24px";
    vi.spyOn(title, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 160, 34)
    );
    vi.spyOn(switcher, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 600, 34)
    );
    stickyNav.querySelector<HTMLButtonElement>(".atv-search-trigger")?.click();

    await vi.waitFor(() => expect(expanded.style.maxWidth).toBe("416px"));
    cleanup();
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
      ...doc.querySelectorAll<HTMLElement>(".atv-movie-home-search-option"),
    ];
    expect(
      options.map((option) => ({
        image: option.querySelector("img")?.getAttribute("src"),
        original: option.querySelector(".atv-movie-home-search-original")
          ?.textContent,
        title: option.querySelector(".atv-movie-home-search-title")
          ?.textContent,
        type: option.querySelector(".atv-movie-home-search-kind")?.textContent,
        year: option.querySelector(".atv-movie-home-search-year")?.textContent,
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
      ...doc.querySelectorAll<HTMLButtonElement>(
        ".atv-movie-home-search-option"
      ),
    ];
    expect(
      options.map((option) => ({
        id: option.id,
        original: option.querySelector(".atv-movie-home-search-original")
          ?.textContent,
        title: option.querySelector(".atv-movie-home-search-title")
          ?.textContent,
        type: option.querySelector(".atv-movie-home-search-kind")?.textContent,
        year: option.querySelector(".atv-movie-home-search-year")?.textContent,
      }))
    ).toStrictEqual([
      {
        id: "atv-movie-home-suggestion-subject-26967871",
        original: "Same Title",
        title: "同名候选",
        type: "影视",
        year: "2025",
      },
      {
        id: "atv-movie-home-suggestion-celebrity-1115918",
        original: "Performer Name",
        title: "同名候选",
        type: "影人",
        year: undefined,
      },
    ]);

    options[0]?.click();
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
      ".atv-movie-home-search-option"
    );
    firstOption?.querySelector("img")?.dispatchEvent(new Event("error"));
    await vi.waitFor(
      () => expect(firstOption?.querySelector("img")).toBeNull(),
      { timeout: 3000 }
    );

    expect({
      image: firstOption?.querySelector("img"),
      title: firstOption?.querySelector(".atv-movie-home-search-title")
        ?.textContent,
      thumbnail: Boolean(
        firstOption?.querySelector(".atv-movie-home-search-thumbnail")
      ),
    }).toStrictEqual({
      image: null,
      title: "寂静的朋友",
      thumbnail: true,
    });
    cleanup();
  });

  it("updates the active candidate immediately and opens it in the current tab", async () => {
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
    await vi.waitFor(
      () =>
        expect(
          doc.querySelectorAll(".atv-movie-home-search-option")
        ).toHaveLength(2),
      { timeout: 3000 }
    );
    await pressKey(input, "ArrowDown");

    await vi.waitFor(
      () =>
        expect({
          activeOption: doc.querySelector('[aria-selected="true"]')
            ?.textContent,
          activeDescendant: input.getAttribute("aria-activedescendant"),
        }).toStrictEqual({
          activeOption: expect.stringContaining("寂静的朋友"),
          activeDescendant: "atv-movie-home-suggestion-subject-26967871",
        }),
      { timeout: 3000 }
    );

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
    const form = doc.querySelector<HTMLFormElement>(".atv-movie-home-search");
    const submit = vi.fn<(event: SubmitEvent) => void>((event) =>
      event.preventDefault()
    );
    form?.addEventListener("submit", submit);
    const input = queryInput(doc);

    await typeQuery(input, "梁朝伟");
    await finishSuggestions(doc);
    await pressKey(input, "ArrowDown", { isComposing: true });

    expect(doc.querySelector('[aria-selected="true"]')).toBeNull();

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
    const form = doc.querySelector<HTMLFormElement>(".atv-movie-home-search");
    const submit = vi.fn<(event: SubmitEvent) => void>((event) =>
      event.preventDefault()
    );
    form?.addEventListener("submit", submit);
    const input = queryInput(doc);

    await typeQuery(input, "无间道");
    await vi.waitFor(
      () =>
        expect(
          doc.querySelector(".atv-movie-home-search-status")?.textContent
        ).toContain("没有找到可直达条目"),
      { timeout: 3000 }
    );

    await pressKey(input, "Enter");

    expect({
      action: form?.action,
      category:
        form?.querySelector<HTMLInputElement>("input[name='cat']")?.value,
      submits: submit.mock.calls.length,
      target: form?.target,
    }).toStrictEqual({
      action: "https://search.douban.com/movie/subject_search",
      category: "1002",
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
    const form = doc.querySelector<HTMLFormElement>(".atv-movie-home-search");
    const submit = vi.fn<(event: SubmitEvent) => void>((event) =>
      event.preventDefault()
    );
    form?.addEventListener("submit", submit);
    const input = queryInput(doc);

    await typeQuery(input, "沙丘");
    await finishSuggestions(doc);

    expect(
      doc.querySelector(".atv-movie-home-search-status")?.textContent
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
    const form = doc.querySelector<HTMLFormElement>(".atv-movie-home-search");
    const submit = vi.fn<(event: SubmitEvent) => void>((event) =>
      event.preventDefault()
    );
    form?.addEventListener("submit", submit);
    const input = queryInput(doc);

    await typeQuery(input, "沙丘");
    await pressKey(input, "Enter");

    expect(submit).toHaveBeenCalledOnce();
    pending.resolve(Response.json([]));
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
    await vi.waitFor(
      () =>
        expect(
          doc.querySelectorAll(".atv-movie-home-search-option")
        ).toHaveLength(5),
      { timeout: 3000 }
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
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce(), {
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

  it("dismisses suggestions on Escape or outside pointerdown without clearing query or focus", async () => {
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
      panel: doc.querySelector(".atv-movie-home-search-suggestions"),
      query: input.value,
    }).toStrictEqual({
      activeElement: input,
      panel: null,
      query: "梁朝伟",
    });

    await typeQuery(input, "梁朝伟");
    await finishSuggestions(doc);
    doc
      .querySelector(".atv-movie-home-brand")
      ?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    await vi.waitFor(() =>
      expect(doc.querySelector(".atv-movie-home-search-suggestions")).toBeNull()
    );
    expect(input.value).toBe("梁朝伟");
    cleanup();
  });
});
