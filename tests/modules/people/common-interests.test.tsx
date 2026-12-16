import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import { extractPeopleProfile } from "@/modules/people/extract/profile";
import { CommonTastesSection } from "@/modules/people/presentation/shelves";
import { mountPeople } from "@/modules/people/runtime/mount";
import {
  getPeopleNavSections,
  getPeopleRenderSections,
  selectAmbientCovers,
} from "@/modules/people/section-identity";

import { createTestDoc } from "../../helpers/doc";
import { renderIntoRoot } from "../../helpers/render";

const makeCommonItemsHtml = (
  items: { href: string; img?: string; title: string }[]
): string =>
  items
    .map(
      ({ href, img, title }) =>
        `<li class="aob"><a href="${href}" title="${title}">${
          img ? `<img src="${img}" />` : ""
        }</a></li>`
    )
    .join("");

const STRANGER_WITH_COMMON_CONTAINER = `
  <div id="wrapper">
    <div id="content">
      <div class="grid-16-8 clearfix">
        <div class="article">
          <div id="db-usr-profile">
            <div class="pic"><img src="https://img9.doubanio.com/icon/u54654285-86.jpg" /></div>
            <div class="info"><h1>血男孩</h1></div>
          </div>
          <div id="common" class="mod">
            <h2>我和血男孩共同的喜好(12)</h2>
            <div id="common_54654285_1001" class="list-s">
              <ul>
                <li class="aob"><a href="https://movie.douban.com/subject/1/" title="爱尔兰人"><img src="https://img9.doubanio.com/view/photo/s_ratio_poster/public/p1.webp" /></a></li>
                <li class="aob"><a href="https://movie.douban.com/subject/2/" title="无间道2"><img src="https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2.webp" /></a></li>
                <li class="aob"><a href="https://movie.douban.com/subject/3/" title="教父"><img src="https://img9.doubanio.com/view/photo/s_ratio_poster/public/p3.webp" /></a></li>
                <li class="aob"><a href="https://movie.douban.com/subject/4/" title="美国往事"><img src="https://img9.doubanio.com/view/photo/s_ratio_poster/public/p4.webp" /></a></li>
                <li class="aob"><a href="https://movie.douban.com/subject/5/" title="好家伙"><img src="https://img9.doubanio.com/view/photo/s_ratio_poster/public/p5.webp" /></a></li>
              </ul>
            </div>
          </div>
        </div>
        <div class="aside">
          <div id="profile">
            <img class="userface" src="https://img9.doubanio.com/icon/ul54654285-86.webp" />
            <div class="user-info"><div class="pl">54654285 (BloodzBoi)<br/>2011-09-26加入</div></div>
            <div class="user-opt"><a href="https://www.douban.com/doumail/write?to=54654285">发豆邮</a></div>
          </div>
        </div>
      </div>
    </div>
  </div>
`;

const pageTitles = (root: ParentNode): string[] =>
  [
    ...root.querySelectorAll(
      "#atv-people-common .atv-people-shelf-plaque-title"
    ),
  ].map((el) => el.textContent ?? "");

describe("CommonTastesSection & common_interest pagination", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("extracts uid and catId from common_<uid>_<catId> and falls back to identity.id", () => {
    const withCat = createTestDoc(
      STRANGER_WITH_COMMON_CONTAINER,
      "/people/BloodzBoi/"
    );
    const profileWithCat = extractPeopleProfile(withCat.doc);
    expect(profileWithCat?.common).toMatchObject({
      catId: "1001",
      totalCount: 12,
      uid: "54654285",
    });
    withCat.cleanup();

    const emptyCatHtml = STRANGER_WITH_COMMON_CONTAINER.replace(
      'id="common_54654285_1001"',
      'id="common_54654285_"'
    );
    const withEmptyCat = createTestDoc(emptyCatHtml, "/people/BloodzBoi/");
    expect(extractPeopleProfile(withEmptyCat.doc)?.common).toMatchObject({
      catId: "",
      uid: "54654285",
    });
    withEmptyCat.cleanup();

    const noIdHtml = STRANGER_WITH_COMMON_CONTAINER.replace(
      'id="common_54654285_1001"',
      ""
    );
    const withFallback = createTestDoc(noIdHtml, "/people/BloodzBoi/");
    expect(extractPeopleProfile(withFallback.doc)?.common).toMatchObject({
      catId: "",
      uid: "54654285",
    });
    withFallback.cleanup();
  });

  it("hides common tastes cleanly when perspective is self or items is empty", () => {
    const { cleanup, doc } = createTestDoc(
      STRANGER_WITH_COMMON_CONTAINER,
      "/people/BloodzBoi/"
    );
    const baseProfile = extractPeopleProfile(doc);
    cleanup();
    expect(baseProfile).not.toBeNull();
    if (!baseProfile || !baseProfile.common) {
      return;
    }

    const selfProfile = {
      ...baseProfile,
      identity: { ...baseProfile.identity, perspective: "self" as const },
    };
    expect({
      ambient: selectAmbientCovers(selfProfile),
      nav: getPeopleNavSections(getPeopleRenderSections(selfProfile)),
      sections: getPeopleRenderSections(selfProfile),
    }).toStrictEqual({
      ambient: [],
      nav: [],
      sections: [],
    });

    const emptyCommonProfile = {
      ...baseProfile,
      common: { ...baseProfile.common, items: [] },
    };
    expect({
      ambient: selectAmbientCovers(emptyCommonProfile),
      nav: getPeopleNavSections(getPeopleRenderSections(emptyCommonProfile)),
      sections: getPeopleRenderSections(emptyCommonProfile),
    }).toStrictEqual({
      ambient: [],
      nav: [],
      sections: [],
    });
  });

  it("preserves mixed media order and artwork on the profile and next page", async () => {
    const firstPage = makeCommonItemsHtml([
      {
        href: "https://music.douban.com/subject/35195944/",
        title: "Ghetto Kids",
      },
      {
        href: "https://movie.douban.com/subject/1292052/",
        title: "肖申克的救赎",
      },
      {
        href: "https://movie.douban.com/subject/25822299/",
        title: "东京罪恶 第一季",
      },
      { href: "https://book.douban.com/subject/1082586/", title: "厨室机密" },
      { href: "/game/36090797/", title: "足球经理2023" },
    ]);
    const { cleanup, doc } = createTestDoc(
      STRANGER_WITH_COMMON_CONTAINER.replace(
        /<ul>[\s\S]+?<\/ul>/u,
        `<base href="https://www.douban.com/"><ul>${firstPage}</ul>`
      ),
      "/people/BloodzBoi/"
    );
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json({
        err: "ok",
        more_html: makeCommonItemsHtml([
          { href: "/game/26611476/?from=common", title: "另一款游戏" },
          {
            href: "https://music.douban.com/subject/39099430/",
            title: "精选 第一季",
          },
          { href: "https://www.douban.com/subject/100/", title: "其他作品" },
        ]),
        num: 3,
        total: 8,
      })
    );
    const artworkClasses = () =>
      [
        ...doc.querySelectorAll("#atv-people-common .atv-people-shelf-slot"),
      ].map((slot) => slot.firstElementChild?.classList.item(0));

    mountPeople(doc);
    expect(pageTitles(doc)).toStrictEqual([
      "Ghetto Kids",
      "肖申克的救赎",
      "东京罪恶 第一季",
      "厨室机密",
      "足球经理2023",
    ]);
    expect(artworkClasses()).toStrictEqual([
      "atv-people-phys-vinyl",
      "atv-people-phys-movie",
      "atv-people-phys-series",
      "atv-people-phys-book",
      "atv-people-phys-game",
    ]);
    expect(
      doc
        .querySelector('#atv-people-common a[aria-label="足球经理2023"]')
        ?.getAttribute("href")
    ).toBe("https://www.douban.com/game/36090797/");

    doc
      .querySelector<HTMLButtonElement>(
        '#atv-people-common button[aria-label="下一组"]'
      )
      ?.click();
    await vi.waitFor(() =>
      expect(pageTitles(doc)).toStrictEqual([
        "另一款游戏",
        "精选 第一季",
        "其他作品",
      ])
    );
    expect(artworkClasses()).toStrictEqual([
      "atv-people-phys-game",
      "atv-people-phys-vinyl",
      "atv-people-shelf-flat-cover",
    ]);
    cleanup();
  });

  it("paginates forward and backward, reuses local cache without duplicate fetches, and updates totalCount", async () => {
    const { cleanup, doc } = createTestDoc(
      STRANGER_WITH_COMMON_CONTAINER.replace(
        'id="common_54654285_1001"',
        'id="common_54654285_"'
      ),
      "/people/BloodzBoi/"
    );
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json(
        {
          err: "ok",
          more_html: makeCommonItemsHtml([
            {
              href: "https://movie.douban.com/subject/6/",
              img: "https://img9.doubanio.com/p6.webp",
              title: "新世界",
            },
            {
              href: "https://movie.douban.com/subject/7/",
              img: "https://img9.doubanio.com/p7.webp",
              title: "杀人回忆",
            },
          ]),
          num: 2,
          total: 15,
        },
        { status: 200 }
      )
    );

    mountPeople(doc);

    const prevBtn = doc.querySelector<HTMLButtonElement>(
      '#atv-people-common button[aria-label="上一组"]'
    );
    const nextBtn = doc.querySelector<HTMLButtonElement>(
      '#atv-people-common button[aria-label="下一组"]'
    );
    expect({
      countMeta: doc.querySelector("#atv-people-common .atv-section-h-meta")
        ?.textContent,
      indicator: doc.querySelector(
        "#atv-people-common .atv-pagination-indicator"
      )?.textContent,
      prevDisabled: prevBtn?.disabled,
      titles: pageTitles(doc),
    }).toStrictEqual({
      countMeta: "12",
      indicator: "1 / 3",
      prevDisabled: true,
      titles: ["爱尔兰人", "无间道2", "教父", "美国往事", "好家伙"],
    });

    nextBtn?.click();
    await vi.waitFor(() =>
      expect(pageTitles(doc)).toStrictEqual(["新世界", "杀人回忆"])
    );

    expect(fetchSpy).toHaveBeenCalledWith(
      "/j/people/54654285/common_interest?start=5&pp=54654285&cat_id=",
      expect.objectContaining({
        credentials: "include",
        headers: {
          Accept: "application/json, text/javascript, */*; q=0.01",
        },
        signal: expect.any(AbortSignal),
      })
    );

    expect({
      countMeta: doc.querySelector("#atv-people-common .atv-section-h-meta")
        ?.textContent,
      fetchCalls: fetchSpy.mock.calls.length,
      indicator: doc.querySelector(
        "#atv-people-common .atv-pagination-indicator"
      )?.textContent,
      titles: pageTitles(doc),
    }).toStrictEqual({
      countMeta: "15",
      fetchCalls: 1,
      indicator: "2 / 3",
      titles: ["新世界", "杀人回忆"],
    });

    // Navigate back to page 0 -> should hit cache (no second fetch) and apply 160ms fade
    vi.useFakeTimers();
    act(() => {
      prevBtn?.click();
    });
    expect({
      fadingDuringTransition: doc
        .querySelector("#atv-people-common .atv-people-shelf-unit")
        ?.classList.contains("is-fading"),
      fetchCalls: fetchSpy.mock.calls.length,
      titles: pageTitles(doc),
    }).toStrictEqual({
      fadingDuringTransition: true,
      fetchCalls: 1,
      titles: ["爱尔兰人", "无间道2", "教父", "美国往事", "好家伙"],
    });

    act(() => {
      vi.advanceTimersByTime(160);
    });
    act(() => {
      nextBtn?.click();
      vi.advanceTimersByTime(160);
    });
    expect({
      fadingAfterTimer: doc
        .querySelector("#atv-people-common .atv-people-shelf-unit")
        ?.classList.contains("is-fading"),
      fetchCalls: fetchSpy.mock.calls.length,
      titles: pageTitles(doc),
    }).toStrictEqual({
      fadingAfterTimer: false,
      fetchCalls: 1,
      titles: ["新世界", "杀人回忆"],
    });

    cleanup();
  });

  it("aborts stale requests on rapid pagination clicks and keeps latest page", async () => {
    const firstPending = Promise.withResolvers<Response>();
    const secondPending = Promise.withResolvers<Response>();
    const signals: AbortSignal[] = [];

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation((_url, init) => {
        if (init?.signal) {
          signals.push(init.signal);
        }
        return signals.length === 1
          ? firstPending.promise
          : secondPending.promise;
      });

    const root = renderIntoRoot(
      <CommonTastesSection
        common={{
          catId: "1001",
          items: [
            {
              cover: "https://img9.doubanio.com/p1.webp",
              href: "https://movie.douban.com/subject/1/",
              isDefaultCover: false,
              kind: "movie",
              mediaForm: null,
              subtitle: null,
              title: "第1页作品",
            },
          ],
          totalCount: 15,
          uid: "54654285",
        }}
      />
    );

    const nextBtn = root.querySelector<HTMLButtonElement>(
      'button[aria-label="下一组"]'
    );

    // Rapidly click Next twice: page 0 -> target 1 -> target 2
    act(() => {
      nextBtn?.click();
      nextBtn?.click();
    });

    expect({
      firstAborted: signals[0]?.aborted,
      firstUrl: fetchSpy.mock.calls[0]?.[0],
      secondAborted: signals[1]?.aborted,
      secondUrl: fetchSpy.mock.calls[1]?.[0],
    }).toStrictEqual({
      firstAborted: true,
      firstUrl: expect.stringContaining("start=5"),
      secondAborted: false,
      secondUrl: expect.stringContaining("start=10"),
    });

    // Resolve the second (latest) request first
    secondPending.resolve(
      Response.json(
        {
          err: "ok",
          more_html: makeCommonItemsHtml([
            {
              href: "https://movie.douban.com/subject/11/",
              title: "第3页作品",
            },
          ]),
          total: 15,
        },
        { status: 200 }
      )
    );
    await vi.waitFor(() =>
      expect(pageTitles(root)).toStrictEqual(["第3页作品"])
    );

    // Now even if first request somehow resolves late, it must not overwrite page 3
    await act(async () => {
      firstPending.resolve(
        Response.json(
          {
            err: "ok",
            more_html: makeCommonItemsHtml([
              {
                href: "https://movie.douban.com/subject/6/",
                title: "第2页陈旧作品",
              },
            ]),
            total: 15,
          },
          { status: 200 }
        )
      );
      await Promise.resolve();
    });

    expect({
      indicator: root.querySelector(".atv-pagination-indicator")?.textContent,
      titles: pageTitles(root),
    }).toStrictEqual({
      indicator: "3 / 3",
      titles: ["第3页作品"],
    });
  });

  it("preserves current visible items on error, shows inline retry, and recovers cleanly", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        Response.json({ err: "rate_limited" }, { status: 200 })
      )
      .mockResolvedValueOnce(
        Response.json(
          {
            err: "ok",
            more_html: makeCommonItemsHtml([
              {
                href: "https://movie.douban.com/subject/6/",
                title: "恢复后的作品",
              },
            ]),
            total: 12,
          },
          { status: 200 }
        )
      );

    const root = renderIntoRoot(
      <CommonTastesSection
        common={{
          catId: "",
          items: [
            {
              cover: "https://img9.doubanio.com/p1.webp",
              href: "https://movie.douban.com/subject/1/",
              isDefaultCover: false,
              kind: "movie",
              mediaForm: null,
              subtitle: null,
              title: "初始作品",
            },
          ],
          totalCount: 12,
          uid: "54654285",
        }}
      />
    );

    const nextBtn = root.querySelector<HTMLButtonElement>(
      'button[aria-label="下一组"]'
    );
    nextBtn?.click();
    await vi.waitFor(() =>
      expect(root.querySelector(".atv-people-shelf-retry")).not.toBeNull()
    );

    // Current visible items preserved, inline error & retry shown
    const retryBtn = root.querySelector<HTMLButtonElement>(
      ".atv-people-shelf-retry"
    );
    expect({
      hasAlert: Boolean(root.querySelector('[role="alert"]')),
      indicator: root.querySelector(".atv-pagination-indicator")?.textContent,
      retryText: retryBtn?.textContent,
      titles: pageTitles(root),
    }).toStrictEqual({
      hasAlert: true,
      indicator: "1 / 3",
      retryText: "重试",
      titles: ["初始作品"],
    });

    // Retry succeeds and loads page 2
    retryBtn?.click();
    await vi.waitFor(() =>
      expect(pageTitles(root)).toStrictEqual(["恢复后的作品"])
    );

    expect({
      fetchCalls: fetchSpy.mock.calls.length,
      hasAlert: Boolean(root.querySelector('[role="alert"]')),
      indicator: root.querySelector(".atv-pagination-indicator")?.textContent,
    }).toStrictEqual({
      fetchCalls: 2,
      hasAlert: false,
      indicator: "2 / 3",
    });
  });

  it("omits pager when totalPages <= 1 and sets aria-live without redundant aria-disabled", () => {
    const singlePageRoot = renderIntoRoot(
      <CommonTastesSection
        common={{
          catId: "1001",
          items: [
            {
              cover: "https://img9.doubanio.com/p1.webp",
              href: "https://movie.douban.com/subject/1/",
              isDefaultCover: false,
              kind: "movie",
              mediaForm: null,
              subtitle: null,
              title: "单页作品",
            },
          ],
          totalCount: 5,
          uid: "54654285",
        }}
      />
    );
    expect(singlePageRoot.querySelector(".atv-people-common-pager")).toBeNull();

    const multiPageRoot = renderIntoRoot(
      <CommonTastesSection
        common={{
          catId: "1001",
          items: [
            {
              cover: "https://img9.doubanio.com/p1.webp",
              href: "https://movie.douban.com/subject/1/",
              isDefaultCover: false,
              kind: "movie",
              mediaForm: null,
              subtitle: null,
              title: "首页作品",
            },
          ],
          totalCount: 12,
          uid: "54654285",
        }}
      />
    );
    const prevBtn = multiPageRoot.querySelector<HTMLButtonElement>(
      'button[aria-label="上一组"]'
    );
    const nextBtn = multiPageRoot.querySelector<HTMLButtonElement>(
      'button[aria-label="下一组"]'
    );
    const indicator = multiPageRoot.querySelector(".atv-pagination-indicator");
    expect({
      indicatorLive: indicator?.getAttribute("aria-live"),
      nextAriaDisabled: nextBtn?.getAttribute("aria-disabled"),
      prevAriaDisabled: prevBtn?.getAttribute("aria-disabled"),
      prevDisabled: prevBtn?.disabled,
    }).toStrictEqual({
      indicatorLive: "polite",
      nextAriaDisabled: null,
      prevAriaDisabled: null,
      prevDisabled: true,
    });
  });

  it("aborts in-flight fetch and clears fade timer on unmount", async () => {
    vi.useFakeTimers();
    const pending = Promise.withResolvers<Response>();
    let capturedSignal: AbortSignal | null | undefined;

    vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
      capturedSignal = init?.signal;
      return pending.promise;
    });

    const common = {
      catId: "1001",
      items: [
        {
          cover: "https://img9.doubanio.com/p1.webp",
          href: "https://movie.douban.com/subject/1/",
          isDefaultCover: false,
          kind: "movie" as const,
          mediaForm: null,
          subtitle: null,
          title: "第一页",
        },
      ],
      totalCount: 12,
      uid: "54654285",
    };

    const root1 = renderIntoRoot(<CommonTastesSection common={common} />);
    const nextBtn1 = root1.querySelector<HTMLButtonElement>(
      'button[aria-label="下一组"]'
    );
    act(() => {
      nextBtn1?.click();
    });
    expect(capturedSignal?.aborted).toBeFalsy();

    act(() => {
      render(null, root1);
    });
    expect(capturedSignal?.aborted).toBeTruthy();

    // Also test fade timer cleanup on unmount after cache hit
    vi.restoreAllMocks();
    const clearSpy = vi.spyOn(window, "clearTimeout");
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json(
        {
          err: "ok",
          more_html: makeCommonItemsHtml([
            { href: "https://movie.douban.com/subject/6/", title: "第二页" },
          ]),
          total: "12",
        },
        { status: 200 }
      )
    );

    const root2 = renderIntoRoot(<CommonTastesSection common={common} />);
    const prevBtn2 = root2.querySelector<HTMLButtonElement>(
      'button[aria-label="上一组"]'
    );
    const nextBtn2 = root2.querySelector<HTMLButtonElement>(
      'button[aria-label="下一组"]'
    );

    nextBtn2?.click();
    await vi.waitFor(() => expect(pageTitles(root2)).toStrictEqual(["第二页"]));

    act(() => {
      prevBtn2?.click();
    });
    clearSpy.mockClear();
    act(() => {
      render(null, root2);
    });
    expect(clearSpy).toHaveBeenCalledOnce();
  });

  it("preserves current shelf items on non-OK HTTP status and empty ok payload when total > start", async () => {
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("Server Error", { status: 500 }))
      .mockResolvedValueOnce(
        Response.json(
          {
            err: "ok",
            more_html: "",
            total: "12",
          },
          { status: 200 }
        )
      );

    const root = renderIntoRoot(
      <CommonTastesSection
        common={{
          catId: "",
          items: [
            {
              cover: "https://img9.doubanio.com/p1.webp",
              href: "https://movie.douban.com/subject/1/",
              isDefaultCover: false,
              kind: "movie",
              mediaForm: null,
              subtitle: null,
              title: "保留作品",
            },
          ],
          totalCount: 12,
          uid: "54654285",
        }}
      />
    );

    const nextBtn = root.querySelector<HTMLButtonElement>(
      'button[aria-label="下一组"]'
    );
    nextBtn?.click();
    await vi.waitFor(() =>
      expect(root.querySelector(".atv-people-shelf-retry")).not.toBeNull()
    );
    expect({
      errorText: root.querySelector(".atv-people-shelf-error-text")
        ?.textContent,
      titles: pageTitles(root),
    }).toStrictEqual({
      errorText: "共同喜好请求失败（500）",
      titles: ["保留作品"],
    });

    // Retry returns err: "ok" with empty items while total > start -> still treated as failed
    root.querySelector<HTMLButtonElement>(".atv-people-shelf-retry")?.click();
    await vi.waitFor(() =>
      expect(
        root.querySelector(".atv-people-shelf-error-text")?.textContent
      ).not.toBe("共同喜好请求失败（500）")
    );
    expect({
      hasAlert: Boolean(root.querySelector('[role="alert"]')),
      titles: pageTitles(root),
    }).toStrictEqual({
      hasAlert: true,
      titles: ["保留作品"],
    });
  });

  it("clamps page indicator cleanly when live total shrinks below target page", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      Response.json(
        {
          err: "ok",
          more_html: makeCommonItemsHtml([
            {
              href: "https://movie.douban.com/subject/6/",
              title: "第2页缩水后作品",
            },
          ]),
          total: "5",
        },
        { status: 200 }
      )
    );

    const root = renderIntoRoot(
      <CommonTastesSection
        common={{
          catId: "1001",
          items: [
            {
              cover: "https://img9.doubanio.com/p1.webp",
              href: "https://movie.douban.com/subject/1/",
              isDefaultCover: false,
              kind: "movie",
              mediaForm: null,
              subtitle: null,
              title: "第1页作品",
            },
          ],
          totalCount: 15,
          uid: "54654285",
        }}
      />
    );

    const nextBtn = root.querySelector<HTMLButtonElement>(
      'button[aria-label="下一组"]'
    );
    nextBtn?.click();
    await vi.waitFor(() =>
      expect(pageTitles(root)).toStrictEqual(["第2页缩水后作品"])
    );

    expect({
      countMeta: root.querySelector(".atv-section-h-meta")?.textContent,
      pager: root.querySelector(".atv-people-common-pager"),
    }).toStrictEqual({
      countMeta: "5",
      pager: null,
    });

    // Also verify clamping when jumping to page 2 (total 15 -> 8, max page 1 -> "2 / 2")
    vi.restoreAllMocks();
    const pending1 = Promise.withResolvers<Response>();
    const pending2 = Promise.withResolvers<Response>();
    let callIdx = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(() => {
      callIdx += 1;
      return callIdx === 1 ? pending1.promise : pending2.promise;
    });
    const root2 = renderIntoRoot(
      <CommonTastesSection
        common={{
          catId: "1001",
          items: [
            {
              cover: "https://img9.doubanio.com/p1.webp",
              href: "https://movie.douban.com/subject/1/",
              isDefaultCover: false,
              kind: "movie",
              mediaForm: null,
              subtitle: null,
              title: "第1页",
            },
          ],
          totalCount: 15,
          uid: "54654285",
        }}
      />
    );
    const nextBtn2 = root2.querySelector<HTMLButtonElement>(
      'button[aria-label="下一组"]'
    );
    act(() => {
      nextBtn2?.click();
      nextBtn2?.click();
    });
    pending2.resolve(
      Response.json(
        {
          err: "ok",
          more_html: makeCommonItemsHtml([
            { href: "https://movie.douban.com/subject/7/", title: "缩水第2页" },
          ]),
          total: 8,
        },
        { status: 200 }
      )
    );
    await vi.waitFor(() =>
      expect(pageTitles(root2)).toStrictEqual(["缩水第2页"])
    );
    expect(root2.querySelector(".atv-pagination-indicator")?.textContent).toBe(
      "2 / 2"
    );
  });
});
