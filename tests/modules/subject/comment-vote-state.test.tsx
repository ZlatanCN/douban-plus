import { render } from "preact";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Comment, DoubanData, InfoBlock } from "@/modules/subject/domain";
import { SubjectPage } from "@/modules/subject/runtime/subject-page";
import type { SubjectPageRuntime } from "@/modules/subject/runtime/types";

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = vi.fn<
    NonNullable<typeof globalThis.GM_xmlhttpRequest>
  >() as never;
});

const storeCommentVote = (
  key: string,
  value: unknown,
  expiresAt = Date.now() + 365 * 24 * 60 * 60 * 1000
): void => {
  localStorage.setItem(
    "atv:comment:vote",
    JSON.stringify([[key, { expiresAt, value }]])
  );
};

const makeInfoBlock = (overrides?: Partial<InfoBlock>): InfoBlock => ({
  aliases: "",
  cast: [],
  country: "",
  director: [],
  episodeRuntime: "",
  episodes: "",
  firstAired: "",
  genres: [],
  imdb: "",
  language: "",
  releaseDate: "",
  runtime: "",
  seasons: "",
  writers: [],
  ...overrides,
});

const makeComment = (overrides?: Partial<Comment>): Comment => ({
  avatar: "",
  cid: "c1",
  content: "A short comment that can open from the expand button.",
  link: "",
  name: "TestUser",
  ratingWord: "",
  stars: 0,
  time: "2024-01-15",
  voted: false,
  votes: 5,
  ...overrides,
});

const makeData = (overrides?: Partial<DoubanData>): DoubanData => ({
  awards: [],
  celebrities: [],
  comments: [makeComment()],
  discussions: { topics: [] },
  info: makeInfoBlock(),
  interest: {
    ck: "",
    comment: "",
    date: "",
    hasWatching: false,
    loggedIn: true,
    marked: false,
    rating: 0,
    status: "none",
    tags: [],
    usefulCount: "",
  },
  isTV: false,
  photos: [],
  poster: null,
  rankLabel: null,
  rating: null,
  recommendations: [],
  reviews: [],
  series: [],
  streaming: [],
  subjectId: "1292052",
  summary: "",
  title: { full: "Movie", original: "", primary: "Movie", seasonLabel: "" },
  trailers: [],
  year: "",
  ...overrides,
});

const makeRuntime = (
  voteComment: SubjectPageRuntime["actions"]["handleCommentVote"] = () =>
    Promise.resolve({ ok: true }),
  resolvedComments: Comment[] = [makeComment()]
): SubjectPageRuntime => ({
  actions: {
    handleCommentVote: voteComment,
    handleReviewVote: () => Promise.resolve({ ok: true }),
    interestMarking: {
      fetch: () =>
        Promise.resolve({
          isPrivate: false,
          myTags: [],
          popularTags: [],
          shareToBroadcast: false,
          status: "wish" as const,
          tags: [],
        }),
      post: () => Promise.resolve({ ok: false }),
      read: () => Promise.resolve(makeData().interest),
      remove: () => Promise.resolve({ ok: false }),
    },
  },
  episodes: [],
  externalRatings: null,
  firstBroadcastPlatform: null,
  navigationSections: [],
  photoResolution: { photos: [], status: "ready" },
  resolvedComments,
  series: [],
  summary: "",
});

const renderPage = (
  data: DoubanData = makeData(),
  runtime: SubjectPageRuntime = makeRuntime()
): HTMLElement => {
  const root = document.createElement("div");
  root.id = "atv-douban-root";
  render(<SubjectPage data={data} runtime={runtime} />, root);
  return root;
};

const openCommentModal = async (root: HTMLElement): Promise<HTMLElement> => {
  root.querySelector<HTMLButtonElement>(".atv-comment-expand")?.click();
  await Promise.resolve();
  const modal = root.querySelector<HTMLElement>("#atv-comment-overlay");
  expect(modal).not.toBeNull();
  return modal as HTMLElement;
};

const nativeComments = (rows: string, next = ""): string => `<main id="content">
  <h1>肖申克的救赎的短评</h1>
  <ul class="CommentTabs"><li class="is-active">看过(23)</li></ul>
  <div class="Comments-sortby"><span>热门</span><a href="?sort=time&amp;status=P">最新</a></div>
  <div id="comments">${rows}<div id="paginator">${next}</div></div>
</main>`;

const nativeCommentRow = (
  id: string,
  stars: number,
  content: string
): string => `
  <div class="comment-item" data-cid="${id}">
    <div class="comment-info"><a href="https://www.douban.com/people/qa/">测试用户</a>
      <span class="allstar${stars}0 rating"></span><time class="comment-time">2026-12-05</time>
    </div>
    <div class="comment-content"><span class="short">${content}</span></div>
    <span class="vote-count">5</span><a class="vote-comment">有用</a>
  </div>`;

const stubReducedMotion = (reduced = true): void => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    addEventListener: () => {},
    matches: reduced && query === "(prefers-reduced-motion: reduce)",
    media: query,
    removeEventListener: () => {},
  }));
};

describe("short-comment drawer on the subject page", () => {
  beforeEach(() => {
    stubReducedMotion(true);
  });

  it("uses the marking form to write a short comment and refreshes the open drawer on save", async () => {
    const writeButton = '<a class="comment_btn j a_collect_btn">我要写短评</a>';
    const fetchComments = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(
          nativeComments(
            writeButton + nativeCommentRow("c1", 5, "原生短评正文")
          )
        )
      );
    vi.stubGlobal("fetch", fetchComments);
    const runtime = makeRuntime();
    vi.spyOn(runtime.actions.interestMarking, "fetch").mockResolvedValue({
      isPrivate: false,
      myTags: [],
      popularTags: [],
      shareToBroadcast: false,
      status: "none",
      tags: [],
    });
    const post = vi
      .fn<SubjectPageRuntime["actions"]["interestMarking"]["post"]>()
      .mockResolvedValue({ ok: true });
    runtime.actions.interestMarking.post = post;
    const root = renderPage(makeData(), runtime);
    try {
      root
        .querySelector<HTMLAnchorElement>(
          "#atv-comments a[aria-haspopup=dialog]"
        )
        ?.click();
      const drawer = await vi.waitFor(() => {
        const element = root.querySelector("#atv-comments-drawer");
        expect(
          element?.querySelector('button[aria-label="我要写短评"] > svg')
        ).toBeTruthy();
        return element;
      });
      drawer
        ?.querySelector<HTMLButtonElement>('button[aria-label="我要写短评"]')
        ?.click();
      const textarea = await vi.waitFor(() => {
        const field = drawer?.querySelector<HTMLTextAreaElement>(
          "#atv-interest-modal-comment"
        );
        expect(field).toHaveProperty("disabled", false);
        return field;
      });
      if (textarea) {
        textarea.value = "这是一条新短评";
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
      }
      await Promise.resolve();
      drawer
        ?.querySelector<HTMLButtonElement>(".atv-interest-modal-submit")
        ?.click();
      await vi.waitFor(() =>
        expect(post).toHaveBeenCalledWith(
          "1292052",
          "collect",
          expect.objectContaining({ comment: "这是一条新短评" })
        )
      );
      await vi.waitFor(() => expect(fetchComments).toHaveBeenCalledTimes(2));
      expect(root.contains(drawer)).toBeTruthy();
    } finally {
      render(null, root);
      vi.unstubAllGlobals();
    }
  });

  it("opens the drawer, retains the URL and shares optimistic votes with the short-comment section", async () => {
    stubReducedMotion(false);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const fetchComments = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(nativeComments(nativeCommentRow("c1", 5, "原生短评正文")))
      );
    vi.stubGlobal("fetch", fetchComments);
    const finishVote = Promise.withResolvers<{ ok: true; count: number }>();
    const vote = vi.fn<SubjectPageRuntime["actions"]["handleCommentVote"]>(
      () => finishVote.promise
    );
    const root = renderPage(makeData(), makeRuntime(vote));
    const initialHref = location.href;
    try {
      root
        .querySelector<HTMLAnchorElement>(
          "#atv-comments a[aria-haspopup=dialog]"
        )
        ?.click();
      await Promise.resolve();
      const drawer = root.querySelector("#atv-comments-drawer");
      expect(drawer).not.toBeNull();
      expect(
        drawer?.querySelector(".atv-comments-drawer-skeleton-row")
      ).toBeTruthy();
      await vi.advanceTimersByTimeAsync(620);
      vi.useRealTimers();
      const button = await vi.waitFor(
        () => {
          const element = drawer?.querySelector<HTMLButtonElement>(
            ".atv-comments-drawer-row-vote"
          );
          expect(element?.textContent).toBe("5");
          return element;
        },
        { timeout: 2000 }
      );
      button?.click();
      await vi.waitFor(() => expect(button?.textContent).toBe("6"));
      finishVote.resolve({ count: 9, ok: true });
      await vi.waitFor(() =>
        expect(
          root.querySelector("#atv-comments button[aria-pressed=true]")
            ?.textContent
        ).toBe("9")
      );
      expect(location.href).toBe(initialHref);
    } finally {
      vi.useRealTimers();
      render(null, root);
      vi.unstubAllGlobals();
    }
  });

  it("keeps header counts visible and includes distinct comments loaded by rating filters", async () => {
    const next =
      '<a data-page="next" href="?start=20&amp;status=P&amp;sort=new_score&amp;percent_type=h">后页</a>';
    const filtered = Promise.withResolvers<Response>();
    const highRating = nativeCommentRow("second", 4, "好评正文");
    const fetchComments = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(nativeComments(nativeCommentRow("first", 5, "全部短评")))
      )
      .mockReturnValueOnce(filtered.promise)
      .mockResolvedValueOnce(
        new Response(
          nativeComments(
            highRating + nativeCommentRow("third", 5, "好评第二页")
          )
        )
      );
    vi.stubGlobal("fetch", fetchComments);
    vi.stubGlobal("IntersectionObserver", undefined);
    const root = renderPage();
    try {
      root
        .querySelector<HTMLAnchorElement>(
          "#atv-comments a[aria-haspopup=dialog]"
        )
        ?.click();
      const counts = () =>
        [
          ...root.querySelectorAll(
            ".atv-comments-drawer-total, .atv-comments-drawer-chip-count"
          ),
        ].map((item) => item.textContent);
      const expected = ["23", "1", "1", "0", "0"];
      await vi.waitFor(() => expect(counts()).toStrictEqual(expected));
      root
        .querySelectorAll<HTMLButtonElement>(".atv-comments-drawer-chip")[1]
        ?.click();
      await vi.waitFor(() => expect(fetchComments).toHaveBeenCalledTimes(2));
      expect(counts()).toStrictEqual(expected);
      filtered.resolve(new Response(nativeComments(highRating, next)));
      await vi.waitFor(() =>
        expect(counts()).toStrictEqual(["23", "2", "2", "0", "0"])
      );
      const more = await vi.waitFor(() => {
        const button = root.querySelector<HTMLButtonElement>(
          "#atv-comments-drawer .atv-comments-drawer-retry"
        );
        if (!button) {
          throw new Error("The next-page control is not ready");
        }
        return button;
      });
      more.click();
      await vi.waitFor(() =>
        expect(counts()).toStrictEqual(["23", "3", "3", "0", "0"])
      );
    } finally {
      render(null, root);
      vi.unstubAllGlobals();
    }
  });

  it.each([false, true])(
    "continues seeking a rating across latest pages (cursor failure: %s)",
    async (failsOnce) => {
      const firstPage = nativeCommentRow("first", 5, "较新的好评");
      const next =
        '<a data-page="next" href="?start=20&amp;status=P&amp;sort=time">后页</a>';
      const lastPage = Promise.withResolvers<Response>();
      const fetchComments = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(new Response(nativeComments(firstPage)))
        .mockResolvedValueOnce(new Response(nativeComments(firstPage, next)));
      if (failsOnce) {
        fetchComments.mockResolvedValueOnce(new Response("", { status: 500 }));
      }
      fetchComments
        .mockResolvedValueOnce(
          new Response(
            nativeComments(
              nativeCommentRow("second", 3, "一般短评"),
              next.replace("start=20", "start=40")
            )
          )
        )
        .mockReturnValueOnce(lastPage.promise);
      vi.stubGlobal("fetch", fetchComments);
      vi.stubGlobal("IntersectionObserver", undefined);
      const root = renderPage();
      try {
        root
          .querySelector<HTMLAnchorElement>(
            "#atv-comments a[aria-haspopup=dialog]"
          )
          ?.click();
        await vi.waitFor(() =>
          expect(root.querySelector(".atv-comments-drawer-row")).toBeTruthy()
        );
        const drawer = root.querySelector("#atv-comments-drawer");
        const buttons = [...(drawer?.querySelectorAll("button") ?? [])];
        buttons.find((button) => button.textContent === "最新")?.click();
        buttons
          .find((button) => button.textContent?.startsWith("差评"))
          ?.click();
        if (failsOnce) {
          const retry = await vi.waitUntil(() =>
            [...(drawer?.querySelectorAll("button") ?? [])].find(
              (button) => button.textContent?.trim() === "重新加载"
            )
          );
          retry.click();
        }
        await vi.waitFor(() =>
          expect(fetchComments).toHaveBeenCalledTimes(failsOnce ? 5 : 4)
        );
        const offsets = fetchComments.mock.calls
          .slice(2)
          .map(([url]) => new URL(String(url)).searchParams.get("start"));
        expect(offsets).toStrictEqual(
          failsOnce ? ["20", "20", "40"] : ["20", "40"]
        );
        expect(drawer?.textContent).not.toContain("继续查看短评");
        lastPage.resolve(
          new Response(
            nativeComments(nativeCommentRow("third", 2, "匹配的差评"))
          )
        );
        await vi.waitFor(() =>
          expect(
            drawer?.querySelector(".atv-comments-drawer-row")?.textContent
          ).toContain("匹配的差评")
        );
      } finally {
        render(null, root);
        vi.unstubAllGlobals();
      }
    }
  );

  it("retries a failed first page and follows the native next URL", async () => {
    const next =
      '<a data-page="next" href="?start=20&amp;status=P&amp;sort=new_score">后页</a>';
    const fetchComments = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("", { status: 500 }))
      .mockResolvedValueOnce(
        new Response(
          nativeComments(nativeCommentRow("first", 5, "第一页"), next)
        )
      )
      .mockResolvedValueOnce(
        new Response(nativeComments(nativeCommentRow("second", 3, "第二页")))
      );
    vi.stubGlobal("fetch", fetchComments);
    vi.stubGlobal("IntersectionObserver", undefined);
    const root = renderPage();
    try {
      root
        .querySelector<HTMLAnchorElement>(
          "#atv-comments a[aria-haspopup=dialog]"
        )
        ?.click();
      const drawer = await vi.waitFor(() => {
        const element = root.querySelector("#atv-comments-drawer");
        expect(element).not.toBeNull();
        return element;
      });
      const clickButton = async (label: string) => {
        const button = await vi.waitFor(
          () => {
            const element = [
              ...(drawer?.querySelectorAll("button") ?? []),
            ].find((item) => item.textContent?.trim() === label);
            expect(element).toBeTruthy();
            return element;
          },
          { timeout: 2000 }
        );
        button?.click();
      };
      await clickButton("重新加载");
      await clickButton("继续查看短评");
      await vi.waitFor(() =>
        expect(
          drawer?.querySelectorAll(".atv-comments-drawer-row")
        ).toHaveLength(2)
      );
      expect(fetchComments).toHaveBeenLastCalledWith(
        "https://movie.douban.com/subject/1292052/comments?start=20&status=P&sort=new_score",
        expect.objectContaining({ credentials: "include" })
      );
    } finally {
      render(null, root);
      vi.unstubAllGlobals();
    }
  });
});

const nativePhoto = (id: string) => `<li data-id="${id}"><div class="cover">
  <a href="/photos/photo/${id}/"><img width="400" height="200" src="https://img2.doubanio.com/view/photo/m/public/p${id}.jpg"></a>
  </div></li>`;

describe("media drawer on the subject page", () => {
  beforeEach(() => {
    stubReducedMotion(true);
  });

  it("opens the native upload modal only from the drawer, even without preview images", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status: 404 }))
    );
    const root = renderPage();
    try {
      const section = root.querySelector("#atv-photos");
      expect(section?.querySelector('[aria-label="上传图片"]')).toBeNull();
      [...(section?.querySelectorAll("button") ?? [])]
        .find((button) => button.textContent?.includes("查看全部"))
        ?.click();
      const drawer = await vi.waitFor(() => {
        const dialog = root.querySelector(".atv-media-drawer-overlay");
        expect(dialog).toBeTruthy();
        return dialog;
      });
      drawer
        ?.querySelector<HTMLButtonElement>('[aria-label="上传图片"]')
        ?.click();
      await vi.waitFor(() =>
        expect(drawer?.querySelector("#atv-photo-upload-modal")).toBeTruthy()
      );
    } finally {
      render(null, root);
      vi.unstubAllGlobals();
    }
  });

  it("includes native category totals in the title even when there are zero trailers", async () => {
    const emptyVideoPage = `<div id="content"><h1>肖申克的救赎 视频</h1>
      <div class="grid-16-8"><div class="article">\n </div>
      <div class="aside"><a href="/subject/1292052/">去作品页</a></div></div>
    </div>`;
    const overview = `<div id="content"><div class="article">
      <div class="mod"><h2><a href="/subject/1292052/photos?type=S">共1,847张</a></h2></div>
      <div class="mod"><h2><a href="/subject/1292052/photos?type=R">共194张</a></h2></div>
      <div class="mod"><h2><a href="/subject/1292052/photos?type=W">共0张</a></h2></div>
    </div></div>`;
    const fetchMedia = vi.fn<typeof fetch>().mockImplementation((input) => {
      const path = new URL(String(input)).pathname;
      const pages: Record<string, string> = {
        "/subject/1292052/all_photos": overview,
        "/subject/1292052/trailer": emptyVideoPage,
      };
      return Promise.resolve(
        new Response(pages[path], { status: path in pages ? 200 : 404 })
      );
    });
    vi.stubGlobal("fetch", fetchMedia);
    const root = renderPage(makeData({ trailers: [] }), {
      ...makeRuntime(),
      photoResolution: {
        photos: [
          { aspectRatio: 1, hdUrl: "", link: "/photos/photo/1/", thumbUrl: "" },
        ],
        status: "ready",
      },
    });
    try {
      root.querySelector<HTMLButtonElement>(".atv-photos-open-all")?.click();
      const videoTab = await vi.waitFor(() => {
        const tab = root.querySelector<HTMLButtonElement>(
          '#atv-media-drawer [role="tab"]:last-child'
        );
        expect(tab).not.toBeNull();
        return tab;
      });
      videoTab?.click();
      await vi.waitFor(() => {
        expect(videoTab?.textContent).toMatch(/预告片\s*0/u);
        expect(
          root.querySelector(".atv-media-drawer-title .atv-drawer-total")
            ?.textContent
        ).toBe("2,041");
        expect(
          root.querySelector('#atv-media-drawer [role="tabpanel"] strong')
            ?.textContent
        ).toBe("暂无预告片");
      });
    } finally {
      render(null, root);
      vi.unstubAllGlobals();
    }
  });

  it("opens official videos from Douban's grouped video overview", async () => {
    const page = `<main id="content"><h1>爱尔兰人 视频</h1><div class="article">
      <div class="mod"><div class="hd"><h2 id="trailer">预告片</h2></div>
        <ul class="video-list"><li><a class="pr-video" href="/trailer/255758/#content">
          <img src="https://img3.doubanio.com/img/trailer/medium/2574663143.jpg"><strong><em>0:02:32</em></strong>
        </a><p><a href="/trailer/255758/#content">爱尔兰人 预告片1 (中文字幕)</a></p></li></ul>
      </div><div class="mod"><div class="hd"><h2 id="clip">片段</h2></div>
        <ul class="video-list"><li><a class="pr-video" href="/trailer/257427/"><em>0:13:11</em></a>
          <p><a href="/trailer/257427/">爱尔兰人 片段1</a></p></li></ul>
      </div><div class="mod"><div class="hd"><h2 id="short_video">视频评论</h2></div>
        <ul class="video-col3"><li><a class="pr-video" href="/trailer/333/">用户视频</a></li></ul>
      </div></div></main>`;
    const fetchMedia = vi.fn<typeof fetch>().mockImplementation((input) => {
      const path = new URL(String(input)).pathname;
      if (path === "/subject/1292052/trailer") {
        return Promise.resolve(new Response(page));
      }
      if (path === "/trailer/255758/") {
        return Promise.resolve(
          new Response(
            '<script type="application/ld+json">{"embedUrl":"https://video.example.com/trailer.mp4"}</script>'
          )
        );
      }
      return Promise.resolve(new Response("", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMedia);
    const root = renderPage(
      makeData({
        trailers: [
          {
            title: "预告片",
            thumbUrl: "",
            trailerPageUrl: "https://movie.douban.com/trailer/255758/",
          },
        ],
      })
    );
    try {
      root.querySelector<HTMLButtonElement>(".atv-photos-open-all")?.click();
      const videoTab = await vi.waitFor(() => {
        const tab = root.querySelector<HTMLButtonElement>(
          '#atv-media-drawer [role="tab"]:last-child'
        );
        expect(tab).not.toBeNull();
        return tab;
      });
      videoTab?.click();
      const tile = await vi.waitFor(() => {
        const buttons = [
          ...root.querySelectorAll<HTMLButtonElement>(
            ".atv-media-drawer-videos button"
          ),
        ];
        expect(
          buttons.map((button) => button.getAttribute("aria-label"))
        ).toStrictEqual([
          "播放爱尔兰人 预告片1 (中文字幕)",
          "播放爱尔兰人 片段1",
        ]);
        return buttons[0];
      });
      const thumbnail = tile?.querySelector("img");
      thumbnail?.dispatchEvent(new Event("error"));
      expect(thumbnail?.src).toBe(
        "https://img1.doubanio.com/img/trailer/medium/2574663143.jpg"
      );
      tile?.click();
      await vi.waitFor(() =>
        expect(root.querySelector("video")?.getAttribute("src")).toBe(
          "https://video.example.com/trailer.mp4"
        )
      );
    } finally {
      render(null, root);
      vi.unstubAllGlobals();
    }
  });

  it("paginates native photos and returns from the photo reader to the same tile", async () => {
    const movie = "https://movie.douban.com/subject/1292052";
    const photo = "https://movie.douban.com/photos/photo/2868715711/";
    const next = `${movie}/photos?type=S&start=30&sortby=like`;
    const fetchMedia = vi.fn<typeof fetch>().mockImplementation((input) => {
      const href = String(input);
      if (href === `${movie}/photos?type=S`) {
        return Promise.resolve(
          new Response(`<main id="content"><h1>电影的剧照</h1><div class="article">
          <ul>${nativePhoto("2868715711")}</ul>
          <div class="paginator"><span class="next"><a href="${next.replaceAll("&", "&amp;")}">后页</a></span></div>
          </div></main>`)
        );
      }
      if (href === next) {
        return Promise.resolve(
          new Response(`<main id="content"><h1>电影的剧照</h1><div class="article">
          <ul>${nativePhoto("2868715711")}${nativePhoto("2903950722")}</ul></div></main>`)
        );
      }
      return Promise.resolve(new Response("", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMedia);
    vi.stubGlobal("IntersectionObserver", undefined);
    const root = renderPage(
      makeData({
        trailers: [
          {
            duration: "01:10",
            thumbUrl: "",
            title: "预告片",
            trailerPageUrl: "https://movie.douban.com/trailer/1/",
          },
        ],
      })
    );
    document.body.append(root);
    try {
      const trigger = root.querySelector<HTMLButtonElement>(
        ".atv-photos-open-all"
      );
      expect(fetchMedia).not.toHaveBeenCalled();
      expect(trigger).not.toBeNull();
      trigger?.click();
      const dialog = await vi.waitFor(() => {
        const drawer =
          root.querySelector<HTMLDialogElement>("#atv-media-drawer");
        expect(drawer).not.toBeNull();
        return drawer;
      });
      const tile = await vi.waitFor(() => {
        const button = dialog?.querySelector<HTMLButtonElement>(
          'button[aria-label*="查看剧照"]'
        );
        expect(button).not.toBeNull();
        return button;
      });
      const thumbnail = tile?.querySelector("img");
      thumbnail?.dispatchEvent(new Event("error"));
      await vi.waitFor(() =>
        expect(thumbnail?.src).toBe(
          "https://img1.doubanio.com/view/photo/m/public/p2868715711.jpg"
        )
      );
      tile?.focus();
      tile?.click();
      await vi.waitFor(() =>
        expect(
          dialog?.querySelector("#atv-photo-comments-modal")
        ).not.toBeNull()
      );
      expect({
        requestedPhoto: fetchMedia.mock.calls.some(([href]) => href === photo),
        inert: dialog
          ?.querySelector(".atv-media-drawer")
          ?.hasAttribute("inert"),
      }).toStrictEqual({ requestedPhoto: true, inert: true });
      dialog?.dispatchEvent(new Event("cancel", { cancelable: true }));
      await vi.waitFor(() =>
        expect(dialog?.querySelector("#atv-photo-comments-modal")).toBeNull()
      );
      await vi.waitFor(() => expect(document.activeElement).toBe(tile));
      const more = dialog?.querySelector<HTMLButtonElement>(
        ".atv-media-drawer-tail button"
      );
      expect(more?.textContent).toBe("加载更多");
      more?.click();
      await vi.waitFor(() =>
        expect({
          activeLabel: document.activeElement?.getAttribute("aria-label"),
          tab: dialog?.querySelector('[role="tab"][aria-selected="true"]')
            ?.textContent,
          tiles: dialog?.querySelectorAll('button[aria-label*="查看剧照"]')
            .length,
        }).toStrictEqual({
          activeLabel: "查看剧照第 2 张",
          tab: "剧照2",
          tiles: 2,
        })
      );
      expect(
        fetchMedia.mock.calls.filter(([href]) => href === next)
      ).toHaveLength(1);
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
      trigger?.click();
      await vi.waitFor(() =>
        expect({
          requests: fetchMedia.mock.calls.filter(([href]) => href === next)
            .length,
          tiles: root.querySelectorAll(
            '#atv-media-drawer button[aria-label*="查看剧照"]'
          ).length,
        }).toStrictEqual({ requests: 1, tiles: 2 })
      );
    } finally {
      render(null, root);
      root.remove();
      vi.unstubAllGlobals();
    }
  });
});

describe("cast drawer on the subject page", () => {
  beforeEach(() => {
    stubReducedMotion(true);
  });

  it("opens the complete native credits without navigating", async () => {
    const fetchCredits = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(`<main id="content"><h1>电影 的全部演职员</h1>
      <div id="celebrities"><div class="list-wrapper"><h2>演员 Cast</h2>
        <ul class="celebrities-list"><li class="celebrity"><div class="info">
          <span class="name">演员甲 Jane Example</span><span class="role">演员 (饰 哈里·S·杜鲁门总统 Harry S. Truman)</span>
        </div></li></ul>
      </div><div class="list-wrapper"><h2>声音部门 Sound Department</h2>
        <ul class="celebrities-list"><li class="celebrity"><div class="info">
          <span class="name">Alex Example</span><span class="role">ADR录音 ADR Recordist</span>
        </div></li></ul>
      </div></div></main>`)
    );
    vi.stubGlobal("fetch", fetchCredits);
    const root = renderPage(
      makeData({
        celebrities: [{ avatar: "", link: "", name: "演员甲", role: "演员" }],
      })
    );
    document.body.append(root);
    try {
      const trigger = root.querySelector<HTMLAnchorElement>(
        "#atv-cast .atv-section-more"
      );
      expect(fetchCredits).not.toHaveBeenCalled();
      trigger?.focus();
      const click = new MouseEvent("click", {
        bubbles: true,
        cancelable: true,
      });
      expect(trigger?.dispatchEvent(click)).toBeFalsy();
      await vi.waitFor(() => {
        const drawer = root.querySelector(".atv-cast-drawer-overlay");
        expect(drawer).not.toBeNull();
        expect(
          Array.from(
            drawer?.querySelectorAll(".atv-cast-drawer-role-primary") ?? [],
            (role) => role.textContent
          )
        ).toStrictEqual(["哈里·S·杜鲁门总统", "ADR录音"]);
        expect(
          Array.from(
            drawer?.querySelectorAll(".atv-cast-drawer-role-original") ?? [],
            (role) => role.textContent
          )
        ).toStrictEqual(["Harry S. Truman", "ADR Recordist"]);
      });
      expect(fetchCredits.mock.calls[0]?.[0]).toBe(
        "https://movie.douban.com/subject/1292052/celebrities"
      );
      const overlay = root.querySelector<HTMLDialogElement>(
        ".atv-cast-drawer-overlay"
      );
      overlay
        ?.querySelector(".atv-cast-drawer")
        ?.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
      overlay?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, detail: 1 })
      );
      await Promise.resolve();
      expect(overlay?.isConnected).toBeTruthy();
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await vi.waitFor(() =>
        expect(root.querySelector(".atv-cast-drawer-overlay")).toBeNull()
      );
      await vi.waitFor(() => expect(document.activeElement).toBe(trigger));
    } finally {
      render(null, root);
      root.remove();
      vi.unstubAllGlobals();
    }
  });
});

describe("comment vote state across cards and modals", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    localStorage.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn<() => Promise<never>>(() =>
        Promise.reject(new Error("network disabled in test"))
      )
    );
  });

  it("shows card vote state inside the modal after voting on a card", async () => {
    const root = renderPage(
      makeData(),
      makeRuntime(() => Promise.resolve({ count: 9, ok: true }))
    );

    root.querySelector<HTMLButtonElement>(".atv-comment-votes")?.click();
    await Promise.resolve();
    await Promise.resolve();
    const modal = await openCommentModal(root);
    const modalVote = modal.querySelector<HTMLButtonElement>(
      ".atv-comment-overlay-votes"
    );

    expect(modalVote?.classList.contains("is-voted")).toBeTruthy();
    expect(modalVote?.getAttribute("aria-pressed")).toBe("true");
    expect(modalVote?.textContent).toContain("9");
  });

  it("shows modal vote state on the card after closing the modal", async () => {
    const root = renderPage(
      makeData(),
      makeRuntime(() => Promise.resolve({ count: 11, ok: true }))
    );
    const modal = await openCommentModal(root);

    modal
      .querySelector<HTMLButtonElement>(".atv-comment-overlay-votes")
      ?.click();
    await Promise.resolve();
    await Promise.resolve();
    modal.querySelector<HTMLButtonElement>(".atv-modal-close")?.click();
    await Promise.resolve();

    const cardVote =
      root.querySelector<HTMLButtonElement>(".atv-comment-votes");
    expect(cardVote?.classList.contains("is-voted")).toBeTruthy();
    expect(cardVote?.getAttribute("aria-pressed")).toBe("true");
    expect(cardVote?.textContent).toContain("11");
  });

  it("restores the vote direction but uses the fresh comment count", () => {
    storeCommentVote("c1", { count: 42, type: "up" });

    const comment = makeComment({ votes: 51 });
    const root = renderPage(
      makeData({ comments: [comment] }),
      makeRuntime(undefined, [comment])
    );
    const cardVote =
      root.querySelector<HTMLButtonElement>(".atv-comment-votes");

    expect(cardVote?.classList.contains("is-voted")).toBeTruthy();
    expect(cardVote?.textContent).toContain("51");
  });

  it("persists the comment vote to localStorage on a successful vote", async () => {
    const root = renderPage(
      makeData(),
      makeRuntime(() => Promise.resolve({ count: 9, ok: true }))
    );

    root.querySelector<HTMLButtonElement>(".atv-comment-votes")?.click();
    await Promise.resolve();
    await Promise.resolve();

    const stored = JSON.parse(
      localStorage.getItem("atv:comment:vote") ?? "[]"
    ) as [
      string,
      { expiresAt: number; value: { count: number; type: string } },
    ][];
    expect(stored[0]?.[0]).toBe("c1");
    expect(stored[0]?.[1].value).toStrictEqual({ type: "up" });
  });

  it("persists a successful vote cast from the modal", async () => {
    const root = renderPage(
      makeData(),
      makeRuntime(() => Promise.resolve({ count: 11, ok: true }))
    );
    const modal = await openCommentModal(root);

    modal
      .querySelector<HTMLButtonElement>(".atv-comment-overlay-votes")
      ?.click();
    await Promise.resolve();
    await Promise.resolve();

    const stored = JSON.parse(
      localStorage.getItem("atv:comment:vote") ?? "[]"
    ) as [
      string,
      { expiresAt: number; value: { count: number; type: string } },
    ][];
    expect(stored[0]?.[0]).toBe("c1");
    expect(stored[0]?.[1].value).toStrictEqual({ type: "up" });
  });
});
