import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HotMovies } from "@/modules/movie-home/presentation/hot-movies";

const mountStage = () => {
  const root = document.createElement("div");
  document.body.append(root);
  const movies = ["春天 Spring", "夏天", "秋天", "冬天", "雨天", "晴天"].map(
    (title, index) => ({
      title,
      poster: index === 1 ? null : `https://example.org/${index}.jpg`,
      rating: index === 1 ? null : "8",
      subjectHref: `/subject/${index}/`,
      ticketHref: index === 1 ? null : `/ticket/${index}/`,
    })
  );
  const onPageChange = vi.fn<(page: number) => void>();
  act(() => {
    render(
      <HotMovies
        data={{
          movies,
          nowPlaying: { href: "/now/", label: "正在热映" },
          upcoming: { href: "/later/", label: "即将上映" },
        }}
        initialPage={1}
        onPageChange={onPageChange}
      />,
      root
    );
  });
  const posters = [
    ...root.querySelectorAll<HTMLAnchorElement>(".atv-movie-home-poster"),
  ];
  return { root, posters, onPageChange };
};

describe("now playing spotlight", () => {
  afterEach(() => {
    for (const child of document.body.children) {
      render(null, child);
    }
    document.body.replaceChildren();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("waits for mouse intent and cancels a pending switch on paging", () => {
    vi.useFakeTimers();
    const { root, posters, onPageChange } = mountStage();
    const hover = () =>
      posters[1]
        .closest("article")
        ?.dispatchEvent(
          new PointerEvent("pointerenter", { pointerType: "mouse" })
        );
    hover();
    act(() => {
      vi.advanceTimersByTime(49);
    });
    expect(root.querySelector("h1")?.textContent).toBe("春天");
    act(() => {
      vi.advanceTimersByTime(1);
    });

    expect(root.querySelector("h1")?.textContent).toBe("夏天");
    hover();
    const next = root.querySelector<HTMLButtonElement>(".atv-movie-home-next");
    act(() => {
      next?.click();
    });
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(onPageChange).toHaveBeenCalledWith(2);
    expect(root.querySelector("h1")?.textContent).toBe("晴天");
    expect(root.querySelector(".atv-movie-home-next")).toBe(next);
  });

  it("moves keyboard focus with the spotlight and clears absent film metadata", () => {
    const { root, posters } = mountStage();
    expect(
      root.querySelector(".atv-movie-home-stage-copy")?.textContent
    ).toContain("春天8.0");
    act(() => {
      posters[0].focus();
      posters[0].dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })
      );
    });
    expect(document.activeElement).toBe(posters[1]);
    const copy = root.querySelector(".atv-movie-home-stage-copy");
    expect(copy?.textContent).toBe("夏天查看影片详情");
    expect(
      [...(copy?.querySelectorAll("a") ?? [])].map((a) =>
        a.getAttribute("href")
      )
    ).toStrictEqual(["/subject/1/"]);
    act(() => {
      posters[1].dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true })
      );
    });
    expect([
      document.activeElement,
      root
        .querySelector(".atv-movie-home-stage-copy a[title='选座购票']")
        ?.getAttribute("href"),
    ]).toStrictEqual([posters[0], "/ticket/0/"]);
  });
});
