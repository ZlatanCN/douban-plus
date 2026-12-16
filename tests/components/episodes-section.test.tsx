import type { ComponentProps } from "preact";
import { describe, expect, it, vi } from "vitest";

import { EpisodesSection } from "@/modules/subject/media/episodes-section";

import { renderIntoRoot } from "../helpers/render";

describe(EpisodesSection, () => {
  it.each([
    {
      provider: "IMDb",
      stillUrl: "https://m.media-amazon.com/images/M/example@._V1_.jpg",
      previewSrc:
        "https://m.media-amazon.com/images/M/example@._V1_QL85_UX840_.jpg",
      src: "https://m.media-amazon.com/images/M/example@._V1_.jpg",
    },
    {
      provider: "TMDB",
      stillUrl: "https://image.tmdb.org/t/p/w500/example.jpg",
      previewSrc: "https://image.tmdb.org/t/p/w500/example.jpg",
      src: "https://image.tmdb.org/t/p/original/example.jpg",
    },
  ])(
    "uses a $provider preview and opens the original episode still",
    ({ stillUrl, previewSrc, src }) => {
      const onOpenImage =
        vi.fn<ComponentProps<typeof EpisodesSection>["onOpenImage"]>();
      const root = renderIntoRoot(
        <EpisodesSection
          episodes={[{ number: 7, title: "第七集", stillUrl }]}
          onOpenImage={onOpenImage}
        />
      );
      expect(root.querySelector("img")?.src).toBe(previewSrc);
      const trigger = root.querySelector<HTMLButtonElement>(
        ".atv-episode-image-trigger"
      );
      trigger?.click();
      expect(onOpenImage).toHaveBeenCalledWith(
        expect.objectContaining({ previewSrc, src }),
        trigger
      );
    }
  );
});
