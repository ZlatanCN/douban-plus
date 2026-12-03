import { render } from "preact";
import { act } from "preact/test-utils";
import { describe, expect, it, vi } from "vitest";

import { SafeImage } from "@/shared/components/common/safe-image";

import { renderIntoRoot } from "../../helpers/render";

const firstSource = "https://example.test/first.jpg";
const secondSource = "https://example.test/second.jpg";

describe(SafeImage, () => {
  it("loads a new source after displaying the old source's fallback", () => {
    const onLoad =
      vi.fn<(dimensions: { height: number; width: number }) => void>();
    const root = renderIntoRoot(
      <SafeImage alt="Preview" aspectRatio={2 / 3} src={firstSource} />
    );
    act(() => {
      root.querySelector("img")?.dispatchEvent(new Event("error"));
    });

    expect(root.querySelector(".atv-safe-image-fallback")).not.toBeNull();

    render(
      <SafeImage
        alt="Preview"
        aspectRatio={2 / 3}
        onLoad={onLoad}
        src={secondSource}
      />,
      root
    );
    const image = root.querySelector("img");
    expect(image?.getAttribute("src")).toBe(secondSource);
    expect(image?.parentElement?.style.aspectRatio).toBe("2 / 3");

    Object.defineProperties(image, {
      naturalHeight: { value: 300 },
      naturalWidth: { value: 200 },
    });
    image?.dispatchEvent(new Event("load"));
    expect(onLoad).toHaveBeenCalledExactlyOnceWith({ height: 300, width: 200 });
  });

  it("ignores an obsolete image error and keeps the current fallback on a same-source render", () => {
    const root = renderIntoRoot(<SafeImage alt="Preview" src={firstSource} />);
    const firstImage = root.querySelector("img");

    render(<SafeImage alt="Preview" src={secondSource} />, root);
    act(() => {
      firstImage?.dispatchEvent(new Event("error"));
    });

    const currentImage = root.querySelector("img");
    expect(currentImage?.getAttribute("src")).toBe(secondSource);
    act(() => {
      currentImage?.dispatchEvent(new Event("error"));
    });

    render(<SafeImage alt="Updated preview" src={secondSource} />, root);
    expect(root.querySelector("img")).toBeNull();
    expect(root.querySelector(".atv-safe-image-fallback")).not.toBeNull();
  });

  it("renders nothing when fallback={null} and src is empty or fails to load", () => {
    const emptyRoot = renderIntoRoot(
      <SafeImage alt="Empty" fallback={null} src={null} />
    );
    expect(emptyRoot.innerHTML).toBe("");

    const errorRoot = renderIntoRoot(
      <SafeImage alt="Error" fallback={null} src={firstSource} />
    );
    act(() => {
      errorRoot.querySelector("img")?.dispatchEvent(new Event("error"));
    });
    expect(errorRoot.innerHTML).toBe("");
  });
});
