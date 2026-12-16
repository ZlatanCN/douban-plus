import { render } from "preact";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SeriesItem } from "@/modules/subject/domain";
import * as seriesRuntime from "@/modules/subject/runtime/use-series-runtime";

import { buildDoc, createTestDoc } from "../helpers/doc";

const initialSeries: SeriesItem = {
  link: "https://movie.douban.com/subject/initial/",
  poster: "",
  rating: "8.0",
  title: "初始系列",
};

const emptySeries: SeriesItem[] = [];

const SeriesRuntimeProbe = ({
  doc,
  initial = emptySeries,
}: {
  doc: Document;
  initial?: SeriesItem[];
}) => {
  const result = seriesRuntime.useSeriesRuntime(initial, doc);
  return (
    <output
      data-items={result.map((item) => item.title).join("|")}
      data-current-items={result
        .filter((item) => item.isCurrent)
        .map((item) => item.title)
        .join("|")}
    />
  );
};

const roots: Element[] = [];

const renderProbe = (doc: Document, initial?: SeriesItem[]): HTMLElement => {
  const root = document.createElement("div");
  roots.push(root);
  render(<SeriesRuntimeProbe doc={doc} initial={initial} />, root);
  return root;
};

const seriesItem = (season: string, id: number): string => `
  <div class="items-swiper-item">
    <div class="items-swiper-item-pic"><a href="https://movie.douban.com/subject/${id}/"></a></div>
    <div class="items-swiper-item-title"><a>第${season}季</a></div>
  </div>
`;

const firstSlide = [
  seriesItem("二", 6_558_062),
  seriesItem("三", 10_590_706),
  seriesItem("四", 23_232_876),
  seriesItem("五", 25_826_612),
  seriesItem("六", 25_862_357),
].join("");
const secondSlide = [
  seriesItem("七", 26_235_354),
  seriesItem("八", 26_584_183),
].join("");
const nativeSeriesOrder = "第二季|第三季|第四季|第五季|第六季|第七季|第八季";

const nativeSeriesMarkup = (active: number): string => `
  <div class="items-swiper">
    <div class="items-swiper-swiper">
      <div class="swiper-wrapper">
        <div class="swiper-slide swiper-slide-duplicate" data-swiper-slide-index="1">
          <div class="items-swiper-content">${secondSlide}</div>
        </div>
        <div class="swiper-slide ${active === 0 ? "swiper-slide-active" : "swiper-slide-duplicate-next"}" data-swiper-slide-index="0">
          <div class="items-swiper-content">${firstSlide}</div>
        </div>
        <div class="swiper-slide ${active === 1 ? "swiper-slide-active" : "swiper-slide-duplicate-prev"}" data-swiper-slide-index="1">
          <div class="items-swiper-content">${secondSlide}</div>
        </div>
        <div class="swiper-slide swiper-slide-duplicate" data-swiper-slide-index="0">
          <div class="items-swiper-content">${firstSlide}</div>
        </div>
      </div>
    </div>
  </div>
`;

describe("Series runtime", () => {
  afterEach(() => {
    for (const root of roots) {
      render(null, root);
    }
    roots.length = 0;
    vi.unstubAllGlobals();
  });

  it("exposes only the series runtime result interface", () => {
    expect(Object.keys(seriesRuntime)).toStrictEqual(["useSeriesRuntime"]);
  });

  it("keeps initial extracted series when the native series container is absent", async () => {
    const root = renderProbe(buildDoc("<body></body>"), [initialSeries]);

    await vi.waitFor(() =>
      expect(root.querySelector("output")?.dataset.items).toBe("初始系列")
    );
  });

  it("keeps the native order of existing series", async () => {
    const root = renderProbe(
      buildDoc(
        `<body><div id="series-items">${nativeSeriesMarkup(0)}</div></body>`
      )
    );

    await vi.waitFor(() =>
      expect(root.querySelector("output")?.dataset.items).toBe(
        nativeSeriesOrder
      )
    );
  });

  it("resolves the current series from the host document location", async () => {
    const { cleanup, doc } = createTestDoc(
      `<body><div id="series-items">${nativeSeriesMarkup(0)}</div></body>`,
      "/subject/6558062/"
    );
    const root = renderProbe(doc);

    await vi.waitFor(() =>
      expect(root.querySelector("output")?.dataset.currentItems).toBe("第二季")
    );
    cleanup();
  });

  it("adopts late native series", async () => {
    const doc = buildDoc('<body><div id="series-items"></div></body>');
    const root = renderProbe(doc);
    const container = doc.querySelector("#series-items");
    if (!container) {
      throw new Error("Expected series container in fixture");
    }
    container.innerHTML = nativeSeriesMarkup(1);

    await vi.waitFor(() =>
      expect(root.querySelector("output")?.dataset.items).toBe(
        nativeSeriesOrder
      )
    );
  });

  it("disconnects the native series observer when the result unmounts", async () => {
    const disconnect = vi.fn<() => void>();
    const observe = vi.fn<() => void>();
    vi.stubGlobal(
      "MutationObserver",
      class {
        disconnect = disconnect;
        observe = observe;
      }
    );
    const root = renderProbe(
      buildDoc('<body><div id="series-items"></div></body>')
    );

    await vi.waitFor(() =>
      expect(observe.mock.calls.length).toBeGreaterThan(0)
    );
    render(null, root);

    await vi.waitFor(() => expect(disconnect).toHaveBeenCalledOnce());
  });
});
