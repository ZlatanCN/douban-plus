import { render } from "preact";
import { useState } from "preact/hooks";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SubjectCommentsPage } from "@/modules/subject-comments/presentation/page";
import type { SubjectCommentsNavigationState } from "@/modules/subject-comments/runtime/navigation";
import { doubanInterestActions } from "@/shared/components/interest-form/douban-interest";

import { createTestDoc, mockCookie } from "../../helpers/doc";
import { nativePage, pageData } from "./page-test-data";

const noVote = () => Promise.resolve({ ok: false });

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = vi.fn<
    NonNullable<typeof globalThis.GM_xmlhttpRequest>
  >() as never;
});

describe(SubjectCommentsPage, () => {
  const root = document.createElement("div");

  afterEach(() => {
    render(null, root);
  });

  it("renders all three browsing axes, full comment text, and native exits", () => {
    render(
      <SubjectCommentsPage data={pageData} doc={document} onVote={noVote} />,
      root
    );

    expect({
      content: root.querySelector(".atv-subject-comments-content")?.textContent,
      isClamped: root
        .querySelector(".atv-subject-comments-content")
        ?.classList.contains("is-clamped"),
      scoreCount: root.querySelectorAll(".atv-subject-comments-score-option")
        .length,
      statusCount: root.querySelectorAll(".atv-subject-comments-status").length,
      subjectHref: root.querySelector<HTMLAnchorElement>(
        ".atv-subject-comments-back"
      )?.href,
      title: root.querySelector("h1")?.textContent,
    }).toStrictEqual({
      content: pageData.comments[0]?.content,
      isClamped: false,
      scoreCount: 4,
      statusCount: 3,
      subjectHref: pageData.subjectHref,
      title: "权力的游戏 第一季",
    });
  });

  it("sizes the status index to the native options and preserves their order and selection", () => {
    const variants = [
      pageData.statuses.slice(1, 2).map((status) => ({
        ...status,
        active: true,
      })),
      pageData.statuses
        .filter((status) => status.value !== "N")
        .map((status) => ({ ...status, active: status.value === "F" })),
      pageData.statuses.map((status) => ({
        ...status,
        active: status.value === "F",
      })),
    ];

    for (const statuses of variants) {
      render(
        <SubjectCommentsPage
          data={{ ...pageData, statuses }}
          doc={document}
          onVote={noVote}
        />,
        root
      );

      const index = root.querySelector<HTMLElement>(
        ".atv-subject-comments-status-index"
      );
      const links = [
        ...root.querySelectorAll<HTMLAnchorElement>(
          ".atv-subject-comments-status"
        ),
      ];

      expect(
        index?.style.getPropertyValue("--atv-subject-comments-status-count")
      ).toBe(String(statuses.length));
      expect(
        links.map((link) => ({
          active: link.getAttribute("aria-current") === "page",
          count: link.querySelector("strong")?.textContent,
          href: link.href,
          label: link.querySelector("span")?.textContent,
        }))
      ).toStrictEqual(
        statuses.map((status) => ({
          active: status.active,
          count: new Intl.NumberFormat("zh-CN").format(status.count),
          href: status.href,
          label: status.label,
        }))
      );
    }
  });

  it("keeps the reading stream in place while a selected browsing axis loads", () => {
    const navigate = vi.fn<(href: string, label: string) => void>();
    const navigation: SubjectCommentsNavigationState = {
      data: pageData,
      dismissFailure: vi.fn<() => void>(),
      failure: null,
      navigate,
      pending: null,
      refresh: vi.fn<() => Promise<boolean>>().mockResolvedValue(true),
      retry: vi.fn<() => void>(),
      version: 0,
    };
    render(
      <SubjectCommentsPage
        doc={document}
        navigation={navigation}
        onVote={noVote}
      />,
      root
    );

    root
      .querySelectorAll<HTMLAnchorElement>(".atv-subject-comments-status")[1]
      ?.click();

    expect(navigate).toHaveBeenCalledWith(
      pageData.statuses[1]?.href,
      pageData.statuses[1]?.label
    );

    render(
      <SubjectCommentsPage
        doc={document}
        onVote={noVote}
        navigation={{
          ...navigation,
          pending: {
            href: pageData.statuses[1]?.href ?? "",
            label: "在看",
            source: "user",
          },
        }}
      />,
      root
    );
    expect(
      root
        .querySelector(".atv-subject-comments-stream")
        ?.getAttribute("aria-busy")
    ).toBe("true");
    expect(
      root.querySelector(".atv-subject-comments-stream")?.classList
    ).toContain("is-loading");
    expect(
      root.querySelectorAll(".atv-subject-comments-status")[1]?.classList
    ).toContain("is-active");
  });

  it("submits a vote through the page action and reconciles the server count", async () => {
    const { cleanup, doc } = createTestDoc(
      nativePage,
      "/subject/3016187/comments"
    );
    const restoreCookie = mockCookie(doc, "ck=token");
    const voteRequest = Promise.withResolvers<{
      count: number;
      ok: true;
    }>();
    const onVote = vi
      .fn<(commentId: string) => Promise<{ count: number; ok: true }>>()
      .mockReturnValue(voteRequest.promise);

    render(
      <SubjectCommentsPage data={pageData} doc={doc} onVote={onVote} />,
      root
    );
    root
      .querySelector<HTMLButtonElement>(".atv-subject-comments-vote")
      ?.click();

    await vi.waitFor(() =>
      expect(onVote).toHaveBeenCalledExactlyOnceWith(pageData.comments[0]?.id)
    );
    expect(
      root.querySelector(".atv-subject-comments-vote .atv-vote-count")
        ?.textContent
    ).toBe("43");
    expect(
      root
        .querySelector<HTMLButtonElement>(".atv-subject-comments-vote")
        ?.getAttribute("aria-pressed")
    ).toBe("true");
    expect(root.textContent).not.toContain("正在点赞");

    voteRequest.resolve({ count: 43, ok: true });
    await vi.waitFor(() =>
      expect(
        root.querySelector(".atv-subject-comments-vote .atv-vote-count")
          ?.textContent
      ).toBe("43")
    );

    expect(onVote).toHaveBeenCalledExactlyOnceWith(pageData.comments[0]?.id);
    expect(
      root.querySelector<HTMLButtonElement>(".atv-subject-comments-vote")
        ?.disabled
    ).toBeTruthy();
    restoreCookie();
    cleanup();
  });

  it("opens the shared interest form directly for a signed-in user", async () => {
    const { cleanup, doc } = createTestDoc(
      nativePage,
      "/subject/3016187/comments"
    );
    const restoreCookie = mockCookie(doc, "ck=token");
    const write = doc.querySelector<HTMLAnchorElement>(".a_collect_btn");
    const onWrite = vi.fn<(event: Event) => void>();
    write?.addEventListener("click", onWrite);

    render(
      <SubjectCommentsPage data={pageData} doc={doc} onVote={noVote} />,
      root
    );
    root
      .querySelector<HTMLButtonElement>(".atv-subject-comments-write")
      ?.click();

    await Promise.resolve();

    expect(root.querySelector("#atv-interest-modal")).not.toBeNull();
    expect(onWrite).not.toHaveBeenCalled();

    restoreCookie();
    cleanup();
  });

  it("synchronizes the current list after saving a short comment", async () => {
    const { cleanup, doc } = createTestDoc(
      nativePage,
      "/subject/3016187/comments"
    );
    const restoreCookie = mockCookie(doc, "ck=token");
    const post = vi
      .spyOn(doubanInterestActions, "post")
      .mockResolvedValue({ ok: true });
    vi.spyOn(doubanInterestActions, "fetch").mockResolvedValue({
      isPrivate: false,
      myTags: [],
      popularTags: [],
      shareToBroadcast: false,
      status: "none",
      tags: [],
    });
    vi.spyOn(doubanInterestActions, "read").mockRejectedValue(
      new Error("Read unavailable")
    );
    const content = "刚刚发布的短评";

    const CommentsHarness = () => {
      const [data, setData] = useState(pageData);
      const navigation: SubjectCommentsNavigationState = {
        data,
        dismissFailure: () => {},
        failure: null,
        navigate: () => {},
        pending: null,
        refresh: () => {
          setData({
            ...pageData,
            comments: pageData.comments.map((comment) => ({
              ...comment,
              content,
            })),
          });
          return Promise.resolve(true);
        },
        retry: () => {},
        version: 0,
      };
      return (
        <SubjectCommentsPage
          doc={doc}
          navigation={navigation}
          onVote={noVote}
        />
      );
    };

    try {
      render(<CommentsHarness />, root);
      root
        .querySelector<HTMLButtonElement>(".atv-subject-comments-write")
        ?.click();
      const submit = () =>
        root.querySelector<HTMLButtonElement>(".atv-interest-modal-submit");
      await vi.waitFor(() => {
        expect(submit()).not.toBeNull();
        expect(submit()?.disabled).toBeFalsy();
      });
      const draft = root.querySelector<HTMLTextAreaElement>(
        "#atv-interest-modal-comment"
      );
      if (!draft) {
        throw new Error("Missing short comment field");
      }
      draft.value = content;
      draft.dispatchEvent(new Event("input", { bubbles: true }));
      await Promise.resolve();
      submit()?.click();

      await vi.waitFor(() => {
        expect(post).toHaveBeenCalledExactlyOnceWith(
          pageData.subjectId,
          "collect",
          expect.objectContaining({ comment: content })
        );
        expect(
          root.querySelector(".atv-subject-comments-content")?.textContent
        ).toBe(content);
        expect(root.querySelector("#atv-interest-modal")).toBeNull();
      });
    } finally {
      vi.restoreAllMocks();
      restoreCookie();
      cleanup();
    }
  });
});
