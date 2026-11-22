import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  cleanupSwitcherTests,
  fetchSuggestions,
  inputQuery,
  openSwitcher,
  renderSwitcher,
  suggestion,
  SubjectSwitcher,
} from "./subject-switcher-test-support";

describe(SubjectSwitcher, () => {
  beforeEach(() => {
    fetchSuggestions.mockReset();
    vi.stubGlobal("open", vi.fn());
  });

  afterEach(() => {
    cleanupSwitcherTests();
  });

  it("expands from the search trigger and shows the returned catalog rows", async () => {
    fetchSuggestions.mockResolvedValue([suggestion]);
    const root = renderSwitcher();

    await openSwitcher(root);
    const input = await inputQuery(root, "权力");
    await vi.waitFor(() => {
      expect(fetchSuggestions).toHaveBeenCalledOnce();
    });
    const expandedSearch = root.querySelector(".atv-subject-switcher-expanded");
    const searchField = root.querySelector(".atv-subject-switcher-field");
    const resultList = root.querySelector(".atv-subject-suggestion-rail");

    expect(fetchSuggestions).toHaveBeenCalledWith(
      "权力",
      expect.any(AbortSignal)
    );
    expect({
      animation: root.querySelector<HTMLElement>(".atv-subject-switcher")
        ?.dataset.animation,
      inputExpanded: input.getAttribute("aria-expanded"),
      hasChineseTitle: root.textContent?.includes("权力的游戏 第一季"),
      hasEnglishTitle: root.textContent?.includes("Game of Thrones"),
      hasEpisodeCount: root.textContent?.includes("共 10 集"),
      resultsOutsideAnimatedField:
        Boolean(expandedSearch && searchField && resultList) &&
        searchField?.parentElement === expandedSearch &&
        resultList?.parentElement === expandedSearch,
    }).toStrictEqual({
      animation: "enabled",
      inputExpanded: "true",
      hasChineseTitle: true,
      hasEnglishTitle: true,
      hasEpisodeCount: true,
      resultsOutsideAnimatedField: true,
    });
  });

  it("opens without motion for keyboard-triggered activation", async () => {
    const root = renderSwitcher();
    root
      .querySelector<HTMLButtonElement>(".atv-subject-switcher-trigger")
      ?.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 0 }));
    await Promise.resolve();

    expect(
      root.querySelector<HTMLElement>(".atv-subject-switcher")?.dataset.state
    ).toBe("open");
    expect(
      root.querySelector<HTMLElement>(".atv-subject-switcher")?.dataset
        .animation
    ).toBe("none");
  });

  it("shows loading rows throughout the request debounce", async () => {
    fetchSuggestions.mockResolvedValue([suggestion]);
    const root = renderSwitcher();

    await openSwitcher(root);
    await inputQuery(root, "权力");

    await vi.waitFor(
      () => {
        expect(
          root.querySelectorAll(".atv-subject-suggestion-skeletons span")
        ).toHaveLength(3);
      },
      { timeout: 200 }
    );
    expect(fetchSuggestions).not.toHaveBeenCalled();
  });

  it("opens the keyboard-selected candidate in a new tab and resets the switcher", async () => {
    fetchSuggestions.mockResolvedValue([suggestion]);
    const root = renderSwitcher();

    await openSwitcher(root);
    const input = await inputQuery(root, "权力");
    await vi.waitFor(() => {
      expect(fetchSuggestions).toHaveBeenCalledOnce();
    });
    input.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "ArrowDown" })
    );
    await Promise.resolve();
    input.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "Enter" })
    );
    await Promise.resolve();

    expect(window.open).toHaveBeenCalledWith(
      "https://movie.douban.com/subject/3016187/",
      "_blank",
      "noopener"
    );
    expect(
      root.querySelector<HTMLElement>(".atv-subject-switcher")?.dataset.state
    ).toBe("closed");
  });

  it("clears a selected candidate as soon as the query changes", async () => {
    fetchSuggestions.mockResolvedValue([suggestion]);
    const root = renderSwitcher();

    await openSwitcher(root);
    const input = await inputQuery(root, "权力");
    await vi.waitFor(() => {
      expect(fetchSuggestions).toHaveBeenCalledOnce();
    });
    input.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "ArrowDown" })
    );
    await Promise.resolve();
    await inputQuery(root, "权力的游戏");
    input.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "Enter" })
    );
    await Promise.resolve();

    expect(window.open).toHaveBeenCalledWith(
      "https://search.douban.com/movie/subject_search?search_text=%E6%9D%83%E5%8A%9B%E7%9A%84%E6%B8%B8%E6%88%8F",
      "_blank",
      "noopener"
    );
  });

  it("marks the candidate rail as keyboard-navigated only while a candidate is active", async () => {
    fetchSuggestions.mockResolvedValue([suggestion]);
    const root = renderSwitcher();

    await openSwitcher(root);
    const input = await inputQuery(root, "权力");
    await vi.waitFor(() => {
      expect(fetchSuggestions).toHaveBeenCalledOnce();
    });

    const rail = root.querySelector(".atv-subject-suggestion-rail");
    expect(rail?.classList.contains("is-keyboard-navigating")).toBeFalsy();

    input.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "ArrowDown" })
    );
    await Promise.resolve();

    expect(rail?.classList.contains("is-keyboard-navigating")).toBeTruthy();
    expect(root.querySelector('[aria-selected="true"]')).not.toBeNull();

    await inputQuery(root, "权力的游戏");
    expect(rail?.classList.contains("is-keyboard-navigating")).toBeFalsy();
  });

  it("falls back to a native movie search and closes when there is no selected candidate", async () => {
    const root = renderSwitcher();

    await openSwitcher(root);
    const input = await inputQuery(root, "一");
    input.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "Enter" })
    );
    await Promise.resolve();

    expect(window.open).toHaveBeenCalledWith(
      "https://search.douban.com/movie/subject_search?search_text=%E4%B8%80",
      "_blank",
      "noopener"
    );
    expect(
      root.querySelector<HTMLElement>(".atv-subject-switcher")?.dataset.state
    ).toBe("closed");
  });

  it("opens from the slash shortcut", async () => {
    const root = renderSwitcher();

    await vi.waitFor(() => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "/" })
      );
      expect(
        root.querySelector<HTMLElement>(".atv-subject-switcher")?.dataset.state
      ).toBe("open");
    });
    expect(
      root.querySelector<HTMLElement>(".atv-subject-switcher")?.dataset
        .animation
    ).toBe("none");
  });

  it("closes with Escape", async () => {
    const root = renderSwitcher();

    await openSwitcher(root);
    const input = await inputQuery(root, "无间道");
    input.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
    );
    await Promise.resolve();

    expect(
      root.querySelector<HTMLElement>(".atv-subject-switcher")?.dataset.state
    ).toBe("closed");
    expect(
      root.querySelector<HTMLElement>(".atv-subject-switcher")?.dataset
        .animation
    ).toBe("none");
    expect(input.value).toBe("");
  });

  it("does not open from a slash typed within contenteditable text", async () => {
    const root = renderSwitcher();

    await vi.waitFor(() => {
      window.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "/" })
      );
      expect(root.querySelector(".atv-subject-switcher-input")).not.toBeNull();
    });
    root
      .querySelector<HTMLInputElement>(".atv-subject-switcher-input")
      ?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })
      );
    await Promise.resolve();

    const editor = document.createElement("div");
    editor.contentEditable = "true";
    const editorText = document.createElement("span");
    editor.append(editorText);
    document.body.append(editor);
    editorText.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "/" })
    );
    await Promise.resolve();
    editor.remove();

    expect(
      root.querySelector<HTMLElement>(".atv-subject-switcher")?.dataset.state
    ).toBe("closed");
  });
});
