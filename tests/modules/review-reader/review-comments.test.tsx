import { describe, expect, it, vi } from "vitest";

import { ReviewContentModal } from "@/domains/review-reader";
import { gmGet } from "@/shared/utils/request";

import { renderIntoRoot } from "../../helpers/render";

vi.mock(import("@/shared/utils/request"), async (importOriginal) => ({
  ...(await importOriginal()),
  gmGet: vi.fn<typeof gmGet>(),
}));

describe(ReviewContentModal, () => {
  it("reads and sends replies to replies within the same thread", async () => {
    vi.mocked(gmGet).mockImplementation((url) => {
      const { pathname: path, searchParams } = new URL(url);
      if (path.endsWith("/allow_comment")) {
        return Promise.resolve(JSON.stringify({ allow_comment: true }));
      }
      if (path.endsWith("/comment/root/replies")) {
        if (searchParams.get("start") === "3") {
          return Promise.resolve(
            JSON.stringify({
              replies: [{ id: "new", text: "刚发出的回应" }],
              total: 4,
            })
          );
        }
        return Promise.resolve(
          JSON.stringify({
            replies: [
              {
                author: {
                  avatar: "https://img2.doubanio.com/icon/up123-1.jpg",
                  name: "作者甲",
                },
                id: "child",
                text: "被引用的回复",
                total_replies: 1,
              },
              {
                id: "sibling",
                ref_comment: {
                  author: { name: "作者甲" },
                  id: "child",
                  text: "被引用的回复",
                },
                text: "同级的下一条",
              },
            ],
            total: 3,
          })
        );
      }
      return Promise.resolve(
        JSON.stringify({
          comments: [
            {
              id: "root",
              replies: [{ id: "initial", text: "预览回复" }],
              total_replies: 3,
            },
          ],
          total: 1,
        })
      );
    });
    const fetchReview = vi.fn<typeof fetch>((_url, options) =>
      Promise.resolve(
        options?.method === "POST"
          ? Response.json({ comment: { id: "new", text: "刚发出的回应" } })
          : new Response('<div class="review-content">正文</div>')
      )
    );
    vi.stubGlobal("location", new URL("https://movie.douban.com/subject/1/"));
    vi.stubGlobal("fetch", fetchReview);
    try {
      const root = renderIntoRoot(
        <ReviewContentModal
          isAuthenticated
          onClose={() => {}}
          review={{
            avatar: "",
            content: "摘要",
            id: "4931491",
            link: "",
            name: "影迷",
            ratingWord: "",
            spoiler: false,
            stars: 0,
            time: "",
            title: "影评",
            usefulCount: 0,
            uselessCount: 0,
          }}
        />
      );

      root.querySelector<HTMLButtonElement>(".atv-reader-toggle")?.click();
      const parent = () => root.querySelector(".atv-photo-comment");
      const rootPagination = () =>
        parent()?.querySelector<HTMLButtonElement>(
          ":scope > .atv-photo-comment-replies-more button"
        );
      await vi.waitFor(() =>
        expect(rootPagination()?.textContent).toContain("剩余 2 条")
      );
      rootPagination()?.click();

      const parentReplies = () =>
        parent()?.querySelector(":scope > .atv-photo-comment-replies");
      await vi.waitFor(() => {
        const sibling = parentReplies()?.children.item(2);
        expect({
          avatar: parentReplies()
            ?.children.item(1)
            ?.querySelector("img")
            ?.getAttribute("src"),
          fallbackAvatar: sibling?.querySelector(
            ".atv-photo-comment-avatar.is-fallback"
          )?.textContent,
          count: parentReplies()?.children.length,
          nestedPagination: parentReplies()?.querySelector(
            ".atv-photo-comment-replies-toggle"
          ),
          quote: sibling?.querySelector("blockquote")?.textContent,
          remaining: rootPagination(),
          text: sibling?.querySelector(".atv-photo-comment-reply-body")
            ?.textContent,
        }).toStrictEqual({
          avatar: "https://img2.doubanio.com/icon/up123-1.jpg",
          fallbackAvatar: "匿",
          count: 3,
          nestedPagination: null,
          quote: "作者甲：被引用的回复",
          remaining: null,
          text: expect.stringContaining("同级的下一条"),
        });
      });

      parentReplies()
        ?.querySelector<HTMLButtonElement>('button[aria-label="回应作者甲"]')
        ?.click();
      const draft = await vi.waitFor(() => {
        const input = root.querySelector<HTMLTextAreaElement>(
          "#atv-review-comment-draft"
        );
        if (!input) {
          throw new Error("Missing reply input");
        }
        return input;
      });
      draft.value = "刚发出的回应";
      draft.dispatchEvent(new Event("input", { bubbles: true }));
      await Promise.resolve();
      root
        .querySelector(".atv-photo-comment-composer")
        ?.dispatchEvent(
          new Event("submit", { bubbles: true, cancelable: true })
        );
      await vi.waitFor(() => expect(parentReplies()?.children).toHaveLength(4));
      const post = fetchReview.mock.calls.find(
        ([, options]) => options?.method === "POST"
      );
      const body = post?.[1]?.body;
      expect(body instanceof FormData ? body.get("ref_cid") : null).toBe(
        "child"
      );
      expect(gmGet).toHaveBeenCalledWith(
        expect.stringMatching(/\/comment\/root\/replies\?.*start=3/u),
        expect.any(String)
      );
      const sent = parentReplies()?.children.item(3);
      expect({
        quote: sent?.querySelector("blockquote")?.textContent,
        remaining: rootPagination(),
        text: sent?.querySelector(".atv-photo-comment-reply-body")?.textContent,
      }).toStrictEqual({
        quote: "作者甲：被引用的回复",
        remaining: null,
        text: expect.stringContaining("刚发出的回应"),
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
