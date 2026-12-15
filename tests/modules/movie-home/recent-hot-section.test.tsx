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
describe(RecentHotSection, () => {
  afterEach(() => {
    render(null, root);
    root.remove();
    vi.restoreAllMocks();
  });

  it("promotes only the first two TV entries on each page and preserves pager focus", () => {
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
    mount(section);
    expect(root.querySelector("[data-sheen]")).toBeNull();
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
