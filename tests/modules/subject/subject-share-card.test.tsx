import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { RatingResultMap } from "@/modules/subject/resolve/types";
import { SubjectPage } from "@/modules/subject/runtime/subject-page";
import {
  buildShareCardWork,
  DEFAULT_SHARE_PALETTE,
  defaultShareCardQuote,
  extractAmbientPaletteFromPixels,
} from "@/modules/subject/social/share-card-data";
import type { ShareCardWork } from "@/modules/subject/social/share-card-data";
import * as shareCardMedia from "@/modules/subject/social/share-card-media";
import { renderShareCard } from "@/modules/subject/social/share-card-renderer";
import { SubjectShareCardModal } from "@/modules/subject/social/subject-share-card-modal";
import { SubjectSharePopover } from "@/modules/subject/social/subject-share-popover";
import * as requestUtils from "@/shared/utils/request";

import { renderIntoRoot } from "../../helpers/render";
import { makeData } from "../../runtime/subject-runtime-test-utils";

const createCanvasSpy = () => {
  const texts: string[] = [];
  let drawnImages = 0;
  let fillRects = 0;
  const gradient = { addColorStop: vi.fn<() => void>() };
  const ctx = {
    arc: vi.fn<() => void>(),
    arcTo: vi.fn<() => void>(),
    beginPath: vi.fn<() => void>(),
    clearRect: vi.fn<() => void>(),
    clip: vi.fn<() => void>(),
    closePath: vi.fn<() => void>(),
    createLinearGradient: vi.fn<() => typeof gradient>(() => gradient),
    createRadialGradient: vi.fn<() => typeof gradient>(() => gradient),
    drawImage: vi.fn<() => void>(() => {
      drawnImages += 1;
    }),
    fill: vi.fn<() => void>(),
    fillRect: vi.fn<() => void>(() => {
      fillRects += 1;
    }),
    fillStyle: "",
    fillText: vi.fn<(text: string) => void>((text) => {
      texts.push(text);
    }),
    font: "",
    globalAlpha: 1,
    lineTo: vi.fn<() => void>(),
    lineWidth: 1,
    measureText: vi.fn<(text: string) => { width: number }>((text) => ({
      width: text.length * 14,
    })),
    moveTo: vi.fn<() => void>(),
    rect: vi.fn<() => void>(),
    restore: vi.fn<() => void>(),
    save: vi.fn<() => void>(),
    setLineDash: vi.fn<() => void>(),
    shadowBlur: 0,
    shadowColor: "",
    shadowOffsetY: 0,
    stroke: vi.fn<() => void>(),
    strokeStyle: "",
    textAlign: "left" as CanvasTextAlign,
    textBaseline: "alphabetic" as CanvasTextBaseline,
  };
  const canvas = {
    getContext: vi.fn<() => typeof ctx>(() => ctx),
    height: 0,
    width: 0,
  } as unknown as HTMLCanvasElement;

  return {
    canvas,
    getdrawnImages: () => drawnImages,
    getFillRects: () => fillRects,
    getJoinedText: () => texts.join(""),
    reset: () => {
      texts.length = 0;
      drawnImages = 0;
      fillRects = 0;
    },
  };
};

const createMockImage = function createMockImage() {
  const target = new EventTarget();
  let srcValue = "";
  Object.defineProperty(target, "width", { value: 600 });
  Object.defineProperty(target, "height", { value: 900 });
  Object.defineProperty(target, "naturalWidth", { value: 600 });
  Object.defineProperty(target, "naturalHeight", { value: 900 });
  Object.defineProperty(target, "src", {
    get: () => srcValue,
    set: (value: string) => {
      srcValue = value;
      queueMicrotask(() => target.dispatchEvent(new Event("load")));
    },
  });
  return target as unknown as HTMLImageElement;
};

const createMockClipboardItem = function createMockClipboardItem(
  items: Record<string, Blob>
) {
  return { items };
};

const sampleWork: ShareCardWork = {
  country: "美国",
  director: "丹尼斯·维伦纽瓦",
  douban: { count: "797,346", score: "7.7" },
  external: [
    { label: "IMDb", score: "8.0" },
    { label: "烂番茄", score: "83%" },
  ],
  genres: ["剧情", "科幻", "冒险"],
  interest: {
    comment: "大银幕宿命史诗，沙虫破沙。",
    date: "2026-12-08",
    stars: 4,
    statusLabel: "看过",
  },
  kindLabel: "电影",
  originalTitle: "Dune",
  rankLabel: "No.26 美国科幻片榜",
  runtime: "156分钟",
  subjectId: "3001114",
  tagline: "少年保罗踏上厄拉科斯星。",
  title: "沙丘",
  url: "https://movie.douban.com/subject/3001114/",
  year: "2021",
};

describe("share-card-data", () => {
  it("maps movie metadata, external ratings, and logged-in watch impression", () => {
    const data = makeData({
      info: {
        aliases: "",
        cast: [],
        country: "美国",
        director: [{ href: "/personage/1/", text: "丹尼斯·维伦纽瓦" }],
        episodeRuntime: "",
        episodes: "",
        firstAired: "",
        genres: ["剧情", "科幻", "冒险", "动作"],
        imdb: "tt1160419",
        language: "英语",
        releaseDate: "2021-10-22",
        runtime: "156分钟 / 160分钟(导演剪辑版)",
        seasons: "",
        writers: [],
      },
      interest: {
        ck: "JmKD",
        comment: "大银幕宿命史诗",
        date: "2026-12-08",
        hasWatching: false,
        loggedIn: true,
        marked: true,
        rating: 4,
        status: "collect",
        tags: [],
        usefulCount: "",
      },
      poster:
        "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p1.jpg",
      rankLabel: {
        href: "/chart",
        position: "No.26",
        title: "美国科幻片榜",
      },
      rating: { count: 797_346, score: 7.7 },
      subjectId: "3001114",
      summary: "天赋异禀的少年保罗踏上厄拉科斯星。",
      title: {
        full: "沙丘 Dune",
        original: "Dune",
        primary: "沙丘",
        seasonLabel: "",
      },
      year: "2021",
    });

    const externalRatings: RatingResultMap = {
      imdb: {
        diagnostic: null,
        rating: {
          rating: {
            count: 1_107_069,
            score: 8,
          },
          sourceUrl: "https://www.imdb.com/title/tt1160419/",
          title: "Dune",
        },
        status: "resolved",
      },
      serializd: { diagnostic: null, rating: null, status: "resolved" },
      letterboxd: {
        diagnostic: null,
        rating: null,
        status: "resolved",
      },
      mc: {
        diagnostic: null,
        rating: {
          audience: null,
          critics: { displayScore: "74", reviewCount: 68, score: 74 },
          fetchedAt: 0,
          object: {
            kind: "movie",
            metacriticId: "dune",
            season: null,
            seriesId: null,
            seriesMetacriticId: null,
            subjectId: "3001114",
          },
          sourceUrl: "https://www.metacritic.com/movie/dune",
          stale: false,
        },
        status: "resolved",
      },
      rt: {
        diagnostic: null,
        rating: {
          audienceCount: null,
          audienceGroup: "all",
          audienceScore: 90,
          criticsCount: null,
          criticsScore: 83,
          fetchedAt: 0,
          object: { kind: "movie", rtId: "dune", subjectId: "3001114" },
          sourceUrl: "https://www.rottentomatoes.com/m/dune_2021",
          stale: false,
        },
        status: "resolved",
      },
    };

    const work = buildShareCardWork({
      data,
      externalRatings,
      interest: data.interest,
      shareUrl: "https://movie.douban.com/subject/3001114/",
    });

    expect(work).toMatchObject({
      director: "丹尼斯·维伦纽瓦",
      douban: { count: "797,346", score: "7.7" },
      external: [
        { label: "IMDb", score: "8.0" },
        { label: "烂番茄", score: "83%" },
        { label: "MC", score: "74" },
      ],
      genres: ["剧情", "科幻", "冒险"],
      interest: {
        comment: "大银幕宿命史诗",
        date: "2026-12-08",
        stars: 4,
        statusLabel: "看过",
      },
      originalTitle: "Dune",
      rankLabel: "No.26 美国科幻片榜",
      runtime: "156分钟",
      title: "沙丘",
    });
    expect(defaultShareCardQuote(work, true)).toBe("大银幕宿命史诗");
    expect(defaultShareCardQuote(work, false)).toBe(
      "天赋异禀的少年保罗踏上厄拉科斯星。"
    );
  });

  it("extracts warm/cool ambient palettes from RGBA pixels and falls back safely on empty pixels", () => {
    const amber = new Uint8ClampedArray([210, 128, 52, 255, 198, 120, 48, 255]);
    const derived = extractAmbientPaletteFromPixels(amber);

    expect(derived.deep).toMatch(/^#[0-9a-f]{6}$/u);
    expect(derived.accent).toMatch(/^#[0-9a-f]{6}$/u);
    expect(derived).not.toStrictEqual(
      extractAmbientPaletteFromPixels(new Uint8ClampedArray())
    );
  });
});

describe("share-card-renderer", () => {
  it("renders noir style with high-DPI dimensions, artwork, and personal watch mark", () => {
    const spy = createCanvasSpy();
    const posterStub = {
      height: 900,
      width: 600,
    } as unknown as HTMLCanvasElement;

    renderShareCard(spy.canvas, {
      customQuote: null,
      palette: DEFAULT_SHARE_PALETTE,
      posterSource: posterStub,
      showExternal: true,
      showPersonal: true,
      showQr: true,
      style: "noir",
      work: sampleWork,
    });
    expect(spy.canvas.width).toBe(1080);
    expect(spy.canvas.height).toBe(1620);
    expect(spy.getdrawnImages()).toBe(1);
    expect(spy.getJoinedText()).toContain("沙丘");
    expect(spy.getJoinedText()).toContain("看过");
  });

  it("renders gallery fallback cover without poster, score, or QR", () => {
    const spy = createCanvasSpy();
    renderShareCard(spy.canvas, {
      customQuote: null,
      palette: DEFAULT_SHARE_PALETTE,
      posterSource: null,
      showExternal: false,
      showPersonal: false,
      showQr: true,
      style: "gallery",
      work: sampleWork,
    });
    const rectsWithQr = spy.getFillRects();

    spy.reset();
    renderShareCard(spy.canvas, {
      customQuote: "",
      palette: DEFAULT_SHARE_PALETTE,
      posterSource: null,
      showExternal: false,
      showPersonal: false,
      showQr: false,
      style: "gallery",
      work: { ...sampleWork, douban: null },
    });
    expect(spy.canvas.height).toBe(1620);
    expect(spy.getdrawnImages()).toBe(0);
    expect(spy.getFillRects()).toBeLessThan(rectsWithQr);
    expect(spy.getJoinedText()).toContain("暂无评分");
  });

  it("renders ticket stub proportions with custom quote override and optical hanging CJK quotes", () => {
    const spy = createCanvasSpy();
    renderShareCard(spy.canvas, {
      customQuote: "「影院体验无可替代」",
      palette: DEFAULT_SHARE_PALETTE,
      posterSource: null,
      showExternal: true,
      showPersonal: true,
      showQr: true,
      style: "ticket",
      work: sampleWork,
    });
    expect(spy.canvas.height).toBe(1560);
    expect(spy.getJoinedText()).toContain("「影院体验无可替代」");
    expect(spy.getJoinedText()).not.toContain("“「");
    expect(spy.getJoinedText()).toContain("3001114");
  });
});

describe("share-card-media", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("loads poster blobs via GM transport without CORS canvas taint and disposes cleanly", async () => {
    const fakeBlob = new Blob(["png"], { type: "image/png" });
    vi.spyOn(requestUtils, "gmGetBlob").mockResolvedValueOnce(fakeBlob);
    const createUrl = vi
      .spyOn(URL, "createObjectURL")
      .mockReturnValue("blob:https://movie.douban.com/poster-1");
    const revokeUrl = vi
      .spyOn(URL, "revokeObjectURL")
      .mockImplementation(vi.fn<() => void>());

    const OriginalImage = globalThis.Image;
    vi.stubGlobal("Image", createMockImage);

    try {
      const loaded = await shareCardMedia.loadPosterSource(
        "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p1.jpg"
      );
      expect(loaded?.source.width).toBe(600);
      expect(createUrl).toHaveBeenCalledWith(fakeBlob);
      loaded?.dispose();
      expect(revokeUrl).toHaveBeenCalledWith(
        "blob:https://movie.douban.com/poster-1"
      );
    } finally {
      vi.stubGlobal("Image", OriginalImage);
    }
  });

  it("returns null gracefully when GM blob loading fails", async () => {
    vi.spyOn(requestUtils, "gmGetBlob").mockRejectedValue(new Error("net"));

    await expect(
      shareCardMedia.loadPosterSource("https://img9.doubanio.com/missing.jpg")
    ).resolves.toBeNull();
  });

  it("injects share-card webfont stylesheet idempotently and exports PNG blobs", async () => {
    await shareCardMedia.ensureShareCardFonts(document);
    await shareCardMedia.ensureShareCardFonts(document);
    expect(
      document.querySelectorAll('link[data-atv-share-fonts="true"]')
    ).toHaveLength(1);

    const fakeBlob = new Blob(["png-bytes"], { type: "image/png" });
    const fakeCanvas = {
      toBlob: (listener: (blob: Blob | null) => void) => listener(fakeBlob),
    } as unknown as HTMLCanvasElement;

    const writeMock = vi.fn<() => Promise<void>>().mockResolvedValueOnce();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { write: writeMock },
    });
    vi.stubGlobal("ClipboardItem", createMockClipboardItem);

    await shareCardMedia.copyShareCardImage(fakeCanvas);
    expect(writeMock).toHaveBeenCalledOnce();

    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:export");
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(vi.fn<() => void>());
    await shareCardMedia.saveShareCardImage(fakeCanvas, "沙丘-电影画报.png");
    expect(clickSpy).toHaveBeenCalledOnce();
  });
});

describe("SubjectSharePopover & SubjectShareCardModal", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exposes pure-icon Generate Share Card entry in SharePopover and triggers callback", async () => {
    const onOpenShareCard = vi.fn<() => void>();
    const onClose = vi.fn<() => void>();
    const root = renderIntoRoot(
      <SubjectSharePopover
        kindLabel="电影"
        onClose={onClose}
        onNotify={vi.fn<() => void>()}
        onOpenShareCard={onOpenShareCard}
        target={{
          desc: "沙漠史诗",
          pic: "",
          title: "沙丘",
          url: "https://movie.douban.com/subject/3001114/",
        }}
      />
    );

    try {
      const btn = root.querySelector<HTMLButtonElement>(
        'button[aria-label="生成分享图"]'
      );
      expect(btn).not.toBeNull();
      expect(root.querySelectorAll(".atv-share-channels button")).toHaveLength(
        5
      );

      await act(async () => {
        btn?.click();
        await Promise.resolve();
      });

      expect(onClose).toHaveBeenCalledOnce();
      expect(onOpenShareCard).toHaveBeenCalledOnce();
    } finally {
      render(null, root);
      root.remove();
    }
  });

  it("switches styles, updates quote counter, falls back cleanly when poster fails, and saves PNG", async () => {
    vi.spyOn(shareCardMedia, "loadPosterSource").mockResolvedValueOnce(null);
    vi.spyOn(shareCardMedia, "ensureShareCardFonts").mockResolvedValueOnce();
    const saveSpy = vi
      .spyOn(shareCardMedia, "saveShareCardImage")
      .mockResolvedValueOnce();

    const onNotify = vi.fn<(msg: string, isError?: boolean) => void>();
    const root = renderIntoRoot(
      <SubjectShareCardModal
        doc={document}
        loggedIn
        meta="2021 · 156分钟 · 美国"
        onClose={vi.fn<() => void>()}
        onNotify={onNotify}
        posterUrl="https://img9.doubanio.com/missing.jpg"
        work={sampleWork}
      />
    );

    try {
      await vi.waitFor(() =>
        expect(
          root.querySelector(".atv-share-card-notice")?.textContent
        ).toContain("纯排印典藏封面")
      );

      await act(async () => {
        root
          .querySelector<HTMLButtonElement>(
            '.atv-share-style-card[data-style="gallery"]'
          )
          ?.click();
        await Promise.resolve();
      });
      expect(
        root
          .querySelector('.atv-share-style-card[data-style="gallery"]')
          ?.getAttribute("aria-pressed")
      ).toBe("true");

      const textarea = root.querySelector<HTMLTextAreaElement>(
        "textarea#atv-share-card-quote"
      );
      if (!textarea) {
        throw new Error("Missing share card quote textarea");
      }
      await act(async () => {
        textarea.value = "周末二刷";
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
        await Promise.resolve();
      });
      expect(root.querySelector(".atv-share-card-counter")?.textContent).toBe(
        "4/48"
      );

      await act(async () => {
        root
          .querySelector<HTMLButtonElement>('button[data-card-save="true"]')
          ?.click();
        await Promise.resolve();
      });
      expect(saveSpy).toHaveBeenCalledWith(
        expect.anything(),
        "沙丘-gallery-分享卡.png"
      );
      expect(onNotify).toHaveBeenCalledWith("已保存高清分享图");
    } finally {
      render(null, root);
      root.remove();
    }
  });

  it("retries the failing save action instead of triggering copy on alert retry", async () => {
    vi.spyOn(shareCardMedia, "loadPosterSource").mockResolvedValueOnce(null);
    vi.spyOn(shareCardMedia, "ensureShareCardFonts").mockResolvedValueOnce();
    const saveSpy = vi
      .spyOn(shareCardMedia, "saveShareCardImage")
      .mockRejectedValueOnce(new Error("disk-full"))
      .mockResolvedValueOnce();
    const copySpy = vi.spyOn(shareCardMedia, "copyShareCardImage");

    const root = renderIntoRoot(
      <SubjectShareCardModal
        doc={document}
        loggedIn
        meta="2021 · 156分钟 · 美国"
        onClose={vi.fn<() => void>()}
        onNotify={vi.fn<() => void>()}
        posterUrl="https://img9.doubanio.com/missing.jpg"
        work={sampleWork}
      />
    );

    try {
      await vi.waitFor(() =>
        expect(
          root.querySelector<HTMLButtonElement>('button[data-card-save="true"]')
            ?.disabled
        ).toBeFalsy()
      );

      await act(async () => {
        root
          .querySelector<HTMLButtonElement>('button[data-card-save="true"]')
          ?.click();
        await Promise.resolve();
      });
      expect(
        root.querySelector('.atv-share-card-error[role="alert"]')?.textContent
      ).toContain("保存分享图失败");

      await act(async () => {
        root
          .querySelector<HTMLButtonElement>(
            '.atv-share-card-error[role="alert"] button'
          )
          ?.click();
        await Promise.resolve();
      });
      expect(saveSpy).toHaveBeenCalledTimes(2);
      expect(copySpy).not.toHaveBeenCalled();
      expect(
        root.querySelector('.atv-share-card-error[role="alert"]')
      ).toBeNull();
    } finally {
      render(null, root);
      root.remove();
    }
  });

  it("opens SubjectShareCardModal from SubjectPage without requiring login", async () => {
    vi.spyOn(shareCardMedia, "loadPosterSource").mockResolvedValueOnce(null);
    vi.spyOn(shareCardMedia, "ensureShareCardFonts").mockResolvedValueOnce();
    const data = makeData({
      subjectId: "3001114",
      title: {
        full: "沙丘 Dune",
        original: "Dune",
        primary: "沙丘",
        seasonLabel: "",
      },
      year: "2021",
    });
    const runtime = {
      actions: {
        handleCommentVote: () => Promise.resolve({ ok: true }),
        handleReviewVote: () => Promise.resolve({ ok: true }),
        interestMarking: {
          fetch: () =>
            Promise.resolve({
              isPrivate: false,
              myTags: [],
              popularTags: [],
              shareToBroadcast: false,
              status: "none" as const,
              tags: [],
            }),
          post: () => Promise.resolve({ ok: false }),
          read: () => Promise.resolve(data.interest),
          remove: () => Promise.resolve({ ok: false }),
        },
      },
      episodes: [],
      externalRatings: null,
      firstBroadcastPlatform: null,
      navigationSections: [],
      photoResolution: { photos: [], status: "ready" as const },
      resolvedComments: [],
      series: [],
      summary: null,
    };

    const root = renderIntoRoot(
      <SubjectPage data={data} doc={document} runtime={runtime} />
    );

    try {
      await act(async () => {
        root
          .querySelector<HTMLButtonElement>(
            '.atv-hero-social-cluster button[aria-label="分享"]'
          )
          ?.click();
        await Promise.resolve();
      });
      await act(async () => {
        root
          .querySelector<HTMLButtonElement>('button[aria-label="生成分享图"]')
          ?.click();
        await Promise.resolve();
      });

      await vi.waitFor(() =>
        expect(
          root.querySelector("dialog#atv-subject-share-card-modal")
        ).not.toBeNull()
      );
      expect(root.querySelector("dialog#atv-login-modal")).toBeNull();
    } finally {
      render(null, root);
      root.remove();
    }
  });
});
