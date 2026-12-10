import { render } from "preact";
import { act } from "preact/test-utils";
import { assert, describe, expect, it, vi } from "vitest";

import type {
  HeroCallbacks,
  HeroData,
  InterestState,
  Photo,
} from "@/modules/subject/domain";
import { Hero } from "@/modules/subject/hero";
import { HeroActions } from "@/modules/subject/hero/hero-actions";
import {
  HeroBackground,
  pickStill,
} from "@/modules/subject/hero/hero-background";
import { HeroSummary } from "@/modules/subject/hero/hero-summary";

import { renderSingle } from "../../helpers/render";

const makePhoto = (overrides?: Partial<Photo>): Photo => ({
  hdUrl: "https://example.com/hd.jpg",
  link: "https://example.com/link",
  thumbUrl: "https://example.com/thumb.jpg",
  ...overrides,
});

const defaultInterest = {
  ck: "",
  comment: "",
  date: "",
  hasWatching: false,
  loggedIn: false,
  marked: false,
  rating: 0,
  status: "none" as const,
  tags: [] as string[],
  usefulCount: "",
};

const makeHeroData = (overrides?: Partial<HeroData>): HeroData => ({
  imdbId: null,
  info: {
    country: "",
    episodeRuntime: "",
    episodes: "",
    genres: ["剧情", "犯罪"],
    runtime: "142分钟",
    seasons: "",
  },
  interest: { ...defaultInterest },
  isTV: false,
  photos: [],
  poster: null,
  rankLabel: null,
  rating: { count: 2_000_000, score: 9.7 },
  subjectId: "1292052",
  summary: "Hope can set you free.",
  title: {
    full: "肖申克的救赎 / The Shawshank Redemption",
    original: "The Shawshank Redemption",
    primary: "肖申克的救赎",
    seasonLabel: "",
  },
  year: "1994",
  ...overrides,
});

const makeCallbacks = (): HeroCallbacks => ({
  handleOpenInterest: vi.fn<(interest: InterestState) => void>(),
});

describe(HeroBackground, () => {
  it("picks a deterministic still from the provided photos", () => {
    const photos = [
      makePhoto({ thumbUrl: "a.jpg" }),
      makePhoto({ thumbUrl: "b.jpg" }),
      makePhoto({ thumbUrl: "c.jpg" }),
    ];

    expect(pickStill([], "seed")).toBeNull();
    expect(pickStill(photos, "abc")).toBe(pickStill(photos, "abc"));
    expect(photos).toContain(pickStill(photos, "xyz"));
  });

  it("renders thumb and HD layers for stills", () => {
    const el = renderSingle(
      <HeroBackground
        photos={[makePhoto({ hdUrl: "https://example.com/hd-bg.jpg" })]}
        poster={null}
        subjectId="1292052"
      />
    );

    expect(el.className).toBe("atv-hero-bg");
    expect(el.querySelector("img.is-thumb")?.getAttribute("src")).toBe(
      "https://example.com/thumb.jpg"
    );
    expect(el.querySelector("img.is-hd")?.classList).not.toContain("is-loaded");
  });

  it("retries the HD still before fading it in", () => {
    const el = renderSingle(
      <HeroBackground
        photos={[
          makePhoto({
            hdUrl: "https://img3.doubanio.com/view/photo/l/public/p1.webp",
          }),
        ]}
        poster={null}
        subjectId="1292052"
      />
    );
    const hd = el.querySelector<HTMLImageElement>("img.is-hd");
    assert(hd);
    hd.dispatchEvent(new Event("error"));
    expect(hd.src).toBe(
      "https://img1.doubanio.com/view/photo/l/public/p1.webp"
    );
    Object.defineProperties(hd, {
      naturalHeight: { value: 1080 },
      naturalWidth: { value: 1920 },
    });
    act(() => {
      hd.dispatchEvent(new Event("load"));
    });
    expect(hd.classList).toContain("is-loaded");
  });

  it("uses the poster when no still is available", () => {
    const poster = renderSingle(
      <HeroBackground
        photos={[]}
        poster="https://example.com/poster.jpg"
        subjectId="1292052"
      />
    );
    expect(poster.querySelector("img.is-poster")?.getAttribute("src")).toBe(
      "https://example.com/poster.jpg"
    );
  });
});

describe(Hero, () => {
  it("renders title, original title and metadata", () => {
    const el = renderSingle(
      <Hero callbacks={makeCallbacks()} data={makeHeroData()} />
    );

    expect(el.className).toBe("atv-hero");
    expect(el.querySelector(".atv-hero-title")?.textContent).toBe(
      "肖申克的救赎"
    );
    expect(el.querySelector(".atv-hero-orig")?.textContent).toBe(
      "The Shawshank Redemption"
    );
    expect(el.querySelector(".atv-hero-meta")?.textContent).toContain("1994");
    expect(el.querySelector(".atv-rating-panel-score")?.textContent).toBe(
      "9.7"
    );
  });

  it("puts the season in the title instead of a separate meta part", () => {
    const el = renderSingle(
      <Hero
        callbacks={makeCallbacks()}
        data={makeHeroData({
          info: {
            country: "美国",
            episodeRuntime: "",
            episodes: "10",
            genres: ["剧情", "犯罪"],
            runtime: "",
            seasons: "3",
          },
          isTV: true,
          title: {
            full: "风骚律师 第三季 Better Call Saul Season 3",
            original: "Better Call Saul Season 3",
            primary: "风骚律师",
            seasonLabel: "第三季",
          },
          year: "2017",
        })}
      />
    );

    expect(el.querySelector(".atv-hero-title")?.textContent).toBe(
      "风骚律师 第三季"
    );
    const meta = el.querySelector(".atv-hero-meta")?.textContent ?? "";
    expect(meta).toContain("10集");
    expect(meta).not.toContain("季");
  });

  it("shows only the primary movie runtime in Hero meta with full runtime title and includes TV episode runtime alongside episodes", () => {
    const movie = renderSingle(
      <Hero
        callbacks={makeCallbacks()}
        data={makeHeroData({
          info: {
            country: "美国",
            episodeRuntime: "",
            episodes: "",
            genres: ["奇幻"],
            runtime: "201分钟 / 254分钟(加长版)",
            seasons: "",
          },
          year: "2003",
        })}
      />
    );
    const runtimeEl = movie.querySelector<HTMLElement>(".atv-meta-runtime");
    expect(runtimeEl?.textContent).toBe("201分钟");
    expect(runtimeEl?.getAttribute("title")).toBe(
      "完整片长：201分钟 / 254分钟(加长版)"
    );

    const tv = renderSingle(
      <Hero
        callbacks={makeCallbacks()}
        data={makeHeroData({
          info: {
            country: "美国",
            episodeRuntime: "50分钟",
            episodes: "10",
            genres: ["科幻"],
            runtime: "",
            seasons: "2",
          },
          isTV: true,
          year: "2025",
        })}
      />
    );
    const tvMeta = tv.querySelector(".atv-hero-meta")?.textContent ?? "";
    expect(tvMeta).toContain("10集");
    expect(tvMeta).toContain("50分钟");
  });

  it("renders actions and summary", () => {
    const el = renderSingle(
      <Hero callbacks={makeCallbacks()} data={makeHeroData()} />
    );

    expect(el.querySelector(".atv-actions")).not.toBeNull();
    expect(el.querySelector(".atv-hero-summary")?.textContent).toContain(
      "Hope can set you free."
    );
  });

  it("renders a runtime-supplied first-broadcast attribution", () => {
    const el = renderSingle(
      <Hero
        callbacks={makeCallbacks()}
        data={makeHeroData()}
        firstBroadcastPlatform="Apple TV+"
      />
    );

    expect(
      el.querySelector(".atv-hero-meta .atv-first-broadcast-platform")
    ).not.toBeNull();
  });

  it("renders a linked Douban collection rank when available", () => {
    const el = renderSingle(
      <Hero
        callbacks={makeCallbacks()}
        data={makeHeroData({
          rankLabel: {
            href: "https://m.douban.com/subject_collection/ECVACWVGI",
            position: "No.12",
            title: "高分经典美剧榜",
          },
        })}
      />
    );

    const rank = el.querySelector<HTMLAnchorElement>(".atv-rank-label");
    expect(rank?.textContent).toBe("No.12高分经典美剧榜");
    expect(rank?.href).toBe(
      "https://m.douban.com/subject_collection/ECVACWVGI"
    );
    expect(rank?.target).toBe("_blank");
    expect(rank?.getAttribute("aria-label")).toBe(
      "查看榜单：高分经典美剧榜，No.12"
    );
    expect({
      parent: rank?.parentElement?.className,
      previous: rank?.previousElementSibling?.className,
      next: rank?.nextElementSibling,
    }).toStrictEqual({
      parent: "atv-hero-meta",
      previous: "atv-meta-chips",
      next: null,
    });
  });

  it("routes logged-out actions to the interest callback with an action label", () => {
    const callbacks = makeCallbacks();
    const el = renderSingle(
      <Hero callbacks={callbacks} data={makeHeroData()} />
    );
    const buttons = el.querySelectorAll<HTMLButtonElement>(
      ".atv-actions button"
    );

    buttons[0]?.click();
    buttons[1]?.click();

    expect(callbacks.handleOpenInterest).toHaveBeenNthCalledWith(
      1,
      defaultInterest,
      { action: "标记想看", status: "wish" }
    );
    expect(callbacks.handleOpenInterest).toHaveBeenNthCalledWith(
      2,
      defaultInterest,
      { action: "标记看过", status: "collect" }
    );
  });

  it("preserves the selected status when a logged-in user starts a new mark", () => {
    const callbacks = makeCallbacks();
    const interest = { ...defaultInterest, loggedIn: true };
    const el = renderSingle(
      <Hero callbacks={callbacks} data={makeHeroData({ interest })} />
    );
    const buttons = el.querySelectorAll<HTMLButtonElement>(
      ".atv-actions button"
    );

    buttons[1]?.click();

    expect(callbacks.handleOpenInterest).toHaveBeenCalledWith(interest, {
      status: "collect",
    });
  });

  it("renders marked interest state and opens the interest modal callback", () => {
    const callbacks = makeCallbacks();
    const interest = {
      ...defaultInterest,
      comment: "年度最佳",
      date: "2026-07-08",
      loggedIn: true,
      marked: true,
      rating: 4,
      status: "collect" as const,
      tags: ["人生", "温情"],
      usefulCount: "12 有用",
    };
    const el = renderSingle(
      <Hero callbacks={callbacks} data={makeHeroData({ interest })} />
    );

    expect(el.querySelector(".atv-interest-badge")?.textContent).toContain(
      "看过"
    );
    expect(
      el.querySelector(".atv-interest-panel-comment")?.textContent
    ).toContain("年度最佳");
    const tags = el.querySelector(
      ".atv-interest-panel-header .atv-interest-panel-tags"
    );
    expect(tags?.textContent).toBe("人生 · 温情");
    expect(tags?.previousElementSibling?.classList).toContain(
      "atv-interest-panel-date"
    );
    el.querySelector<HTMLButtonElement>(".atv-interest-badge")?.click();
    expect(callbacks.handleOpenInterest).toHaveBeenCalledWith(interest);
  });

  it("replaces first-mark actions with the saved interest panel", async () => {
    const callbacks = makeCallbacks();
    const root = document.createElement("div");
    const unmarkedInterest = { ...defaultInterest, loggedIn: true };
    const markedInterest = {
      ...unmarkedInterest,
      comment: "年度最佳",
      marked: true,
      rating: 4,
      status: "collect" as const,
    };

    render(
      <HeroActions callbacks={callbacks} state={unmarkedInterest} />,
      root
    );
    expect(root.querySelector(".atv-interest-panel")).toBeNull();

    render(<HeroActions callbacks={callbacks} state={markedInterest} />, root);
    await Promise.resolve();

    expect(root.querySelector(".atv-interest-panel")).not.toBeNull();
    expect(root.querySelectorAll(".atv-actions > .atv-btn")).toHaveLength(0);
    expect(root.querySelector(".atv-interest-badge")?.textContent).toContain(
      "看过"
    );
    expect(root.querySelector(".atv-interest-panel-comment")?.textContent).toBe(
      '"年度最佳"'
    );
  });
});

describe(HeroSummary, () => {
  it("omits the popover trigger when the synopsis fits", () => {
    const el = renderSingle(<HeroSummary text="简短的简介" />);

    expect(el.querySelector(".atv-hero-teaser")?.textContent).toBe(
      "简短的简介"
    );
    expect(el.querySelector(".atv-info-popover-trigger")).toBeNull();
  });

  it("links the trigger to the full synopsis while keeping the preview clamped", () => {
    const scrollHeight = vi.spyOn(Element.prototype, "scrollHeight", "get");
    scrollHeight.mockReturnValue(120);
    try {
      const text = "这是一段较长的简介。".repeat(20);
      const el = document.createElement("div");
      act(() => render(<HeroSummary text={text} />, el));
      const popover = el.querySelector('[popover="auto"]');
      assert(popover);

      expect(el.querySelector(".atv-hero-teaser")?.classList).toContain(
        "is-clamped"
      );
      expect(
        el
          .querySelector(".atv-info-popover-trigger")
          ?.getAttribute("popovertarget")
      ).toBe(popover?.id);
      expect(
        popover?.querySelector(".atv-info-popover-body")?.textContent
      ).toBe(text);
    } finally {
      scrollHeight.mockRestore();
    }
  });
});
