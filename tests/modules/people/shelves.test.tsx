import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import type {
  PeopleMediaItem,
  PeopleMediaShelf,
  PeopleProfile,
} from "@/modules/people/domain";
import { MediaShelfSection } from "@/modules/people/presentation/shelves";
import {
  getPeopleLedgerEntries,
  getPeopleNavSections,
  getPeopleRenderSections,
} from "@/modules/people/section-identity";

import { renderIntoRoot } from "../../helpers/render";

const makeItem = (
  overrides: Partial<PeopleMediaItem> & Pick<PeopleMediaItem, "href" | "title">
): PeopleMediaItem => ({
  cover: "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p1.webp",
  isDefaultCover: false,
  kind: "movie",
  mediaForm: null,
  subtitle: null,
  ...overrides,
});

describe("MediaShelfSection & Physical / Spines Shelves", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("renders all 5 physical morphologies (movie, series, music, book, game) and replaces default/missing covers with dark archival sleeves", () => {
    const movieShelf: PeopleMediaShelf = {
      column: "article",
      counts: [
        {
          count: 1685,
          href: "https://movie.douban.com/people/BloodzBoi/collect",
          key: "collect",
          label: "看过",
        },
      ],
      doulistCount: null,
      doulistHref: null,
      hasCovers: true,
      kind: "movie",
      states: [
        {
          count: 1685,
          href: "https://movie.douban.com/people/BloodzBoi/collect",
          items: [
            makeItem({
              href: "https://movie.douban.com/subject/1/",
              mediaForm: "movie",
              title: "爱尔兰人",
            }),
            makeItem({
              href: "https://movie.douban.com/subject/2/",
              mediaForm: "series",
              title: "无耻之徒(美版) 第一季",
            }),
            makeItem({
              cover:
                "https://asset.doubanio.com/cuphead/movie-static/pics/movie_default_large.png",
              href: "https://movie.douban.com/subject/3/",
              isDefaultCover: true,
              mediaForm: "movie",
              subtitle: "默认占位片",
              title: "Behind the Green Ring",
            }),
            makeItem({
              cover: null,
              href: "https://movie.douban.com/subject/4/",
              mediaForm: "movie",
              title: "无图档案片",
            }),
          ],
          key: "collect",
          label: "看过",
        },
      ],
      title: "影视",
    };

    const musicShelf: PeopleMediaShelf = {
      column: "article",
      counts: [],
      doulistCount: null,
      doulistHref: null,
      hasCovers: true,
      kind: "music",
      states: [
        {
          count: 8201,
          href: "https://music.douban.com/people/BloodzBoi/collect",
          items: [
            makeItem({
              href: "https://music.douban.com/subject/10/",
              kind: "music",
              title: "WHO",
            }),
          ],
          key: "collect",
          label: "听过",
        },
      ],
      title: "音乐",
    };

    const bookCoverShelf: PeopleMediaShelf = {
      column: "article",
      counts: [],
      doulistCount: null,
      doulistHref: null,
      hasCovers: true,
      kind: "book",
      states: [
        {
          count: 10,
          href: "https://book.douban.com/people/BloodzBoi/collect",
          items: [
            makeItem({
              href: "https://book.douban.com/subject/20/",
              kind: "book",
              title: "厨室机密",
            }),
          ],
          key: "collect",
          label: "读过",
        },
      ],
      title: "书籍",
    };

    const gameCoverShelf: PeopleMediaShelf = {
      column: "article",
      counts: [],
      doulistCount: null,
      doulistHref: null,
      hasCovers: true,
      kind: "game",
      states: [
        {
          count: 5,
          href: "https://www.douban.com/people/BloodzBoi/games?action=collect",
          items: [
            makeItem({
              href: "https://www.douban.com/game/30/",
              kind: "game",
              title: "艾尔登法环",
            }),
          ],
          key: "collect",
          label: "玩过",
        },
      ],
      title: "游戏",
    };

    const root = renderIntoRoot(
      <>
        <MediaShelfSection shelf={movieShelf} />
        <MediaShelfSection shelf={musicShelf} />
        <MediaShelfSection shelf={bookCoverShelf} />
        <MediaShelfSection shelf={gameCoverShelf} />
      </>
    );

    expect({
      archivalTitles: [
        ...root.querySelectorAll(
          "#atv-people-movie .atv-people-archival-sleeve-title"
        ),
      ].map((el) => el.textContent),
      bookBoxes: root.querySelectorAll(
        "#atv-people-book .atv-people-phys-book-pages"
      ).length,
      boxSetBadge: root.querySelector(
        "#atv-people-movie .atv-people-phys-series-badge"
      )?.textContent,
      defaultImgsRendered: [
        ...root.querySelectorAll<HTMLImageElement>(
          "#atv-people-movie .atv-people-shelf-cover-img"
        ),
      ].filter((img) => img.src.includes("movie_default_large.png")).length,
      gameCases: root.querySelectorAll(
        "#atv-people-game .atv-people-phys-game-case"
      ).length,
      ledges: root.querySelectorAll(".atv-people-shelf-ledge").length,
      movieCases: root.querySelectorAll(
        "#atv-people-movie .atv-people-phys-movie-case"
      ).length,
      seriesBoxes: root.querySelectorAll(
        "#atv-people-movie .atv-people-phys-series-box"
      ).length,
      vinylLabelStyle: root
        .querySelector<HTMLElement>(
          "#atv-people-music .atv-people-phys-vinyl-record"
        )
        ?.getAttribute("style"),
    }).toStrictEqual({
      archivalTitles: ["Behind the Green Ring", "无图档案片"],
      bookBoxes: 1,
      boxSetBadge: "BOX SET",
      defaultImgsRendered: 0,
      gameCases: 1,
      ledges: 4,
      movieCases: 3,
      seriesBoxes: 1,
      vinylLabelStyle: expect.stringContaining("--vinyl-label:"),
    });

    // Broken real image falls back cleanly to dark ArchivalSleeve
    const firstImg = root.querySelector<HTMLImageElement>(
      "#atv-people-movie .atv-people-shelf-cover-img"
    );
    expect(firstImg).not.toBeNull();
    act(() => {
      firstImg?.dispatchEvent(new Event("error"));
      firstImg?.dispatchEvent(new Event("error"));
    });
    expect(
      [
        ...root.querySelectorAll(
          "#atv-people-movie .atv-people-archival-sleeve-title"
        ),
      ].map((el) => el.textContent)
    ).toContain("爱尔兰人");
  });

  it("renders single-state header with state label left and 全部 count right without duplicating numbers, and switches multi-state tabs cleanly", () => {
    const singleMovieShelf: PeopleMediaShelf = {
      column: "article",
      counts: [
        {
          count: 1685,
          href: "https://movie.douban.com/people/BloodzBoi/collect",
          key: "collect",
          label: "看过",
        },
      ],
      doulistCount: null,
      doulistHref: null,
      hasCovers: true,
      kind: "movie",
      states: [
        {
          count: 1685,
          href: "https://movie.douban.com/people/BloodzBoi/collect",
          items: [
            makeItem({
              href: "https://movie.douban.com/subject/1/",
              mediaForm: "movie",
              title: "爱尔兰人",
            }),
          ],
          key: "collect",
          label: "看过",
        },
      ],
      title: "影视",
    };

    const multiMusicShelf: PeopleMediaShelf = {
      column: "article",
      counts: [
        {
          count: 338,
          href: "https://music.douban.com/people/BloodzBoi/wish",
          key: "wish",
          label: "想听",
        },
        {
          count: 8201,
          href: "https://music.douban.com/people/BloodzBoi/collect",
          key: "collect",
          label: "听过",
        },
      ],
      doulistCount: null,
      doulistHref: null,
      hasCovers: true,
      kind: "music",
      states: [
        {
          count: 338,
          href: "https://music.douban.com/people/BloodzBoi/wish",
          items: [
            makeItem({
              href: "https://music.douban.com/subject/100/",
              kind: "music",
              title: "Curiosity Clicks",
            }),
          ],
          key: "wish",
          label: "想听",
        },
        {
          count: 8201,
          href: "https://music.douban.com/people/BloodzBoi/collect",
          items: [
            makeItem({
              href: "https://music.douban.com/subject/200/",
              kind: "music",
              title: "WHO (REMIXES)",
            }),
          ],
          key: "collect",
          label: "听过",
        },
      ],
      title: "音乐",
    };

    const root = renderIntoRoot(
      <>
        <MediaShelfSection shelf={singleMovieShelf} />
        <MediaShelfSection shelf={multiMusicShelf} />
      </>
    );

    // Single state: left meta is "看过" (no number), right link is "全部 1,685 部"
    expect({
      leftMeta: root.querySelector("#atv-people-movie .atv-section-h-meta")
        ?.textContent,
      moreHref: root
        .querySelector<HTMLAnchorElement>("#atv-people-movie .atv-section-more")
        ?.getAttribute("href"),
      moreText: root.querySelector("#atv-people-movie .atv-section-more")
        ?.textContent,
      segmented: root.querySelector("#atv-people-movie .atv-people-segmented"),
    }).toStrictEqual({
      leftMeta: "看过",
      moreHref: "https://movie.douban.com/people/BloodzBoi/collect",
      moreText: "全部 1,685 部",
      segmented: null,
    });

    // Multi state: no left meta, segmented tabs switch items and moreLink href
    const tabs = [
      ...root.querySelectorAll<HTMLButtonElement>(
        '#atv-people-music [role="tab"]'
      ),
    ];
    expect({
      firstSelected: tabs[0]?.getAttribute("aria-selected"),
      leftMeta: root.querySelector("#atv-people-music .atv-section-h-meta"),
      plaqueTitle: root.querySelector(
        "#atv-people-music .atv-people-shelf-plaque-title"
      )?.textContent,
      tabLabels: tabs.map((tab) => tab.textContent),
    }).toStrictEqual({
      firstSelected: "true",
      leftMeta: null,
      plaqueTitle: "Curiosity Clicks",
      tabLabels: ["想听 338", "听过 8,201"],
    });

    act(() => {
      tabs[1]?.click();
    });

    expect({
      activeSelected: tabs[1]?.getAttribute("aria-selected"),
      moreHref: root
        .querySelector<HTMLAnchorElement>("#atv-people-music .atv-section-more")
        ?.getAttribute("href"),
      moreText: root.querySelector("#atv-people-music .atv-section-more")
        ?.textContent,
      plaqueTitle: root.querySelector(
        "#atv-people-music .atv-people-shelf-plaque-title"
      )?.textContent,
    }).toStrictEqual({
      activeSelected: "true",
      moreHref: "https://music.douban.com/people/BloodzBoi/collect",
      moreText: "全部",
      plaqueTitle: "WHO (REMIXES)",
    });
  });

  it("renders aside shelves without covers as standing spines with left-leaning last spine and zero network requests", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const asideBookShelf: PeopleMediaShelf = {
      column: "aside",
      counts: [
        {
          count: 28,
          href: "https://book.douban.com/people/BloodzBoi/collect",
          key: "collect",
          label: "读过",
        },
        {
          count: 11,
          href: "https://book.douban.com/people/BloodzBoi/wish",
          key: "wish",
          label: "想读",
        },
      ],
      doulistCount: null,
      doulistHref: null,
      hasCovers: false,
      kind: "book",
      states: [
        {
          count: 28,
          href: "https://book.douban.com/people/BloodzBoi/collect",
          items: [
            makeItem({
              cover: null,
              href: "https://book.douban.com/subject/1082586/",
              kind: "book",
              title: "厨室机密",
            }),
            makeItem({
              cover: null,
              href: "https://book.douban.com/subject/1082587/",
              kind: "book",
              title: "巴黎烧了吗",
            }),
            makeItem({
              cover: null,
              href: "https://book.douban.com/subject/1082588/",
              kind: "book",
              title: "置身事内",
            }),
          ],
          key: "collect",
          label: "读过",
        },
        {
          count: 11,
          href: "https://book.douban.com/people/BloodzBoi/wish",
          items: [
            makeItem({
              cover: null,
              href: "https://book.douban.com/subject/1082589/",
              kind: "book",
              title: "单本想读书",
            }),
          ],
          key: "wish",
          label: "想读",
        },
      ],
      title: "书籍",
    };

    const root = renderIntoRoot(<MediaShelfSection shelf={asideBookShelf} />);

    const spines = [
      ...root.querySelectorAll<HTMLAnchorElement>(".atv-people-book-spine"),
    ];
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(
      spines.map((spine) => ({
        href: spine.getAttribute("href"),
        leaning: spine.classList.contains("is-leaning"),
        num: spine.querySelector(".atv-people-book-spine-num")?.textContent,
        style: spine.getAttribute("style"),
        title: spine.querySelector(".atv-people-book-spine-title")?.textContent,
      }))
    ).toStrictEqual([
      {
        href: "https://book.douban.com/subject/1082586/",
        leaning: false,
        num: "01",
        style: expect.stringContaining("--spine-w:"),
        title: "厨室机密",
      },
      {
        href: "https://book.douban.com/subject/1082587/",
        leaning: false,
        num: "02",
        style: expect.stringContaining("--spine-h:"),
        title: "巴黎烧了吗",
      },
      {
        href: "https://book.douban.com/subject/1082588/",
        leaning: true,
        num: "03",
        style: expect.stringContaining("--spine-bg:"),
        title: "置身事内",
      },
    ]);

    // Switching to single-item "想读" state -> single spine should NOT lean
    const [, wishTab] =
      root.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    act(() => {
      wishTab?.click();
    });
    const singleSpine = root.querySelector(".atv-people-book-spine");
    expect(singleSpine?.classList.contains("is-leaning")).toBeFalsy();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("syncs hover highlight between upper physical slot and lower plaque", () => {
    const shelf: PeopleMediaShelf = {
      column: "article",
      counts: [],
      doulistCount: null,
      doulistHref: null,
      hasCovers: true,
      kind: "movie",
      states: [
        {
          count: 2,
          href: "https://movie.douban.com/people/BloodzBoi/collect",
          items: [
            makeItem({
              href: "https://movie.douban.com/subject/1/",
              mediaForm: "movie",
              title: "电影一",
            }),
            makeItem({
              href: "https://movie.douban.com/subject/2/",
              mediaForm: "movie",
              title: "电影二",
            }),
          ],
          key: "collect",
          label: "看过",
        },
      ],
      title: "影视",
    };

    const root = renderIntoRoot(<MediaShelfSection shelf={shelf} />);
    const slots = root.querySelectorAll<HTMLAnchorElement>(
      ".atv-people-shelf-slot"
    );
    const plaques = root.querySelectorAll<HTMLAnchorElement>(
      ".atv-people-shelf-plaque"
    );

    act(() => {
      slots[1]?.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    });
    expect({
      plaque0Hovered: plaques[0]?.classList.contains("is-hovered"),
      plaque1Hovered: plaques[1]?.classList.contains("is-hovered"),
      slot0Hovered: slots[0]?.classList.contains("is-hovered"),
      slot1Hovered: slots[1]?.classList.contains("is-hovered"),
    }).toStrictEqual({
      plaque0Hovered: false,
      plaque1Hovered: true,
      slot0Hovered: false,
      slot1Hovered: true,
    });

    act(() => {
      slots[1]?.dispatchEvent(new MouseEvent("mouseleave", { bubbles: true }));
    });
    expect({
      plaque1Hovered: plaques[1]?.classList.contains("is-hovered"),
      slot1Hovered: slots[1]?.classList.contains("is-hovered"),
    }).toStrictEqual({
      plaque1Hovered: false,
      slot1Hovered: false,
    });

    // Bidirectional: plaque -> slot + single tab stop per item
    act(() => {
      plaques[0]?.dispatchEvent(
        new MouseEvent("mouseenter", { bubbles: true })
      );
    });
    expect({
      plaque0AriaHidden: plaques[0]?.getAttribute("aria-hidden"),
      plaque0Hovered: plaques[0]?.classList.contains("is-hovered"),
      plaque0TabIndex: plaques[0]?.tabIndex,
      slot0Hovered: slots[0]?.classList.contains("is-hovered"),
      trackChildren: [
        ...(root.querySelector(".atv-people-shelf-track")?.children ?? []),
      ].map((el) => el.className),
    }).toStrictEqual({
      plaque0AriaHidden: "true",
      plaque0Hovered: true,
      plaque0TabIndex: -1,
      slot0Hovered: true,
      trackChildren: [
        "atv-people-shelf-stage",
        "atv-people-shelf-ledge",
        "atv-people-shelf-plaques",
      ],
    });

    // Focus/blur on upper slot also syncs .is-hovered cleanly
    act(() => {
      plaques[0]?.dispatchEvent(
        new MouseEvent("mouseleave", { bubbles: true })
      );
      slots[1]?.dispatchEvent(new FocusEvent("focus", { bubbles: true }));
    });
    expect({
      plaque1HoveredOnFocus: plaques[1]?.classList.contains("is-hovered"),
      slot1HoveredOnFocus: slots[1]?.classList.contains("is-hovered"),
    }).toStrictEqual({
      plaque1HoveredOnFocus: true,
      slot1HoveredOnFocus: true,
    });

    act(() => {
      slots[1]?.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
    });
    expect({
      plaque1HoveredOnBlur: plaques[1]?.classList.contains("is-hovered"),
      slot1HoveredOnBlur: slots[1]?.classList.contains("is-hovered"),
    }).toStrictEqual({
      plaque1HoveredOnBlur: false,
      slot1HoveredOnBlur: false,
    });
  });

  it("supports WAI-ARIA tablist/tabpanel attributes, Arrow/Home/End keyboard navigation, and clears hover state on item change", () => {
    const shelf: PeopleMediaShelf = {
      column: "article",
      counts: [
        {
          count: 10,
          href: "https://music.douban.com/people/BloodzBoi/do",
          key: "do",
          label: "在听",
        },
        {
          count: 338,
          href: "https://music.douban.com/people/BloodzBoi/wish",
          key: "wish",
          label: "想听",
        },
        {
          count: 8201,
          href: "https://music.douban.com/people/BloodzBoi/collect",
          key: "collect",
          label: "听过",
        },
      ],
      doulistCount: null,
      doulistHref: null,
      hasCovers: true,
      kind: "music",
      states: [
        {
          count: 10,
          href: "https://music.douban.com/people/BloodzBoi/do",
          items: [
            makeItem({
              href: "https://music.douban.com/subject/1/",
              kind: "music",
              title: "在听专辑",
            }),
          ],
          key: "do",
          label: "在听",
        },
        {
          count: 338,
          href: "https://music.douban.com/people/BloodzBoi/wish",
          items: [
            makeItem({
              href: "https://music.douban.com/subject/2/",
              kind: "music",
              title: "想听专辑",
            }),
          ],
          key: "wish",
          label: "想听",
        },
        {
          count: 8201,
          href: "https://music.douban.com/people/BloodzBoi/collect",
          items: [
            makeItem({
              href: "https://music.douban.com/subject/3/",
              kind: "music",
              title: "听过专辑",
            }),
          ],
          key: "collect",
          label: "听过",
        },
      ],
      title: "音乐",
    };

    const root = renderIntoRoot(<MediaShelfSection shelf={shelf} />);
    document.body.append(root);

    const tablist = root.querySelector('[role="tablist"]');
    const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const panel = root.querySelector('[role="tabpanel"]');

    expect({
      panelId: panel?.id,
      panelLabelledBy: panel?.getAttribute("aria-labelledby"),
      tabControls: tabs.map((tab) => tab.getAttribute("aria-controls")),
      tabIds: tabs.map((tab) => tab.id),
      tabIndexes: tabs.map((tab) => tab.tabIndex),
      tablistLabel: tablist?.getAttribute("aria-label"),
    }).toStrictEqual({
      panelId: "atv-people-music-panel",
      panelLabelledBy: "atv-people-music-tab-do",
      tabControls: [
        "atv-people-music-panel",
        "atv-people-music-panel",
        "atv-people-music-panel",
      ],
      tabIds: [
        "atv-people-music-tab-do",
        "atv-people-music-tab-wish",
        "atv-people-music-tab-collect",
      ],
      tabIndexes: [0, -1, -1],
      tablistLabel: "音乐状态",
    });

    // Hover slot 0 before switching tabs, then verify hover clears when items change
    act(() => {
      root
        .querySelector(".atv-people-shelf-slot")
        ?.dispatchEvent(new MouseEvent("mouseenter", { bubbles: true }));
    });
    expect(
      root
        .querySelector(".atv-people-shelf-slot")
        ?.classList.contains("is-hovered")
    ).toBeTruthy();

    tabs[0]?.focus();
    act(() => {
      tabs[0]?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" })
      );
    });
    expect({
      activeElement: document.activeElement?.id,
      activeTitle: root.querySelector(".atv-people-shelf-plaque-title")
        ?.textContent,
      panelLabelledBy: panel?.getAttribute("aria-labelledby"),
      slotHoveredAfterSwitch: root
        .querySelector(".atv-people-shelf-slot")
        ?.classList.contains("is-hovered"),
      tabIndexes: tabs.map((tab) => tab.tabIndex),
    }).toStrictEqual({
      activeElement: "atv-people-music-tab-wish",
      activeTitle: "想听专辑",
      panelLabelledBy: "atv-people-music-tab-wish",
      slotHoveredAfterSwitch: false,
      tabIndexes: [-1, 0, -1],
    });

    act(() => {
      tabs[1]?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "End" })
      );
    });
    const afterEnd = document.activeElement?.id;

    act(() => {
      tabs[2]?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "ArrowLeft" })
      );
    });
    const afterLeft = document.activeElement?.id;

    act(() => {
      tabs[1]?.dispatchEvent(
        new KeyboardEvent("keydown", { bubbles: true, key: "Home" })
      );
    });
    const afterHome = document.activeElement?.id;

    expect({ afterEnd, afterHome, afterLeft }).toStrictEqual({
      afterEnd: "atv-people-music-tab-collect",
      afterHome: "atv-people-music-tab-do",
      afterLeft: "atv-people-music-tab-wish",
    });
  });

  it("computes finite integer --spine-w and --spine-h for 250-char spine titles", () => {
    const longTitle = "超长书名测试".repeat(42);
    expect(longTitle.length).toBeGreaterThanOrEqual(250);

    const shelf: PeopleMediaShelf = {
      column: "aside",
      counts: [],
      doulistCount: null,
      doulistHref: null,
      hasCovers: false,
      kind: "book",
      states: [
        {
          count: 1,
          href: "https://book.douban.com/people/BloodzBoi/collect",
          items: [
            makeItem({
              cover: null,
              href: "https://book.douban.com/subject/999/",
              kind: "book",
              title: longTitle,
            }),
          ],
          key: "collect",
          label: "读过",
        },
      ],
      title: "书籍",
    };

    const root = renderIntoRoot(<MediaShelfSection shelf={shelf} />);
    const spine = root.querySelector<HTMLElement>(".atv-people-book-spine");
    const widthVal = spine?.style.getPropertyValue("--spine-w") ?? "";
    const heightVal = spine?.style.getPropertyValue("--spine-h") ?? "";
    expect(widthVal).toMatch(/^\d+px$/u);
    expect(heightVal).toMatch(/^\d+px$/u);
  });

  it("renders the visitor's coverless game shelf as book spines and retains its counts", () => {
    const asideGameShelf: PeopleMediaShelf = {
      column: "aside",
      counts: [
        {
          count: 1,
          href: "https://www.douban.com/people/54654285/games?action=do",
          key: "do",
          label: "在玩",
        },
        {
          count: 13,
          href: "https://www.douban.com/people/54654285/games?action=wish",
          key: "wish",
          label: "想玩",
        },
        {
          count: 273,
          href: "https://www.douban.com/people/54654285/games?action=collect",
          key: "collect",
          label: "玩过",
        },
      ],
      doulistCount: null,
      doulistHref: null,
      hasCovers: false,
      kind: "game",
      states: [
        {
          count: 1,
          href: "https://www.douban.com/people/54654285/games?action=do",
          items: [
            makeItem({
              cover: null,
              href: "https://www.douban.com/game/36090797/",
              kind: "game",
              subtitle: "Football Manager 2023",
              title: "足球经理2023",
            }),
          ],
          key: "do",
          label: "在玩",
        },
        {
          count: 273,
          href: "https://www.douban.com/people/54654285/games?action=collect",
          items: [],
          key: "collect",
          label: "玩过",
        },
      ],
      title: "游戏",
    };

    const root = renderIntoRoot(<MediaShelfSection shelf={asideGameShelf} />);
    const spine = root.querySelector<HTMLAnchorElement>(
      ".atv-people-book-spine"
    );
    expect({ href: spine?.href, title: spine?.title }).toStrictEqual({
      href: "https://www.douban.com/game/36090797/",
      title: "足球经理2023 · Football Manager 2023",
    });
    expect(root.querySelector(".atv-people-phys-game-case")).toBeNull();
    expect(root.querySelector(".atv-section-more")).toHaveProperty(
      "href",
      "https://www.douban.com/people/54654285/games?action=do"
    );
    act(() => {
      root.querySelector<HTMLButtonElement>('[role="tab"]:last-child')?.click();
    });
    expect(root.querySelector('[role="tabpanel"] a')).toHaveProperty(
      "href",
      "https://www.douban.com/people/54654285/games?action=collect"
    );
    expect(root.querySelector(".atv-people-book-spine")).toBeNull();
  });

  it("excludes 0-item shelves from render sections, nav sections, and ledger scroll targets while keeping ledger counts", () => {
    const emptyMovieShelf: PeopleMediaShelf = {
      column: "article",
      counts: [
        {
          count: 42,
          href: "https://movie.douban.com/people/BloodzBoi/collect",
          key: "collect",
          label: "看过",
        },
      ],
      doulistCount: null,
      doulistHref: null,
      hasCovers: false,
      kind: "movie",
      states: [],
      title: "影视",
    };
    const populatedBookShelf: PeopleMediaShelf = {
      column: "aside",
      counts: [
        {
          count: 28,
          href: "https://book.douban.com/people/BloodzBoi/collect",
          key: "collect",
          label: "读过",
        },
      ],
      doulistCount: null,
      doulistHref: null,
      hasCovers: false,
      kind: "book",
      states: [
        {
          count: 28,
          href: "https://book.douban.com/people/BloodzBoi/collect",
          items: [
            makeItem({
              cover: null,
              href: "https://book.douban.com/subject/1082586/",
              kind: "book",
              title: "厨室机密",
            }),
          ],
          key: "collect",
          label: "读过",
        },
      ],
      title: "书籍",
    };

    const profile: PeopleProfile = {
      archives: [],
      board: null,
      common: null,
      doulists: null,
      friends: null,
      identity: {
        avatar: null,
        bioEditAction: null,
        bioParagraphs: [],
        bioText: "",
        ck: null,
        createEntries: [],
        doumailHref: null,
        followGroups: [],
        followersCount: null,
        followersHref: null,
        followingCount: null,
        followingHref: null,
        id: "54654285",
        ipLocation: null,
        isBlocked: false,
        isFollowing: false,
        joinDate: null,
        location: null,
        locationHref: null,
        name: "血男孩",
        perspective: "stranger",
        reportHref:
          "https://www.douban.com/misc/audit_report?url=https%3A%2F%2Fwww.douban.com%2Fpeople%2F54654285%2F&type=account",
        signature: null,
        signatureEditAction: null,
        slug: null,
        unbanHref: null,
      },
      notes: null,
      reviews: null,
      shelves: [emptyMovieShelf, populatedBookShelf],
      statuses: null,
    };

    expect({
      ledgerTargets: getPeopleLedgerEntries(profile).map((entry) => ({
        count: entry.count,
        key: entry.key,
        targetSectionId: entry.targetSectionId,
      })),
      nav: getPeopleNavSections(getPeopleRenderSections(profile)),
      renderIds: getPeopleRenderSections(profile).map((section) => section.id),
    }).toStrictEqual({
      ledgerTargets: [
        { count: 42, key: "movie", targetSectionId: null },
        { count: 28, key: "book", targetSectionId: "atv-people-book" },
      ],
      nav: [{ id: "atv-people-book", label: "书籍" }],
      renderIds: ["atv-people-book"],
    });
  });
});
