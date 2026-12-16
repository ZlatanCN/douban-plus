import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import * as recent from "@/modules/movie-home/api/recent-hot";
import type { MovieHomeRecentHotSection } from "@/modules/movie-home/domain";
import { RecentHotSection } from "@/modules/movie-home/presentation/recent-hot-section";

const section: MovieHomeRecentHotSection = {
  kind: "movie",
  title: "最近热门电影",
  initialTag: "热门",
  more: { href: "/explore", label: "更多" },
  tags: [
    { label: "热门", category: "热门", type: "全部" },
    { label: "最新", category: "最新", type: "全部" },
  ],
  items: Array.from({ length: 50 }, (_, i) => ({
    title: `作品${i}`,
    href: `/subject/${i}/`,
    poster: null,
    rating: null,
    isNew: false,
    episodesInfo: null,
  })),
};
const root = document.createElement("div");
const mount = (data: MovieHomeRecentHotSection) => {
  document.body.append(root);
  act(() => render(<RecentHotSection section={data} />, root));
};
const button = (selector: string) => {
  const element = root.querySelector<HTMLButtonElement>(selector);
  if (!element) {
    throw new Error(selector);
  }
  return element;
};
const assertLoadingLeads = () => {
  expect(root.querySelector(".atv-datum-index")?.textContent).toBe("01");
  expect(
    root.querySelectorAll(
      '[data-density="loading"] [aria-busy="true"] .atv-sr-only'
    )
  ).toHaveLength(2);
  expect(
    root.querySelector(".atv-broadcast-aura")?.getAttribute("referrerpolicy")
  ).toBe("no-referrer");
};
const assertReadyLeads = () => {
  expect(root.querySelector(".atv-meta-credits")?.textContent).toBe(
    "克里斯托弗·J·伯恩 等执导·甲、乙、丙"
  );
  expect(
    root.querySelector(".atv-meta-credits strong, .atv-colophon-lead strong")
  ).toBeNull();
  expect(root.querySelector(".atv-quote-byline")?.textContent).toBe("小明");
  expect(root.querySelector(".atv-datum-spec")?.textContent).toBe(
    "26集全 · 45分钟"
  );
  expect(
    root.querySelector('[data-density="compact"] .atv-colophon-lead')
      ?.textContent
  ).toBe("张黎 执导·甲、乙、丙");
};
describe(RecentHotSection, () => {
  afterEach(() => {
    render(null, root);
    root.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("enriches just the visible TV leads, cancels stale pages and revisits without shimmer", async () => {
    const request = vi.fn<
      (url: string, init: RequestInit) => Promise<Response>
    >((url: string, _init: RequestInit) => {
      const id = new URL(url).searchParams.get("subject_id");
      if (id === "711") {
        return Promise.withResolvers<Response>().promise;
      }
      if (id === "710") {
        return Promise.reject(new Error("offline"));
      }
      return Promise.resolve(
        Response.json({
          r: 0,
          subject: {
            release_year: 2026,
            duration: "45分钟",
            playable: true,
            types: ["剧情", "古装"],
            region: "中国大陆",
            directors:
              id === "700"
                ? [
                    "克里斯托弗·J·伯恩",
                    "甘加·蒙泰罗",
                    "文森佐·纳塔利",
                    "特里·马塔拉斯",
                  ]
                : ["张黎"],
            actors: ["甲", "乙", "丙", "丁"],
            short_comment:
              id === "700" ? { author: "小明", content: "一段影评" } : null,
          },
        })
      );
    });
    vi.stubGlobal("fetch", request);
    const items = section.items.map((item, i) => ({
      ...item,
      href: `/subject/${700 + i}/`,
      poster: "https://img2.doubanio.com/a.jpg",
      episodesInfo: "26集全",
    }));
    mount({ ...section, items, kind: "tv" });
    const ranks = () =>
      Array.from(
        root.querySelectorAll(".atv-datum-index"),
        (node) => node.textContent
      );
    assertLoadingLeads();
    await vi.waitFor(() =>
      expect(root.querySelector(".atv-quote-body")?.textContent).toBe(
        "一段影评"
      )
    );

    assertReadyLeads();
    act(() => button('[aria-label="下一组"]').click());
    expect(ranks()).toStrictEqual(["11", "12"]);
    await vi.waitFor(() =>
      expect(
        root.querySelector('[data-density="minimal"] .atv-colophon-lead')
          ?.textContent
      ).toBe("26集全")
    );
    act(() => button('[aria-label="上一组"]').click());
    expect(request.mock.calls[3]?.[1].signal?.aborted).toBeTruthy();
    expect(root.querySelector('[data-density="loading"]')).toBeNull();
    expect(
      request.mock.calls.map(([url]) =>
        new URL(url).searchParams.get("subject_id")
      )
    ).toStrictEqual(["700", "701", "710", "711"]);
  });

  it("cancels both abstracts as soon as a category is selected and resumes on return", async () => {
    const pending = Promise.withResolvers<Response>();
    const request = vi
      .fn<typeof globalThis.fetch>()
      .mockReturnValue(pending.promise);
    vi.stubGlobal("fetch", request);
    vi.spyOn(recent, "fetchRecentHotItems").mockReturnValue(
      Promise.withResolvers<never>().promise
    );
    const items = section.items.map((item, i) => ({
      ...item,
      href: `/subject/${900 + i}/`,
    }));
    mount({ ...section, items, kind: "tv" });
    expect(request).toHaveBeenCalledTimes(2);
    act(() => button('[aria-pressed="false"]').click());
    await vi.waitFor(() =>
      expect(
        request.mock.calls.map(([, init]) => init?.signal?.aborted)
      ).toStrictEqual([true, true])
    );
    act(() => button('[aria-pressed="false"]').click());
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(4));
  });

  it("promotes only the first two TV entries on each page and preserves pager focus", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof globalThis.fetch>().mockRejectedValue(new Error("offline"))
    );
    mount({ ...section, kind: "tv", title: "最近热门电视剧" });
    const leads = () =>
      Array.from(
        root.querySelectorAll("[data-sheen] h3"),
        (title) => title.textContent
      );
    expect(leads()).toStrictEqual(["作品0", "作品1"]);
    const next = button('[aria-label="下一组"]');
    next.focus();
    act(() => next.click());
    expect(document.activeElement).toBe(next);
    expect(leads()).toStrictEqual(["作品10", "作品11"]);
    expect(root.querySelector('[data-direction="next"]')).not.toBeNull();
    act(() => button('[aria-label="上一组"]').click());
    expect(root.querySelector('[data-direction="prev"]')).not.toBeNull();
  });

  it("keeps the movie wall on failure and retries the requested category", async () => {
    const fetch = vi
      .spyOn(recent, "fetchRecentHotItems")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(section.items.slice(20, 21));
    const abstracts = vi.fn<typeof globalThis.fetch>();
    vi.stubGlobal("fetch", abstracts);
    mount(section);
    expect([
      root.querySelector("[data-sheen]"),
      abstracts.mock.calls.length,
    ]).toStrictEqual([null, 0]);
    act(() => button('[aria-pressed="false"]').click());
    await vi.waitFor(() =>
      expect(root.querySelector('[aria-label="重试"]')).not.toBeNull()
    );
    expect(root.querySelector("h3")?.textContent).toBe("作品0");
    act(() => button('[aria-label="重试"]').click());
    await vi.waitFor(() =>
      expect(root.querySelector("h3")?.textContent).toBe("作品20")
    );

    expect(fetch.mock.calls[1]?.[1]).toStrictEqual(section.tags[1]);
    expect(root.querySelector('[data-active="true"]')?.textContent).toBe(
      "最新"
    );

    expect(
      root.querySelector<HTMLAnchorElement>("a.atv-section-more")?.href
    ).toContain(encodeURIComponent("最新"));
  });

  it("shows skeletons on first load and replaces them with the empty state", async () => {
    const request = Promise.withResolvers<[]>();
    vi.spyOn(recent, "fetchRecentHotItems").mockReturnValue(request.promise);
    mount({ ...section, items: [] });
    expect(
      root.querySelector('[aria-busy="true"] .atv-skeleton-block')
    ).not.toBeNull();
    await act(async () => {
      request.resolve([]);
      await request.promise;
    });
    expect(root.querySelector(".atv-skeleton-block")).toBeNull();
    expect(root.textContent).toContain("这个分类暂时没有内容");
  });
});
