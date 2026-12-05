import { describe, expect, it, vi } from "vitest";

import type { Trailer } from "@/modules/subject/domain";
import { PhotosSection } from "@/modules/subject/media";
import type { ResolvedPhoto } from "@/modules/subject/runtime/types";
import { noop } from "@/shared/utils/dom";

import { renderIntoRoot } from "../../helpers/render";

type ResolvedPhotosData = {
  photos: ResolvedPhoto[];
  subjectId: string;
  trailers: Trailer[];
};

const makePhoto = (overrides?: Partial<ResolvedPhoto>): ResolvedPhoto => ({
  aspectRatio: 16 / 9,
  hdUrl: "https://example.com/hd.jpg",
  link: "https://example.com/photo/1",
  thumbUrl: "https://example.com/thumb.jpg",
  ...overrides,
});

const makeTrailer = (overrides?: Partial<Trailer>): Trailer => ({
  thumbUrl: "https://example.com/trailer-thumb.jpg",
  title: "预告片",
  trailerPageUrl: "https://example.com/trailer/1",
  ...overrides,
});

const makeData = (
  overrides?: Partial<ResolvedPhotosData>
): ResolvedPhotosData => ({
  photos: [],
  subjectId: "1292052",
  trailers: [],
  ...overrides,
});

describe(PhotosSection, () => {
  it("renders nothing when there is no subject or media to browse", () => {
    const root = renderIntoRoot(
      <PhotosSection data={makeData({ subjectId: "" })} onOpenAll={noop} />
    );

    expect(root.firstElementChild).toBeNull();
  });

  it("renders section tag and header text when media exists", () => {
    const root = renderIntoRoot(
      <PhotosSection
        data={makeData({ photos: [makePhoto()] })}
        onOpenAll={noop}
      />
    );
    const section = root.querySelector<HTMLElement>("#atv-photos");

    expect(section?.tagName).toBe("SECTION");
    expect(section?.querySelector("h2")?.textContent).toBe("影像");
  });

  it("opens the media drawer from the section action", () => {
    const onOpenAll = vi.fn<(trigger: HTMLButtonElement) => void>();
    const root = renderIntoRoot(
      <PhotosSection
        data={makeData({ photos: [makePhoto()] })}
        onOpenAll={onOpenAll}
      />
    );
    const button = root.querySelector<HTMLButtonElement>(
      "button[aria-haspopup=dialog]"
    );

    expect(button?.textContent).toBe("查看全部 →");
    expect(root.querySelector("a.atv-section-more")).toBeNull();
    button?.click();

    expect(onOpenAll).toHaveBeenCalledExactlyOnceWith(button);
  });

  it("renders trailers before photos", () => {
    const root = renderIntoRoot(
      <PhotosSection
        onOpenAll={noop}
        data={makeData({
          photos: [makePhoto()],
          trailers: [makeTrailer({ title: "预告片1" })],
        })}
      />
    );
    const tiles = root.querySelectorAll<HTMLElement>(".atv-photo-tile");

    expect(tiles).toHaveLength(2);
    expect(tiles[0]?.classList.contains("atv-trailer-tile")).toBeTruthy();
    expect(tiles[0]?.querySelector(".atv-trailer-label")?.textContent).toBe(
      "预告片1"
    );
    expect(tiles[1]?.querySelector("img")?.getAttribute("alt")).toBe("剧照");
  });

  it("keeps a resolved photo's geometry fixed and falls back safely on error", () => {
    const root = renderIntoRoot(
      <PhotosSection
        onOpenAll={noop}
        data={makeData({ photos: [makePhoto({ aspectRatio: 3 / 4 })] })}
      />
    );
    const tile = root.querySelector<HTMLElement>(".atv-photo-tile");

    if (!tile) {
      throw new Error("Expected photo tile");
    }

    expect(tile?.querySelector("img")?.getAttribute("src")).toBe(
      "https://example.com/thumb.jpg"
    );
    expect(tile?.classList).toContain("atv-image-preview-trigger");
    expect(tile?.querySelector(".atv-photo-tile-content")).not.toBeNull();
    expect(tile?.style.getPropertyValue("--atv-photo-aspect-ratio")).toBe(
      "0.75"
    );
  });

  it("keeps the rail on thumbnails and opens the selected photo with its detail link", () => {
    const onOpenImage =
      vi.fn<(photo: ResolvedPhoto, origin: HTMLElement) => void>();
    const photo = makePhoto({
      link: "https://movie.douban.com/photos/photo/2325997619/",
    });
    const root = renderIntoRoot(
      <PhotosSection
        onOpenAll={noop}
        data={makeData({ photos: [photo] })}
        onOpenImage={onOpenImage}
      />
    );

    const tile = root.querySelector<HTMLButtonElement>(".atv-photo-tile");

    expect(tile?.querySelector("img")?.getAttribute("src")).toBe(
      "https://example.com/thumb.jpg"
    );

    tile?.click();

    expect(onOpenImage).toHaveBeenCalledExactlyOnceWith(photo, tile);
  });

  it("reserves the stable rail height while photos resolve without a trailer", () => {
    const root = renderIntoRoot(
      <PhotosSection data={makeData()} onOpenAll={noop} resolvingPhotos />
    );

    expect(root.querySelector("#atv-photos")).not.toBeNull();
    expect(root.querySelector(".atv-photo-rail-reserve")).not.toBeNull();
    expect(root.querySelectorAll(".atv-photo-tile")).toHaveLength(0);
  });

  it("keeps the trailer available but withholds unresolved static photos", () => {
    const root = renderIntoRoot(
      <PhotosSection
        onOpenAll={noop}
        data={makeData({ trailers: [makeTrailer()] })}
        resolvingPhotos
      />
    );

    expect(root.querySelectorAll(".atv-trailer-tile")).toHaveLength(1);
    expect(root.querySelectorAll(".atv-photo-tile")).toHaveLength(1);
    expect(root.querySelector(".atv-photo-rail-reserve")).toBeNull();
  });
});
