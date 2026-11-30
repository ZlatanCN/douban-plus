import { afterEach, describe, expect, it, vi } from "vitest";

import type { Trailer } from "@/modules/subject/domain";
import { TrailerModal } from "@/modules/subject/media";

import { renderIntoRoot } from "../../helpers/render";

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
          <a class="pr-video" href="/trailer/123/"><strong>第一支</strong></a>
          <a class="pr-video" href="/trailer/124/"><strong>第二支</strong></a>
          <a class="pr-video" href="/trailer/125/"><strong>第三支</strong></a>
          <a class="pr-video" href="/trailer/126/"><strong>第四支</strong></a>
        </div>
        <div id="comments"><div class="comment-item" data-cid="1"><div class="content"><p>第一支的回应</p></div></div></div>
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
    root
      .querySelector<HTMLButtonElement>(".atv-trailer-response-toggle")
      ?.click();
    await vi.waitFor(() =>
      expect(activeList()?.textContent).toContain("第一支的回应")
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
    await vi.waitFor(() =>
      expect(activeList()?.textContent).not.toContain("第一支的回应")
    );
    second.resolve(
      new Response(`
      <script type="application/ld+json">{"embedUrl":"https://video.example.com/fourth.mp4"}</script>
      <div id="comments"><div class="comment-item" data-cid="2"><div class="content"><p>第四支的回应</p></div></div></div>
    `)
    );
    await vi.waitFor(() =>
      expect({
        comment: activeList()?.querySelector(".atv-photo-comment-copy")
          ?.textContent,
        src: root.querySelector("video")?.getAttribute("src"),
        open: root
          .querySelector(".atv-trailer-response-toggle")
          ?.getAttribute("aria-expanded"),
      }).toStrictEqual({
        comment: "第四支的回应",
        src: "https://video.example.com/fourth.mp4",
        open: "true",
      })
    );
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
