// @vitest-environment-options {"url":"https://movie.douban.com/subject/3016187/comments"}
import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  isSubjectCommentsPage,
  mountSubjectComments,
} from "@/modules/subject-comments";
import { SubjectCommentsRuntimePage } from "@/modules/subject-comments/runtime/page";

import { createTestDoc } from "../../helpers/doc";
import { activateLink } from "../../helpers/link-activation";
import {
  nativePage,
  nativePageWithoutWatchingStatus,
  pageData,
} from "./page-test-data";

vi.hoisted(() => {
  globalThis.GM_xmlhttpRequest = vi.fn<
    NonNullable<typeof globalThis.GM_xmlhttpRequest>
  >() as never;
});

describe(mountSubjectComments, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("keeps locked short-comment links native for modified clicks and lets history take priority", async () => {
    const path = "/subject/3016187/comments";
    const { cleanup, doc } = createTestDoc(nativePage, path);
    const { history } = window;
    history.replaceState(null, "", `${path}?start=20`);
    history.pushState(null, "", path);

    const response = Promise.withResolvers<Response>();
    const nativeTitle = "权力的游戏 第一季的短评";
    const fetchPage = vi
      .fn<typeof fetch>()
      .mockReturnValueOnce(response.promise)
      .mockResolvedValueOnce(
        new Response(nativePage.replace(nativeTitle, "上一页的短评"))
      )
      .mockResolvedValueOnce(new Response(nativePage));
    vi.stubGlobal("fetch", fetchPage);

    try {
      mountSubjectComments(doc);
      const root = doc.querySelector("#atv-douban-root");
      const status = root?.querySelector<HTMLAnchorElement>(
        '.atv-subject-comments-status[href*="status=N"]'
      );
      if (!status) {
        throw new Error("Missing short-comment status link");
      }
      expect([activateLink(status), activateLink(status)]).toStrictEqual([
        true,
        true,
      ]);
      expect(fetchPage).toHaveBeenCalledOnce();
      await vi.waitFor(() =>
        expect(root?.querySelector('[aria-busy="true"]')).not.toBeNull()
      );

      const lockedLinks = [
        ...(root?.querySelectorAll<HTMLAnchorElement>(
          'a[aria-disabled="true"]'
        ) ?? []),
      ];
      expect(
        lockedLinks.map((link) => [
          activateLink(link),
          activateLink(link, { metaKey: true, detail: 1 }),
        ])
      ).toStrictEqual(Array.from({ length: 10 }, () => [true, false]));
      expect(fetchPage).toHaveBeenCalledOnce();

      history.back();
      await vi.waitFor(() =>
        expect({
          title: root?.querySelector("h1")?.textContent,
          search: window.location.search,
          aborted: fetchPage.mock.calls[0]?.[1]?.signal?.aborted,
        }).toStrictEqual({
          title: "上一页",
          search: "?start=20",
          aborted: true,
        })
      );
      response.resolve(
        new Response(nativePage.replace(nativeTitle, "过时的短评"))
      );

      history.forward();
      await vi.waitFor(() =>
        expect({
          title: root?.querySelector("h1")?.textContent,
          search: window.location.search,
        }).toStrictEqual({ title: "权力的游戏 第一季", search: "" })
      );
    } finally {
      response.resolve(new Response(null, { status: 500 }));
      cleanup();
    }
  });

  it("locks the short-comment empty-state exit during navigation", async () => {
    // The native extractor rejects empty short-comment lists, so provide the
    // empty data at the runtime page entry and exercise its real navigation.
    const { cleanup, doc } = createTestDoc(
      nativePage,
      "/subject/3016187/comments"
    );
    const root = doc.createElement("div");
    const response = Promise.withResolvers<Response>();
    const fetchPage = vi.fn<typeof fetch>().mockReturnValue(response.promise);
    vi.stubGlobal("fetch", fetchPage);

    try {
      render(
        <SubjectCommentsRuntimePage
          data={{ ...pageData, comments: [] }}
          doc={doc}
        />,
        root
      );
      const exit = root.querySelector<HTMLAnchorElement>(
        ".atv-subject-comments-empty a"
      );
      if (!exit) {
        throw new Error("Missing short-comment empty-state exit");
      }
      activateLink(exit);
      await vi.waitFor(() =>
        expect(exit.getAttribute("aria-disabled")).toBe("true")
      );
      expect([
        activateLink(exit),
        activateLink(exit, { shiftKey: true, detail: 1 }),
      ]).toStrictEqual([true, false]);
      expect(fetchPage).toHaveBeenCalledOnce();
    } finally {
      response.resolve(new Response(null, { status: 500 }));
      render(null, root);
      cleanup();
    }
  });

  it("matches only the short-comments secondary route", () => {
    expect(
      isSubjectCommentsPage({
        hostname: "movie.douban.com",
        pathname: "/subject/3016187/comments",
      })
    ).toBeTruthy();
    expect(
      isSubjectCommentsPage({
        hostname: "movie.douban.com",
        pathname: "/subject/3016187/comments/",
      })
    ).toBeTruthy();
    expect(
      isSubjectCommentsPage({
        hostname: "movie.douban.com",
        pathname: "/subject/3016187/photos",
      })
    ).toBeFalsy();
    expect(
      isSubjectCommentsPage({
        hostname: "movie.douban.com",
        pathname: "/subject/3016187/",
      })
    ).toBeFalsy();
  });

  it("mounts only after complete extraction", () => {
    const ready = createTestDoc(nativePage, "/subject/3016187/comments");
    const withoutWatchingStatus = createTestDoc(
      nativePageWithoutWatchingStatus,
      "/subject/3016187/comments?status=P"
    );
    const fallback = createTestDoc(
      '<main id="content"><h1>作品甲的短评</h1></main>',
      "/subject/123/comments"
    );

    mountSubjectComments(ready.doc);
    mountSubjectComments(withoutWatchingStatus.doc);
    mountSubjectComments(fallback.doc);

    expect({
      fallbackEnhanced: fallback.doc.body.classList.contains("atv-enhanced"),
      fallbackRoot: fallback.doc.querySelector("#atv-douban-root"),
      readyEnhanced: ready.doc.body.classList.contains("atv-enhanced"),
      readyTitle: ready.doc.querySelector("#atv-douban-root h1")?.textContent,
      withoutWatchingStatusEnhanced:
        withoutWatchingStatus.doc.body.classList.contains("atv-enhanced"),
      withoutWatchingStatusTitle: withoutWatchingStatus.doc.querySelector(
        "#atv-douban-root h1"
      )?.textContent,
    }).toStrictEqual({
      fallbackEnhanced: false,
      fallbackRoot: null,
      readyEnhanced: true,
      readyTitle: "权力的游戏 第一季",
      withoutWatchingStatusEnhanced: true,
      withoutWatchingStatusTitle: "权力的游戏 第一季",
    });

    ready.cleanup();
    withoutWatchingStatus.cleanup();
    fallback.cleanup();
  });
});
