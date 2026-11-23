import { describe, expect, it } from "vitest";

import { SeriesSection } from "@/modules/subject/media";
import type { ResolvedSeriesItem } from "@/modules/subject/runtime/types";

import { renderIntoRoot } from "../../helpers/render";

const makeItem = (
  overrides?: Partial<ResolvedSeriesItem>
): ResolvedSeriesItem => ({
  isCurrent: false,
  link: "https://movie.douban.com/subject/1/",
  poster: "https://img1.doubanio.com/poster.jpg",
  rating: "9.5",
  title: "第一季",
  ...overrides,
});

describe(SeriesSection, () => {
  it("renders nothing when items array is empty", () => {
    const root = renderIntoRoot(<SeriesSection items={[]} />);
    expect(root.firstElementChild).toBeNull();
  });

  it("renders section structure and header", () => {
    const root = renderIntoRoot(<SeriesSection items={[makeItem()]} />);
    const section = root.querySelector<HTMLElement>("#atv-series");
    expect(section?.tagName).toBe("SECTION");
    expect(section?.classList.contains("atv-section")).toBeTruthy();
    expect(section?.querySelector("h2.atv-section-h")?.textContent).toBe(
      "系列"
    );
  });

  it("uses the shared section more-link copy", () => {
    const root = renderIntoRoot(
      <SeriesSection
        items={[makeItem()]}
        moreLink={{
          href: "https://movie.douban.com/subject/series/",
          text: "查看全部 →",
        }}
      />
    );

    expect(root.querySelector(".atv-section-more")?.textContent).toBe(
      "查看全部 →"
    );
  });

  it("renders card with poster, title and external link attrs", () => {
    const root = renderIntoRoot(<SeriesSection items={[makeItem()]} />);
    const card = root.querySelector<HTMLAnchorElement>(".atv-series-card");
    expect(card?.tagName).toBe("A");
    expect(card?.href).toContain("/subject/1/");
    expect(card?.target).toBe("_blank");
    expect(card?.rel).toBe("noopener");
    expect(card?.querySelector(".atv-series-poster img")).not.toBeNull();
  });

  it("renders card with title and rating text", () => {
    const root = renderIntoRoot(<SeriesSection items={[makeItem()]} />);
    const card = root.querySelector<HTMLAnchorElement>(".atv-series-card");
    expect(card?.querySelector(".atv-series-title")?.textContent).toBe(
      "第一季"
    );
    expect(card?.querySelector(".atv-poster-rating-badge")?.textContent).toBe(
      "9.5"
    );
  });

  it("formats integer scores with one decimal place", () => {
    const root = renderIntoRoot(
      <SeriesSection items={[makeItem({ rating: "9" })]} />
    );

    expect(root.querySelector(".atv-poster-rating-badge")?.textContent).toBe(
      "9.0"
    );
  });

  it("marks the runtime-resolved current series without reading location", () => {
    const root = renderIntoRoot(
      <SeriesSection
        items={[
          makeItem({
            isCurrent: true,
            link: "https://example.com/not-current",
          }),
        ]}
      />
    );

    expect(
      root.querySelector(".atv-series-card")?.classList.contains("is-active")
    ).toBeTruthy();
  });

  it("uses a non-anchor card when link is empty", () => {
    const root = renderIntoRoot(
      <SeriesSection items={[makeItem({ link: "" })]} />
    );
    expect(root.querySelector(".atv-series-card")?.tagName).not.toBe("A");
  });

  it("shows placeholder when poster is missing and omits empty rating", () => {
    const root = renderIntoRoot(
      <SeriesSection items={[makeItem({ poster: "", rating: "" })]} />
    );
    expect(root.querySelector(".atv-poster-placeholder")).not.toBeNull();
    expect(root.querySelector(".atv-poster-rating-badge")).toBeNull();
  });
});
