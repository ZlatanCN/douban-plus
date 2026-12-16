import { afterEach, describe, expect, it, vi } from "vitest";

import type { Trailer } from "@/modules/subject/domain";
import { TrailerModal } from "@/modules/subject/media";
import { gmPostResponse } from "@/shared/utils/request";

import { mockCookie } from "../../helpers/doc";
import { renderIntoRoot } from "../../helpers/render";

vi.mock(import("@/shared/utils/request"), async (importOriginal) => ({
  ...(await importOriginal()),
  gmPostResponse: vi.fn<typeof gmPostResponse>(),
}));

const trailer: Trailer = {
  thumbUrl: "",
  title: "预告片",
  trailerPageUrl: "https://movie.douban.com/trailer/123/",
};

describe(TrailerModal, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("browses the playlist without switching, and keeps replies scoped to the selected trailer", async () => {
    const second = Promise.withResolvers<Response>();
    const fetchTrailer = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(`
        <script type="application/ld+json">{"embedUrl":"https://video.example.com/first.mp4"}</script>
        <div id="video-list-wp">
          <a class="pr-video" href="/trailer/123/"><img src="https://img3.doubanio.com/img/trailer/medium/2574663143.jpg"><strong>第一支</strong></a>
          <a class="pr-video" href="/trailer/124/"><strong>第二支</strong></a>
          <a class="pr-video" href="/trailer/125/"><strong>第三支</strong></a>
          <a class="pr-video" href="/trailer/126/"><strong>第四支</strong></a>
        </div>
        <div id="comments">
          <div class="comment-item" data-cid="1">
            <div class="content"><p>第一支的回应</p></div>
            <div class="cmt-img">
              <img data-orig="https://img3.doubanio.com/view/photo/large/public/p2937680607.webp">
              <img src="https://img3.doubanio.com/view/photo/large/public/p2937680607.webp">
              <img class="loading" src="https://img3.doubanio.com/pics/loading.gif">
              <img src="https://img3.doubanio.com/f/olivia/pics/loading.gif?v=1">
            </div>
          </div>
        </div>
      `)
      )
      .mockReturnValueOnce(second.promise);
    vi.stubGlobal("fetch", fetchTrailer);
    const root = renderIntoRoot(
      <TrailerModal onClose={() => {}} trailer={trailer} />
    );
    const activeList = () =>
      root.querySelector(
        ".atv-trailer-response-page:not([hidden]) .atv-photo-comments-list"
      );
    await vi.waitFor(() =>
      expect(root.querySelector("#atv-trailer-responses")).toHaveProperty(
        "inert",
        true
      )
    );
    const toggle = root.querySelector<HTMLButtonElement>(
      ".atv-trailer-response-toggle"
    );
    toggle?.click();
    await vi.waitFor(() =>
      expect(activeList()?.textContent).toContain("第一支的回应")
    );
    expect(toggle?.textContent).toBe("1");
    const firstComment = activeList()?.querySelector(".atv-photo-comment");
    expect(
      firstComment?.querySelector(".atv-photo-comment-author-row button")
        ?.textContent
    ).toBe("回应");
    expect(
      [
        ...(firstComment?.querySelectorAll(".atv-comment-attachments img") ??
          []),
      ].map((image) => image.getAttribute("src"))
    ).toStrictEqual([
      "https://img3.doubanio.com/view/photo/large/public/p2937680607.webp",
    ]);
    const attachment = firstComment?.querySelector<HTMLButtonElement>(
      ".atv-comment-attachment-toggle"
    );
    expect(attachment?.getAttribute("aria-expanded")).toBe("false");
    attachment?.click();
    await vi.waitFor(() =>
      expect(attachment?.getAttribute("aria-expanded")).toBe("true")
    );
    attachment?.click();
    await vi.waitFor(() =>
      expect(attachment?.getAttribute("aria-expanded")).toBe("false")
    );
    const thumbnail = await vi.waitFor(() => {
      const image = root.querySelector<HTMLImageElement>(
        ".atv-trailer-choice img"
      );
      expect(image?.src).toBe(
        "https://img3.doubanio.com/img/trailer/medium/2574663143.jpg"
      );
      return image;
    });
    thumbnail?.dispatchEvent(new Event("error"));
    expect(thumbnail?.src).toBe(
      "https://img1.doubanio.com/img/trailer/medium/2574663143.jpg"
    );
    const initialVideo = root.querySelector("video");
    root.querySelector<HTMLButtonElement>(".atv-trailer-next")?.click();
    await vi.waitFor(() =>
      expect({
        sameVideo: root.querySelector("video") === initialVideo,
        thumbnail: root
          .querySelector(".atv-trailer-choice")
          ?.getAttribute("aria-label"),
        requestCount: fetchTrailer.mock.calls.length,
      }).toStrictEqual({
        sameVideo: true,
        thumbnail: "第四支",
        requestCount: 1,
      })
    );
    root.querySelector<HTMLButtonElement>(".atv-trailer-choice")?.click();
    await vi.waitFor(() => {
      expect(activeList()?.textContent).not.toContain("第一支的回应");
      expect(toggle?.textContent).toBe("");
    });
    second.resolve(
      new Response(`
      <script type="application/ld+json">{"embedUrl":"https://video.example.com/fourth.mp4"}</script>
      <div id="comments">
        <div class="comment-item" data-cid="2"><div class="content"><p>第四支的回应</p></div></div>
        <div class="comment-item" data-cid="3"><div class="content"><p>第四支的第二条回应</p></div></div>
      </div>
    `)
    );
    await vi.waitFor(() =>
      expect({
        comment: activeList()?.querySelector(".atv-photo-comment-copy")
          ?.textContent,
        src: root.querySelector("video")?.getAttribute("src"),
        count: toggle?.textContent,
        open: toggle?.getAttribute("aria-expanded"),
      }).toStrictEqual({
        comment: "第四支的回应",
        count: "2",
        src: "https://video.example.com/fourth.mp4",
        open: "true",
      })
    );
  });

  it("keeps the draft and loaded responses when one native POST cannot be confirmed", async () => {
    const restoreCookie = mockCookie(document, ["ck", "test-token"].join("="));
    const page = `
      <script type="application/ld+json">{"embedUrl":"https://video.example.com/first.mp4"}</script>
      <div id="comments">
        <div class="comment-item" data-cid="1"><div class="content"><p>已经加载的回应</p></div></div>
      </div>
      <form name="comment_form" action="add_comment"><input name="ck" value="token"></form>`;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(new Response(page)))
    );
    vi.mocked(gmPostResponse).mockResolvedValueOnce({
      finalUrl: trailer.trailerPageUrl,
      responseText: page,
      status: 200,
    });
    try {
      const root = renderIntoRoot(
        <TrailerModal onClose={() => {}} trailer={trailer} />
      );
      await vi.waitFor(() =>
        expect(root.querySelector("video")).not.toBeNull()
      );
      root
        .querySelector<HTMLButtonElement>(".atv-trailer-response-toggle")
        ?.click();
      const entry = await vi.waitFor(() => {
        const button = root.querySelector<HTMLButtonElement>(
          'button[aria-label="写下回应"]'
        );
        expect(button).not.toBeNull();
        return button;
      });
      entry?.click();
      const draft = await vi.waitFor(() => {
        const input = root.querySelector("textarea");
        if (!input) {
          throw new Error("Missing response input");
        }
        return input;
      });
      draft.value = "待确认的回应";
      draft.dispatchEvent(new Event("input", { bubbles: true }));
      await vi.waitFor(() =>
        expect(
          draft.form?.querySelector('button[type="submit"]')
        ).toHaveProperty("disabled", false)
      );
      draft.form?.dispatchEvent(
        new Event("submit", { bubbles: true, cancelable: true })
      );
      await vi.waitFor(() =>
        expect(root.textContent).toContain("未能确认回应是否发送成功")
      );
      expect(root.querySelector("textarea")?.value).toBe("待确认的回应");
      expect(root.textContent).toContain("已经加载的回应");
      expect(gmPostResponse).toHaveBeenCalledOnce();
    } finally {
      restoreCookie();
    }
  });

  it("shows the total for paginated responses without opening the panel", async () => {
    const last = Promise.withResolvers<Response>();
    const fetchTrailer = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(`
          <script type="application/ld+json">{"embedUrl":"https://video.example.com/first.mp4"}</script>
          <div id="comments">
            <div class="comment-item" data-cid="1"><div class="content"><p>首页回应</p></div></div>
          </div>
          <div class="paginator">
            <a href="/trailer/123/?start=30#comments">2</a>
            <a href="/trailer/123/?start=120#comments">5</a>
          </div>
        `)
      )
      .mockReturnValueOnce(last.promise);
    vi.stubGlobal("fetch", fetchTrailer);
    const root = renderIntoRoot(
      <TrailerModal onClose={() => {}} trailer={trailer} />
    );
    const toggle = root.querySelector<HTMLButtonElement>(
      ".atv-trailer-response-toggle"
    );
    await vi.waitFor(() =>
      expect(root.querySelector("video")?.getAttribute("src")).toBe(
        "https://video.example.com/first.mp4"
      )
    );
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    expect(toggle?.textContent).toBe("");
    last.resolve(
      new Response(`
        <div id="comments">
          <div class="comment-item" data-cid="121"><div class="content"><p>末页回应</p></div></div>
        </div>
        <div class="paginator"><a href="/trailer/123/?start=90#comments">4</a></div>
      `)
    );
    await vi.waitFor(() => expect(toggle?.textContent).toBe("121"));
    expect(new URL(String(fetchTrailer.mock.calls[1]?.[0])).search).toBe(
      "?start=120"
    );
    toggle?.click();
    await vi.waitFor(() => {
      expect(root.textContent).toContain("首页回应");
      expect(root.textContent).not.toContain("末页回应");
    });
  });

  it("acquires selected trailer content before rendering the video modal", async () => {
    const acquisition = Promise.withResolvers<Response>();
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockReturnValue(acquisition.promise)
    );
    const root = renderIntoRoot(
      <TrailerModal onClose={() => {}} trailer={trailer} />
    );
    const ring = root.querySelector(
      ".atv-video-player-buffering .atv-loading-spinner"
    );
    const video = root.querySelector("video");
    if (!video) {
      throw new Error("Missing video");
    }
    // Happy DOM fires canplay synchronously when src changes. Model a pending download.
    Object.defineProperty(video, "src", {
      get: () => video.getAttribute("src") ?? "",
      set: (value: string) => {
        video.setAttribute("src", value);
      },
    });
    expect(ring).not.toBeNull();

    acquisition.resolve(
      new Response(
        '<script type="application/ld+json">{"embedUrl":"https://video.example.com/embed.mp4"}</script>'
      )
    );
    await vi.waitFor(() =>
      expect({
        sameRing:
          root.querySelector(
            ".atv-video-player-buffering .atv-loading-spinner"
          ) === ring,
        src: root.querySelector("video")?.getAttribute("src"),
      }).toStrictEqual({
        sameRing: true,
        src: "https://video.example.com/embed.mp4",
      })
    );
  });

  it("reflects media state and lets the user seek through the trailer", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          new Response(
            '<script type="application/ld+json">{"embedUrl":"https://video.example.com/embed.mp4"}</script>'
          )
        )
    );
    const root = renderIntoRoot(
      <TrailerModal onClose={() => {}} trailer={trailer} />
    );
    const video = await vi.waitFor(() => {
      const element = root.querySelector<HTMLVideoElement>("video[src]");
      if (!element) {
        throw new Error("Missing video");
      }
      return element;
    });
    Object.defineProperty(video, "duration", { value: 120 });
    Object.defineProperty(video, "paused", { value: false });
    video.dispatchEvent(new Event("loadedmetadata"));
    video.dispatchEvent(new Event("play"));
    video.dispatchEvent(new Event("waiting"));
    await vi.waitFor(() =>
      expect({
        buffering: !!root.querySelector(
          ".atv-video-player-buffering .atv-loading-spinner"
        ),
        duration: root.querySelector<HTMLInputElement>(
          '[aria-label="播放进度"]'
        )?.max,
        pause: !!root.querySelector(
          '.atv-video-player-actions [aria-label="暂停"]'
        ),
      }).toStrictEqual({ buffering: true, duration: "120", pause: true })
    );
    const seek = root.querySelector<HTMLInputElement>(
      '[aria-label="播放进度"]'
    );
    if (!seek) {
      throw new Error("Missing seek control");
    }
    seek.value = "42";
    seek.dispatchEvent(new Event("input", { bubbles: true }));
    video.dispatchEvent(new Event("playing"));
    await vi.waitFor(() =>
      expect({
        buffering: !!root.querySelector(".atv-video-player-buffering"),
        elapsed: video.currentTime,
        time: root.querySelector(".atv-video-player-time")?.textContent,
      }).toStrictEqual({ buffering: false, elapsed: 42, time: "0:42 / 2:00" })
    );
  });
});
