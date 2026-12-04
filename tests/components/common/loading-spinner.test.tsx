import { readFileSync } from "node:fs";
import path from "node:path";

import { render } from "preact";
import { afterEach, describe, expect, it } from "vitest";

import {
  BusyButtonContent,
  LoadingSpinner,
} from "@/shared/components/common/loading-spinner";

const loadingCss = readFileSync(
  path.resolve(process.cwd(), "src/shared/styles/loading.css"),
  "utf-8"
);

const root = document.createElement("div");

describe("loading primitives", () => {
  afterEach(() => {
    render(null, root);
    root.remove();
  });

  it("renders LoadingSpinner with default accent tone and supports currentColor tone", () => {
    document.body.append(root);
    render(
      <>
        <LoadingSpinner />
        <LoadingSpinner size="inline" tone="current" />
      </>,
      root
    );

    const spinners = root.querySelectorAll<HTMLElement>(".atv-loading-spinner");
    expect(spinners).toHaveLength(2);
    expect(spinners[0]?.dataset.size).toBe("panel");
    expect(spinners[0]?.dataset.tone).toBe("accent");
    expect(spinners[1]?.dataset.size).toBe("inline");
    expect(spinners[1]?.dataset.tone).toBe("current");
  });

  it("keeps button geometry stable and exposes SR-only busy text without visible loading copy", () => {
    document.body.append(root);
    render(
      <button aria-busy="false" class="atv-busy-btn" type="button">
        <BusyButtonContent busy={false} busyLabel="正在保存更改">
          保存更改
        </BusyButtonContent>
      </button>,
      root
    );

    expect({
      indicator: root.querySelector(".atv-loading-spinner"),
      label: root.querySelector(".atv-busy-btn-label")?.textContent,
      sr: root.querySelector(".atv-sr-only"),
    }).toStrictEqual({
      indicator: null,
      label: "保存更改",
      sr: null,
    });

    render(
      <button aria-busy="true" class="atv-busy-btn" disabled type="button">
        <BusyButtonContent busy busyLabel="正在保存更改">
          保存更改
        </BusyButtonContent>
      </button>,
      root
    );

    expect({
      labelHidden: root
        .querySelector(".atv-busy-btn-label")
        ?.getAttribute("aria-hidden"),
      spinnerTone: root.querySelector<HTMLElement>(".atv-loading-spinner")
        ?.dataset.tone,
      sr: root.querySelector(".atv-sr-only")?.textContent,
    }).toStrictEqual({
      labelHidden: "true",
      spinnerTone: "current",
      sr: "正在保存更改",
    });
  });

  it("defines currentColor spinner, busy-button, progress-rail, and skeleton tokens in loading.css", () => {
    expect({
      busyBtn: loadingCss.includes('.atv-busy-btn[aria-busy="true"]'),
      currentTone:
        loadingCss.includes('.atv-loading-spinner[data-tone="current"]') &&
        loadingCss.includes("currentcolor"),
      progressRail: loadingCss.includes(
        ".atv-progress-rail.is-loading::before"
      ),
      skeleton:
        loadingCss.includes(".atv-skeleton-block") &&
        loadingCss.includes("@keyframes atv-skeleton-breath"),
    }).toStrictEqual({
      busyBtn: true,
      currentTone: true,
      progressRail: true,
      skeleton: true,
    });
  });
});
