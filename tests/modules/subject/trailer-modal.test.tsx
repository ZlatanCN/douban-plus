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
