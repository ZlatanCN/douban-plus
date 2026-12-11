import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DoubanData } from "@/modules/subject/domain";
import { extractSubjectShare } from "@/modules/subject/extract/share";
import { HeroActions } from "@/modules/subject/hero/hero-actions";
import { SubjectPage } from "@/modules/subject/runtime/subject-page";
import { SubjectDoulistModal } from "@/modules/subject/social/subject-doulist-modal";
import { SubjectRecommendModal } from "@/modules/subject/social/subject-recommend-modal";
import {
  buildShareChannelUrl,
  SubjectShareLoginRequiredError,
  submitSubjectRecommendation,
} from "@/modules/subject/social/subject-share-api";
import { SubjectSharePopover } from "@/modules/subject/social/subject-share-popover";
import * as requestUtils from "@/shared/utils/request";

import { renderIntoRoot } from "../../helpers/render";
import { makeData } from "../../runtime/subject-runtime-test-utils";

const buildDoc = (html: string, pathname = "/subject/3001114/"): Document => {
  const doc = new DOMParser().parseFromString(html, "text/html");
  Object.defineProperty(doc, "defaultView", {
    configurable: true,
    value: {
      fetch: globalThis.fetch,
      location: new URL(`https://movie.douban.com${pathname}`),
    },
  });
  return doc;
};

describe("subject share extractor & API", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("extracts #movie-share snippet fields and .bn-sharing attributes cleanly", () => {
    const doc = buildDoc(`<!DOCTYPE html><html><body>
      <script id="movie-share" type="text/x-html-snippet">
        <form class="movie-share" action="/j/share" method="POST">
          <input type="hidden" name="ck" value="JmKD" />
          <input type="hidden" name="target-id" value="3001114" />
          <input type="hidden" name="target-type" value="0" />
          <input type="hidden" name="title" value="沙丘 Dune (2021)" />
          <input type="hidden" name="desc" value="导演 丹尼斯·维伦纽瓦 / 美国 / 7.7分" />
          <input type="hidden" name="redir" value="https://movie.douban.com/subject/3001114/" />
        </form>
      </script>
      <a href="#" class="bn-sharing" data-type="电影" data-url="https://movie.douban.com/subject/3001114/" data-title="电影《沙丘 Dune》 (来自豆瓣)" data-desc="沙漠史诗" data-pic="https://img9.doubanio.com/p2937593964.jpg">分享到</a>
    </body></html>`);

    const extracted = extractSubjectShare(doc, {
      fallbackDesc: "fallback",
      fallbackPic: "",
      fallbackTitle: "沙丘",
      subjectId: "3001114",
    });

    expect(extracted).toStrictEqual({
      form: {
        action: "/j/share",
        ck: "JmKD",
        desc: "导演 丹尼斯·维伦纽瓦 / 美国 / 7.7分",
        redir: "https://movie.douban.com/subject/3001114/",
        targetId: "3001114",
        targetType: "0",
        title: "沙丘 Dune (2021)",
      },
      target: {
        desc: "沙漠史诗",
        pic: "https://img9.doubanio.com/p2937593964.jpg",
        title: "电影《沙丘 Dune》 (来自豆瓣)",
        url: "https://movie.douban.com/subject/3001114/",
      },
    });

    const fallbackDoc = buildDoc(
      "<html><body></body></html>",
      "/subject/3001114/?from=showing#comments"
    );
    expect(
      extractSubjectShare(fallbackDoc, {
        fallbackDesc: "fallback",
        fallbackPic: "",
        fallbackTitle: "沙丘",
        subjectId: "3001114",
      }).target.url
    ).toBe("https://movie.douban.com/subject/3001114/");
  });

  it("builds safe external share URLs and submits /j/share with ck and login-required detection", async () => {
    const weiboUrl = new URL(
      buildShareChannelUrl("weibo", {
        desc: "沙漠史诗",
        pic: "https://img9.doubanio.com/p1.jpg",
        title: "电影《沙丘》",
        url: "https://movie.douban.com/subject/3001114/",
      })
    );

    const doc = buildDoc("<html><body></body></html>");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("{}", { status: 200 }))
      .mockResolvedValueOnce(new Response("", { status: 403 }));
    Object.defineProperty(doc.defaultView, "fetch", { value: fetchMock });

    await submitSubjectRecommendation(
      doc,
      {
        action: "/j/share",
        ck: "AbCd",
        desc: "导演 丹尼斯·维伦纽瓦",
        redir: "",
        targetId: "3001114",
        targetType: "0",
        title: "沙丘 (2021)",
      },
      { shareToBroadcast: true, text: "非常震撼" }
    );

    const body = new URLSearchParams(
      String(fetchMock.mock.calls[0]?.[1]?.body ?? "")
    );
    expect({
      ck: body.get("ck"),
      path: fetchMock.mock.calls[0]?.[0],
      shuo: body.get("share-shuo"),
      targetId: body.get("target-id"),
      text: body.get("text"),
      weiboBase: weiboUrl.origin + weiboUrl.pathname,
      weiboUrlParam: weiboUrl.searchParams.get("url"),
    }).toStrictEqual({
      ck: "AbCd",
      path: "/j/share",
      shuo: "douban",
      targetId: "3001114",
      text: "非常震撼",
      weiboBase: "https://service.weibo.com/share/share.php",
      weiboUrlParam: "https://movie.douban.com/subject/3001114/",
    });

    await expect(
      submitSubjectRecommendation(
        doc,
        {
          action: "/j/share",
          ck: "AbCd",
          desc: "desc",
          redir: "",
          targetId: "3001114",
          targetType: "0",
          title: "沙丘",
        },
        { shareToBroadcast: false, text: "" }
      )
    ).rejects.toThrow(SubjectShareLoginRequiredError);
  });
});

describe("subject social modals and share popover", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  });

  it("loads, searches, creates, and saves subject doulists via /j/doulist/*", async () => {
    vi.spyOn(requestUtils, "getCk").mockReturnValue("JmKD");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          doulist: [
            {
              count: "电影 14",
              id: "165395341",
              is_collected: true,
              name: "我的 2026 十佳科幻",
            },
            {
              count: "电影 28",
              id: "165395882",
              is_collected: false,
              is_private: true,
              name: "周末二刷影单",
            },
          ],
          r: 0,
          total: 2,
        })
      )
      .mockResolvedValueOnce(
        Response.json({ id: "99", name: "导演专题", r: 0 })
      )
      .mockResolvedValueOnce(Response.json({ r: 0 }))
      .mockResolvedValueOnce(Response.json({ r: 0 }));
    vi.stubGlobal("fetch", fetchMock);

    const onClose = vi.fn<() => void>();
    const onSaved =
      vi.fn<(summary: { collected: boolean; count: number }) => void>();

    const root = renderIntoRoot(
      <SubjectDoulistModal
        meta="2021 · 156分钟 · 美国"
        onClose={onClose}
        onLoginRequired={vi.fn<(action: string) => void>()}
        onNotify={vi.fn<(message: string) => void>()}
        onSaved={onSaved}
        poster={null}
        subjectId="3001114"
        title="沙丘"
      />
    );

    try {
      await vi.waitFor(() =>
        expect(root.textContent).toContain("我的 2026 十佳科幻")
      );
      expect(
        root.querySelector("dialog#atv-subject-doulist-modal")?.classList
      ).toContain("atv-modal-overlay");

      root
        .querySelector<HTMLButtonElement>('button[aria-label="新建片单"]')
        ?.click();
      await vi.waitFor(() =>
        expect(
          root.querySelector<HTMLInputElement>("input#atv-dl-new-title")
        ).not.toBeNull()
      );
      const nameInput = root.querySelector<HTMLInputElement>(
        "input#atv-dl-new-title"
      );
      if (!nameInput) {
        throw new Error("Missing create doulist input");
      }
      await act(async () => {
        nameInput.value = "导演专题";
        nameInput.dispatchEvent(new Event("input", { bubbles: true }));
        await Promise.resolve();
      });
      await act(async () => {
        root
          .querySelector<HTMLButtonElement>('button[data-submit-create="true"]')
          ?.click();
        await Promise.resolve();
      });

      await vi.waitFor(() => expect(root.textContent).toContain("导演专题"));

      const existingRow = [
        ...root.querySelectorAll<HTMLButtonElement>("button.atv-doulist-row"),
      ].find((b) => b.textContent?.includes("我的 2026 十佳科幻"));
      await act(async () => {
        existingRow?.click();
        await Promise.resolve();
      });

      await act(async () => {
        root
          .querySelector<HTMLButtonElement>('button[data-submit-save="true"]')
          ?.click();
        await Promise.resolve();
      });

      await vi.waitFor(() =>
        expect(onSaved).toHaveBeenCalledWith({ collected: true, count: 1 })
      );
      expect(fetchMock.mock.calls.map((call) => call[0])).toStrictEqual([
        expect.stringContaining("/j/doulist/cat?"),
        "/j/doulist/add",
        "/j/doulist/165395341/removeitem",
        "/j/doulist/99/additem",
      ]);
    } finally {
      render(null, root);
      root.remove();
    }
  });

  it("saves edited note without selection change and shows inline retry on pagination errors", async () => {
    vi.spyOn(requestUtils, "getCk").mockReturnValue("JmKD");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({
          comment: "旧推荐语",
          doulist: [
            {
              count: "电影 10",
              id: "165395341",
              is_collected: true,
              is_private: false,
              is_syncing_from_note: false,
              name: "我的 2026 十佳科幻",
            },
          ],
          r: 0,
          total: 2,
        })
      )
      .mockRejectedValueOnce(new Error("network"))
      .mockResolvedValueOnce(Response.json({ r: 0 }));
    vi.stubGlobal("fetch", fetchMock);

    const onNotify = vi.fn<(msg: string, isError?: boolean) => void>();
    const onSaved =
      vi.fn<(summary: { collected: boolean; count: number }) => void>();
    const root = renderIntoRoot(
      <SubjectDoulistModal
        meta="2021 · 156分钟 · 美国"
        onClose={vi.fn<() => void>()}
        onLoginRequired={vi.fn<(action: string) => void>()}
        onNotify={onNotify}
        onSaved={onSaved}
        poster={null}
        subjectId="3001114"
        title="沙丘"
      />
    );

    try {
      await vi.waitFor(() =>
        expect(root.textContent).toContain("加载更多片单")
      );
      root.querySelector<HTMLButtonElement>("button.is-block")?.click();
      await vi.waitFor(() =>
        expect(
          root.querySelector(".atv-subject-inline-error")?.textContent
        ).toContain("加载更多片单失败")
      );

      const noteInput = root.querySelector<HTMLTextAreaElement>("#atv-dl-note");
      if (!noteInput) {
        throw new Error("Missing note input");
      }
      await act(async () => {
        noteInput.value = "新推荐语";
        noteInput.dispatchEvent(new Event("input", { bubbles: true }));
        await Promise.resolve();
      });
      await act(async () => {
        root
          .querySelector<HTMLButtonElement>('button[data-submit-save="true"]')
          ?.click();
        await Promise.resolve();
      });

      await vi.waitFor(() =>
        expect(onSaved).toHaveBeenCalledWith({ collected: true, count: 1 })
      );
      expect(fetchMock.mock.calls.at(-1)?.[0]).toBe(
        "/j/doulist/165395341/additem"
      );
      expect(onNotify).toHaveBeenCalledWith("已更新片单推荐语");
    } finally {
      render(null, root);
      root.remove();
    }
  });

  it("submits subject recommendation via POST /j/share and closes on success", async () => {
    const doc = buildDoc("<html><body></body></html>");
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ r: 0 }));
    Object.defineProperty(doc.defaultView, "fetch", { value: fetchMock });

    const onRecommended = vi.fn<(broadcast: boolean) => void>();
    const onClose = vi.fn<() => void>();

    const root = renderIntoRoot(
      <SubjectRecommendModal
        doc={doc}
        form={{
          action: "/j/share",
          ck: "JmKD",
          desc: "导演 丹尼斯·维伦纽瓦",
          redir: "https://movie.douban.com/subject/3001114/",
          targetId: "3001114",
          targetType: "0",
          title: "沙丘 (2021)",
        }}
        meta="2021 · 156分钟 · 美国"
        onClose={onClose}
        onLoginRequired={vi.fn<(action: string) => void>()}
        onRecommended={onRecommended}
        poster={null}
        title="沙丘"
      />
    );

    try {
      const textarea =
        root.querySelector<HTMLTextAreaElement>("#atv-rec-textarea");
      if (!textarea) {
        throw new Error("Missing recommendation textarea");
      }
      await act(async () => {
        textarea.value = "IMAX 必看";
        textarea.dispatchEvent(new Event("input", { bubbles: true }));
        await Promise.resolve();
      });

      root
        .querySelector<HTMLButtonElement>('button[data-rec-submit="true"]')
        ?.click();

      await vi.waitFor(() => expect(onRecommended).toHaveBeenCalledWith(true));
      expect(fetchMock).toHaveBeenCalledWith(
        "/j/share",
        expect.objectContaining({ method: "POST" })
      );
    } finally {
      render(null, root);
      root.remove();
    }
  });

  it("supports copy link, local SVG WeChat QR, and popup external shares in SubjectSharePopover", async () => {
    const writeText = vi
      .fn<(text: string) => Promise<void>>()
      .mockResolvedValue();
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);
    const onClose = vi.fn<() => void>();
    const onNotify = vi.fn<(message: string) => void>();

    const root = renderIntoRoot(
      <SubjectSharePopover
        kindLabel="电影"
        onClose={onClose}
        onNotify={onNotify}
        target={{
          desc: "沙漠史诗",
          pic: "https://img9.doubanio.com/p1.jpg",
          title: "电影《沙丘》 (来自豆瓣)",
          url: "https://movie.douban.com/subject/3001114/",
        }}
      />
    );

    try {
      await act(async () => {
        root
          .querySelector<HTMLButtonElement>('button[data-share-copy="true"]')
          ?.click();
        await Promise.resolve();
      });
      expect(writeText).toHaveBeenCalledWith(
        "https://movie.douban.com/subject/3001114/"
      );
      expect(onNotify).toHaveBeenCalledWith("已复制作品链接");

      root
        .querySelector<HTMLButtonElement>('button[aria-label="微信扫码分享"]')
        ?.click();
      await Promise.resolve();
      expect(
        root.querySelector('svg[aria-label="微信扫码分享二维码"] path')
      ).not.toBeNull();

      root
        .querySelector<HTMLButtonElement>('button[aria-label="分享到微博"]')
        ?.click();
      expect(openSpy).toHaveBeenCalledWith(
        expect.stringContaining("https://service.weibo.com/share/share.php"),
        "_blank",
        expect.stringContaining("noopener")
      );
    } finally {
      render(null, root);
      root.remove();
    }
  });

  it("renders pure-icon social cluster in both unmarked and marked HeroActions states", () => {
    const callbacks = { handleOpenInterest: vi.fn<() => void>() };
    const social = {
      doulistCollected: true,
      doulistCount: 2,
      onOpenDoulist: vi.fn<() => void>(),
      onOpenRecommend: vi.fn<() => void>(),
      onToggleShare: vi.fn<() => void>(),
      recommended: true,
      shareOpen: false,
      sharePopover: null,
    };

    const root = renderIntoRoot(
      <HeroActions
        callbacks={callbacks}
        social={social}
        state={{
          ck: "",
          comment: "",
          date: "",
          hasWatching: false,
          loggedIn: false,
          marked: false,
          rating: 0,
          status: "none",
          tags: [],
          usefulCount: "",
        }}
      />
    );

    try {
      const cluster = root.querySelector(".atv-hero-social-cluster");
      expect(cluster).not.toBeNull();
      expect(
        cluster?.querySelector<HTMLButtonElement>(
          'button[aria-label*="管理片单"]'
        )?.textContent
      ).toBe("2");

      render(
        <HeroActions
          callbacks={callbacks}
          social={social}
          state={{
            ck: "JmKD",
            comment: "好电影",
            date: "2026-12-09",
            hasWatching: false,
            loggedIn: true,
            marked: true,
            rating: 5,
            status: "collect",
            tags: [],
            usefulCount: "",
          }}
        />,
        root
      );

      expect(
        root.querySelector(
          ".atv-interest-panel-header .atv-hero-social-cluster"
        )
      ).not.toBeNull();
    } finally {
      render(null, root);
      root.remove();
    }
  });

  it("gates Doulist and Recommend behind LoginModal when logged out while allowing immediate Share on SubjectPage", async () => {
    const loggedOutData: DoubanData = makeData({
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
          read: () => Promise.resolve(loggedOutData.interest),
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
      <SubjectPage data={loggedOutData} doc={document} runtime={runtime} />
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
      await vi.waitFor(() =>
        expect(root.querySelector(".atv-share-popover")).not.toBeNull()
      );

      vi.stubGlobal(
        "fetch",
        vi
          .fn<typeof fetch>()
          .mockResolvedValue(new Response("{}", { status: 200 }))
      );
      globalThis.GM_xmlhttpRequest = vi.fn<() => void>() as never;

      await act(async () => {
        root
          .querySelector<HTMLButtonElement>(
            '.atv-hero-social-cluster button[aria-label="添加到片单"]'
          )
          ?.click();
        await Promise.resolve();
      });
      await vi.waitFor(() =>
        expect(root.querySelector("dialog#atv-login-modal")).not.toBeNull()
      );
    } finally {
      render(null, root);
      root.remove();
    }
  });
});
