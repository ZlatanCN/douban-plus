import { act } from "preact/test-utils";
import { assert, describe, expect, it } from "vitest";

import { SafeImage } from "@/shared/components/common/safe-image";

import { renderIntoRoot } from "../../helpers/render";

describe(SafeImage, () => {
  it("retries the chosen responsive image at the same size before showing fallback", () => {
    const small = "https://img3.doubanio.com/view/photo/s/public/p1.webp";
    const medium = "https://img3.doubanio.com/view/photo/m/public/p1.webp";
    const root = renderIntoRoot(
      <SafeImage
        alt="剧照"
        fallback="暂无图片"
        src={small}
        srcSet={`${small} 270w, ${medium} 540w`}
      />
    );
    const image = root.querySelector("img");
    assert(image);
    Object.defineProperty(image, "currentSrc", { value: medium });
    act(() => {
      image.dispatchEvent(new Event("error"));
    });
    expect(image.src).toBe(
      "https://img1.doubanio.com/view/photo/m/public/p1.webp"
    );
    expect(image.hasAttribute("srcset")).toBeFalsy();
    act(() => {
      image.dispatchEvent(new Event("error"));
    });
    expect(root.textContent).toBe("暂无图片");
  });

  it("uses fallback immediately for an unrelated host", () => {
    const root = renderIntoRoot(
      <SafeImage
        alt="封面"
        fallback="暂无图片"
        src="https://example.com/cover.webp"
      />
    );
    const image = root.querySelector("img");
    assert(image);
    act(() => {
      image.dispatchEvent(new Event("error"));
    });
    expect(root.textContent).toBe("暂无图片");
  });
});
