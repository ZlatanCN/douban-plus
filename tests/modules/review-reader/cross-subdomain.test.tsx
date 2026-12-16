import { afterEach, describe, expect, it, vi } from "vitest";

import {
  postReviewVote,
  ReviewContentModal,
  ReviewModal,
} from "@/domains/review-reader";
import type { Review } from "@/domains/review-reader";
import { resolveReviewTarget } from "@/domains/review-reader/review-identity";
import { gmGet, gmPost } from "@/shared/utils/request";
import { submitRexxarComment } from "@/shared/utils/rexxar-comments";

import { mockCookie } from "../../helpers/doc";
import { renderIntoRoot } from "../../helpers/render";

const mockGmXhr = vi.hoisted(() => {
  const fn =
    vi.fn<
      (details: {
        data?: FormData | string;
        headers?: Record<string, string>;
        method: string;
        onload?: (response: {
          finalUrl?: string;
          responseText: string;
          status: number;
        }) => void;
        url: string;
      }) => void
    >();
  (globalThis as { GM_xmlhttpRequest?: typeof fn }).GM_xmlhttpRequest = fn;
  return fn;
});

vi.mock(import("@/shared/utils/request"), async (importOriginal) => ({
  ...(await importOriginal()),
  gmGet: vi.fn<typeof gmGet>(),
  gmPost: vi.fn<typeof gmPost>(),
}));

const makeReview = (overrides: Partial<Review> = {}): Review => ({
  avatar: "",
  content: "列表摘要不应该替代正文",
  id: "202",
  link: "https://www.douban.com/people/reader/",
  name: "读书人",
  ratingWord: "",
  spoiler: false,
  stars: 4,
  time: "2026-01-01",
  title: "长评标题",
  usefulCount: 3,
  uselessCount: 1,
  ...overrides,
});

describe("Cross-subdomain review reader", () => {
  afterEach(() => {
    mockGmXhr.mockReset();
    document.body.innerHTML = "";
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  it.each([
    {
      expectedUrl: "https://movie.douban.com/review/101/",
      id: "101",
      label: "movie",
      reviewUrl: "https://movie.douban.com/review/101/",
    },
    {
      expectedUrl: "https://book.douban.com/review/202/",
      id: "202",
      label: "book",
      reviewUrl: "https://book.douban.com/review/202/",
    },
    {
      expectedUrl: "https://music.douban.com/review/303/",
      id: "303",
      label: "music via reply href",
      reply: {
        href: "https://music.douban.com/review/303/#comments",
        label: "5回应",
      },
    },
  ])(
    "reads $label review body via gmGet when opened on www.douban.com",
    async ({ expectedUrl, id, reply, reviewUrl }) => {
      vi.stubGlobal("location", new URL("https://www.douban.com/people/123/"));
      const fetchSpy = vi.fn<typeof fetch>();
      vi.stubGlobal("fetch", fetchSpy);
      vi.mocked(gmGet).mockImplementation((url) => {
        if (url === expectedUrl) {
          return Promise.resolve(
            `<div class="main"><div class="review-content"><p>跨子域完整正文 ${id}</p></div><div class="main-panel-useful" data-rid="${id}"><a class="useful_count">10</a><a class="useless_count">2</a></div></div>`
          );
        }
        if (url.includes("/allow_comment")) {
          return Promise.resolve(JSON.stringify({ allow_comment: true }));
        }
        return Promise.resolve(JSON.stringify({ comments: [], total: 0 }));
      });

      const root = renderIntoRoot(
        <ReviewContentModal
          onClose={() => {}}
          review={makeReview({
            id,
            ...(reply ? { reply } : {}),
            ...(reviewUrl ? { reviewUrl } : {}),
          })}
        />
      );

      await vi.waitFor(() =>
        expect(root.querySelector(".atv-review-modal-body")?.textContent).toBe(
          `跨子域完整正文 ${id}`
        )
      );

      expect(gmGet).toHaveBeenCalledWith(expectedUrl, expectedUrl);
      expect(fetchSpy).not.toHaveBeenCalled();
    }
  );

  it("keeps using same-origin fetch when already on the review host", async () => {
    vi.stubGlobal("location", new URL("https://book.douban.com/subject/42/"));
    const fetchSpy = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response('<div class="review-content"><p>同域书评正文</p></div>', {
          status: 200,
        })
      )
    );
    vi.stubGlobal("fetch", fetchSpy);
    vi.mocked(gmGet).mockImplementation((url) => {
      if (url.includes("/allow_comment")) {
        return Promise.resolve(JSON.stringify({ allow_comment: true }));
      }
      return Promise.resolve(JSON.stringify({ comments: [], total: 0 }));
    });

    const root = renderIntoRoot(
      <ReviewContentModal
        onClose={() => {}}
        review={makeReview({
          id: "202",
          reviewUrl: "https://book.douban.com/review/202/",
        })}
      />
    );

    await vi.waitFor(() =>
      expect(root.querySelector(".atv-review-modal-body")?.textContent).toBe(
        "同域书评正文"
      )
    );

    expect(fetchSpy).toHaveBeenCalledWith(
      "https://book.douban.com/review/202/",
      { credentials: "include" }
    );
    expect(gmGet).not.toHaveBeenCalledWith(
      "https://book.douban.com/review/202/",
      expect.anything()
    );
  });

  it("submits cross-origin review comments via GM_xmlhttpRequest with Referer and Origin instead of fetch", async () => {
    vi.stubGlobal("location", new URL("https://www.douban.com/people/123/"));
    const restoreCookie = mockCookie(document, "ck=testck");
    const fetchSpy = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchSpy);
    mockGmXhr.mockImplementation((details) => {
      details.onload?.({
        finalUrl: details.url,
        responseText: JSON.stringify({
          comment: { id: "c1", text: "跨子域评论" },
        }),
        status: 200,
      });
    });
    vi.mocked(gmGet).mockImplementation((url) => {
      if (url === "https://book.douban.com/review/202/") {
        return Promise.resolve(
          '<div class="review-content"><p>书评正文</p></div>'
        );
      }
      if (url.includes("/allow_comment")) {
        return Promise.resolve(JSON.stringify({ allow_comment: true }));
      }
      return Promise.resolve(JSON.stringify({ comments: [], total: 0 }));
    });

    try {
      const root = renderIntoRoot(
        <ReviewContentModal
          isAuthenticated
          onClose={() => {}}
          review={makeReview({
            id: "202",
            reviewUrl: "https://book.douban.com/review/202/",
          })}
        />
      );

      root.querySelector<HTMLButtonElement>(".atv-reader-toggle")?.click();
      await vi.waitFor(() =>
        expect(gmGet).toHaveBeenCalledWith(
          expect.stringMatching(
            /https:\/\/m\.douban\.com\/rexxar\/api\/v2\/review\/202\/comments/u
          ),
          "https://book.douban.com/review/202/"
        )
      );
      expect(gmGet).toHaveBeenCalledWith(
        expect.stringMatching(
          /https:\/\/m\.douban\.com\/rexxar\/api\/v2\/review\/202\/allow_comment/u
        ),
        "https://book.douban.com/review/202/"
      );

      const entry = await vi.waitFor(() => {
        const button = root.querySelector<HTMLButtonElement>(
          ".atv-photo-comment-entry"
        );
        if (!button) {
          throw new Error("Missing comment entry button");
        }
        return button;
      });
      entry.click();
      const draft = await vi.waitFor(() => {
        const input = root.querySelector<HTMLTextAreaElement>(
          "#atv-review-comment-draft"
        );
        if (!input) {
          throw new Error("Missing composer input");
        }
        return input;
      });
      draft.value = "跨子域评论";
      draft.dispatchEvent(new Event("input", { bubbles: true }));
      await Promise.resolve();
      root
        .querySelector(".atv-photo-comment-composer")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        );

      await vi.waitFor(() => expect(mockGmXhr).toHaveBeenCalledOnce());
      await vi.waitFor(() =>
        expect(
          root.querySelector(".atv-photo-comment-status")?.textContent
        ).toBe("评论已发送")
      );
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(mockGmXhr).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: expect.objectContaining({
            "Content-Type": "application/x-www-form-urlencoded",
            Origin: "https://book.douban.com",
            Referer: "https://book.douban.com/review/202/",
            "X-CSRF-Token": "testck",
          }),
          method: "POST",
          url: "https://m.douban.com/rexxar/api/v2/review/202/create_comment",
        })
      );
      const sentBody = mockGmXhr.mock.calls[0]?.[0]?.data;
      expect(sentBody).toBeTypeOf("string");
      const params = new URLSearchParams(String(sentBody));
      expect({
        ck: params.get("ck"),
        text: params.get("text"),
      }).toStrictEqual({
        ck: "testck",
        text: "跨子域评论",
      });
    } finally {
      restoreCookie();
    }
  });

  it("surfaces server 4xx JSON error messages when cross-origin submitRexxarComment fails", async () => {
    vi.stubGlobal("location", new URL("https://www.douban.com/people/123/"));
    const restoreCookie = mockCookie(document, "ck=testck");
    const fetchSpy = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchSpy);
    mockGmXhr
      .mockImplementationOnce((details) => {
        details.onload?.({
          finalUrl: details.url,
          responseText: JSON.stringify({
            localized_message: "操作太频繁，请稍后再试",
          }),
          status: 400,
        });
      })
      .mockImplementationOnce((details) => {
        details.onload?.({
          finalUrl: details.url,
          responseText: JSON.stringify({ msg: "没有评论权限" }),
          status: 403,
        });
      })
      .mockImplementationOnce((details) => {
        details.onload?.({
          finalUrl: details.url,
          responseText: "<html><body>Server Error</body></html>",
          status: 500,
        });
      });

    try {
      await expect(
        submitRexxarComment(
          {
            id: "202",
            kind: "review",
            pageHref: "https://book.douban.com/review/202/",
          },
          "测试评论",
          false,
          null,
          null
        )
      ).rejects.toThrow("操作太频繁，请稍后再试");
      await expect(
        submitRexxarComment(
          {
            id: "202",
            kind: "review",
            pageHref: "https://book.douban.com/review/202/",
          },
          "测试评论",
          false,
          null,
          null
        )
      ).rejects.toThrow("没有评论权限");
      await expect(
        submitRexxarComment(
          {
            id: "202",
            kind: "review",
            pageHref: "https://book.douban.com/review/202/",
          },
          "测试评论",
          false,
          null,
          null
        )
      ).rejects.toThrow("评论没有发送成功，请稍后重试");
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      restoreCookie();
    }
  });

  it("keeps same-origin submitRexxarComment on pageWindow.fetch", async () => {
    vi.stubGlobal("location", new URL("https://book.douban.com/subject/42/"));
    const restoreCookie = mockCookie(document, "ck=testck");
    const fetchSpy = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        Response.json({ comment: { id: "c2", text: "同域评论" } })
      )
    );
    vi.stubGlobal("fetch", fetchSpy);

    try {
      const comment = await submitRexxarComment(
        {
          id: "202",
          kind: "review",
          pageHref: "https://book.douban.com/review/202/",
        },
        "同域评论",
        false,
        null,
        null
      );

      expect(comment?.text).toBe("同域评论");
      expect(fetchSpy).toHaveBeenCalledWith(
        "https://m.douban.com/rexxar/api/v2/review/202/create_comment",
        expect.objectContaining({
          method: "POST",
          referrer: "https://book.douban.com/review/202/",
        })
      );
      expect(mockGmXhr).not.toHaveBeenCalled();
    } finally {
      restoreCookie();
    }
  });

  it("posts review votes to the resolved book or music origin and preserves movie default", async () => {
    const restoreCookie = mockCookie(document, "ck=voteck");
    vi.mocked(gmPost).mockResolvedValue(
      JSON.stringify({ r: 0, useful_count: 8, useless_count: 1 })
    );

    try {
      const bookResult = await postReviewVote(
        "26305613",
        "202",
        "useful",
        "https://book.douban.com/review/202/"
      );
      expect(bookResult).toStrictEqual({
        ok: true,
        usefulCount: 8,
        uselessCount: 1,
      });
      expect(gmPost).toHaveBeenNthCalledWith(
        1,
        "https://book.douban.com/j/review/202/useful",
        "ck=voteck",
        "https://book.douban.com/subject/26305613/",
        { "x-csrf-token": "voteck ck" }
      );

      await postReviewVote(
        "",
        "303",
        "useless",
        "https://music.douban.com/review/303/#comments"
      );
      expect(gmPost).toHaveBeenNthCalledWith(
        2,
        "https://music.douban.com/j/review/303/useless",
        "ck=voteck",
        "https://music.douban.com/review/303/",
        { "x-csrf-token": "voteck ck" }
      );

      await postReviewVote("999", "404", "useful");
      expect(gmPost).toHaveBeenNthCalledWith(
        3,
        "https://movie.douban.com/j/review/404/useful",
        "ck=voteck",
        "https://movie.douban.com/subject/999/",
        { "x-csrf-token": "voteck ck" }
      );

      await postReviewVote(
        "999",
        "review_505/../../bad",
        "useful",
        "https://book.douban.com/review/505/"
      );
      expect(gmPost).toHaveBeenNthCalledWith(
        4,
        "https://book.douban.com/j/review/review_505%2F..%2F..%2Fbad/useful",
        "ck=voteck",
        "https://book.douban.com/subject/999/",
        { "x-csrf-token": "voteck ck" }
      );
    } finally {
      restoreCookie();
    }
  });

  it("resolves relative review URLs against allowed location.origin, anchors /review/<id>, and encodes IDs", () => {
    vi.stubGlobal("location", new URL("https://book.douban.com/subject/42/"));
    expect(resolveReviewTarget("202", "/review/202/")).toStrictEqual({
      id: "202",
      origin: "https://book.douban.com",
      pageHref: "https://book.douban.com/review/202/",
    });

    expect(
      resolveReviewTarget("202", "https://book.douban.com/foo/review/202/")
    ).toStrictEqual({
      id: "202",
      origin: "https://movie.douban.com",
      pageHref: "https://movie.douban.com/review/202/",
    });

    expect(
      resolveReviewTarget("202/bad", "https://music.douban.com/review/202")
    ).toStrictEqual({
      id: "202/bad",
      origin: "https://music.douban.com",
      pageHref: "https://music.douban.com/review/202%2Fbad/",
    });

    vi.stubGlobal("location", new URL("https://evil.example/page"));
    expect(resolveReviewTarget("202", "/review/202/")).toStrictEqual({
      id: "202",
      origin: "https://movie.douban.com",
      pageHref: "https://movie.douban.com/review/202/",
    });
  });

  it("shows error fallback link to book/music review URL without substituting excerpt when cross-subdomain load fails or lacks body", async () => {
    vi.stubGlobal("location", new URL("https://www.douban.com/people/123/"));
    vi.stubGlobal("fetch", vi.fn<typeof fetch>());
    vi.mocked(gmGet).mockImplementation((url) => {
      if (url === "https://book.douban.com/review/202/") {
        return Promise.resolve(
          "<html><body><div>没有正文节点</div></body></html>"
        );
      }
      if (url === "https://music.douban.com/review/303/") {
        return Promise.reject(new Error("network error"));
      }
      return Promise.resolve(JSON.stringify({ comments: [], total: 0 }));
    });

    const bookRoot = renderIntoRoot(
      <ReviewContentModal
        onClose={() => {}}
        review={makeReview({
          content: "列表摘要不应该替代正文",
          id: "202",
          reviewUrl: "https://book.douban.com/review/202/",
        })}
      />
    );

    await vi.waitFor(() => {
      const errorLink = bookRoot.querySelector(".atv-review-modal-error a");
      expect(errorLink?.getAttribute("href")).toBe(
        "https://book.douban.com/review/202/"
      );
    });
    expect(
      bookRoot.querySelector(".atv-review-modal-body")?.textContent
    ).not.toContain("列表摘要不应该替代正文");

    const musicFailedRoot = renderIntoRoot(
      <ReviewContentModal
        onClose={() => {}}
        review={makeReview({
          content: "音乐长评摘要也不应该替代正文",
          id: "303",
          reviewUrl: "https://music.douban.com/review/303/",
        })}
      />
    );

    await vi.waitFor(() => {
      const errorLink = musicFailedRoot.querySelector(
        ".atv-review-modal-error a"
      );
      expect(errorLink?.getAttribute("href")).toBe(
        "https://music.douban.com/review/303/"
      );
    });
    expect(
      musicFailedRoot.querySelector(".atv-review-modal-body")?.textContent
    ).not.toContain("音乐长评摘要也不应该替代正文");

    const musicRoot = renderIntoRoot(
      <ReviewModal
        content={{ html: null, status: "error" }}
        onClose={() => {}}
        review={makeReview({
          id: "303",
          reply: {
            href: "https://music.douban.com/review/303/#comments",
            label: "2回应",
          },
        })}
      />
    );
    expect(
      musicRoot.querySelector(".atv-review-modal-error a")?.getAttribute("href")
    ).toBe("https://music.douban.com/review/303/");

    const untrustedRoot = renderIntoRoot(
      <ReviewModal
        content={{ html: null, status: "error" }}
        onClose={() => {}}
        review={makeReview({
          id: "404",
          reviewUrl: "https://evil.example/review/404/",
        })}
      />
    );
    expect(
      untrustedRoot
        .querySelector(".atv-review-modal-error a")
        ?.getAttribute("href")
    ).toBe("https://movie.douban.com/review/404/");
  });
});
