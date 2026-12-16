import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AlbumPhotos } from "@/modules/people/album/photos";
import type { AlbumPhoto } from "@/modules/people/album/types";

const photo = (key: string): AlbumPhoto => ({
  key,
  file: new File([key], `${key}.jpg`),
  url: `blob:${key}`,
  status: "done",
  progress: 100,
  description: key,
  tags: [key],
});
const drag = (node: Element, type: string, files: File[] = [], clientX = 0) => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, {
    clientX,
    dataTransfer: {
      files,
      types: files.length ? ["Files"] : [],
      setData: vi.fn<DataTransfer["setData"]>(),
    },
  });
  act(() => {
    node.dispatchEvent(event);
  });
  return event;
};
const loadImage = () => {
  const img = document.querySelector("img");
  if (!img) {
    throw new Error("Missing image");
  }
  Object.defineProperties(img, {
    naturalWidth: { value: 640 },
    naturalHeight: { value: 480 },
  });
  act(() => {
    img.dispatchEvent(new Event("load"));
  });
};
describe(AlbumPhotos, () => {
  const root = document.createElement("div");
  afterEach(() => {
    render(null, root);
    root.remove();
  });

  const setup = (photos: AlbumPhoto[] = []) => {
    document.body.append(root);
    const props = {
      photos,
      active: photos[0]?.key ?? "",
      disabled: false,
      onAdd: vi.fn<Parameters<typeof AlbumPhotos>[0]["onAdd"]>(),
      onPreview: vi.fn<Parameters<typeof AlbumPhotos>[0]["onPreview"]>(),
      onRemove: vi.fn<Parameters<typeof AlbumPhotos>[0]["onRemove"]>(),
      onRetry: vi.fn<Parameters<typeof AlbumPhotos>[0]["onRetry"]>(),
      onSelect: vi.fn<Parameters<typeof AlbumPhotos>[0]["onSelect"]>(),
      onReorder: vi.fn<Parameters<typeof AlbumPhotos>[0]["onReorder"]>(),
    };
    const update = (changes: Partial<typeof props>) => {
      Object.assign(props, changes);
      act(() => {
        render(<AlbumPhotos {...props} />, root);
      });
    };
    update({});
    return { props, update };
  };

  const button = (name: string) => {
    const match = [...root.querySelectorAll("button")].find(
      (node) => (node.getAttribute("aria-label") ?? node.textContent) === name
    );
    if (!match) {
      throw new Error(`Missing button ${name}`);
    }
    return match;
  };

  it("moves thumbnail focus with arrow keys and exposes upload state", () => {
    const { props } = setup([photo("a"), { ...photo("b"), status: "queued" }]);
    const first = button("第 1 张");
    const second = button("第 2 张");
    first.focus();
    first.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })
    );
    expect(props.onSelect).toHaveBeenCalledWith("b");
    expect(document.activeElement).toBe(second);
    expect(
      root.querySelector(`[id="${second.getAttribute("aria-describedby")}"]`)
        ?.textContent
    ).toContain("等待上传");
    second.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true })
    );
    expect(document.activeElement).toBe(first);
  });

  it("opens a multi-file picker and allows choosing the same files again", () => {
    const { props } = setup();
    const input = root.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) {
      throw new Error("Missing picker");
    }
    expect(input.multiple).toBeTruthy();
    expect(input.accept).toContain(".heif");
    const open = vi.spyOn(input, "click");
    button("选择照片").click();
    expect(open).toHaveBeenCalledOnce();
    const files = [new File(["a"], "a.heif"), new File(["b"], "b.jpg")];
    Object.defineProperty(input, "files", { value: files });
    Object.defineProperty(input, "value", { value: "a.heif", writable: true });
    input.dispatchEvent(new Event("change"));
    expect(props.onAdd).toHaveBeenCalledWith(files);
    expect(input.value).toBe("");
  });

  it("selects and previews by key and displays the current progress", () => {
    const a = photo("a");
    const b = photo("b");
    const { props, update } = setup([a, b]);
    button("第 2 张").click();
    expect(props.onSelect).toHaveBeenCalledWith("b");
    update({
      active: "b",
      photos: [a, { ...b, status: "uploading", progress: 35 }],
    });
    expect(button("第 2 张").textContent).toContain("35%");
    loadImage();
    button("查看完整照片").click();
    expect(props.onPreview).toHaveBeenCalledWith("b");
  });

  it("retries and removes only the selected failure", () => {
    const { props } = setup([
      { ...photo("b"), status: "failed", error: "网络异常" },
    ]);
    expect(root.textContent).toContain("网络异常");
    button("重试上传 b.jpg").click();
    button("移除 b.jpg").click();
    expect(props.onRetry).toHaveBeenCalledWith("b");
    expect(props.onRemove).toHaveBeenCalledWith("b");
  });

  it("keeps a local decode error separate from upload failure", () => {
    const { update } = setup([photo("b"), photo("a")]);
    act(() => {
      root.querySelector("img")?.dispatchEvent(new Event("error"));
    });
    expect(root.textContent).toContain("无法预览");
    expect(root.textContent).not.toContain("失败");
    update({ active: "a" });
    loadImage();
    expect(button("查看完整照片").disabled).toBeFalsy();
  });

  it("moves a thumbnail with Shift and arrows without wrapping at the edges", () => {
    const a = photo("a");
    const b = photo("b");
    const { props } = setup([a, b]);
    const thumb = button("第 1 张");
    thumb.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowLeft",
        shiftKey: true,
        bubbles: true,
      })
    );
    expect(props.onReorder).not.toHaveBeenCalled();
    thumb.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowRight",
        shiftKey: true,
        bubbles: true,
      })
    );
    expect(props.onReorder).toHaveBeenCalledExactlyOnceWith([b, a]);
    expect(props.onSelect).toHaveBeenCalledWith("a");
  });

  it("distinguishes external files from thumbnail moves", () => {
    const a = photo("a");
    const b = photo("b");
    const c = photo("c");
    const { props, update } = setup();
    const files = [a.file, b.file];
    expect(
      drag(button("选择照片"), "drop", files).defaultPrevented
    ).toBeTruthy();
    expect(props.onAdd).toHaveBeenCalledWith(files);
    update({ photos: [a, b, c], active: "a" });
    drag(button("第 2 张"), "drop", files);
    expect(props.onAdd).toHaveBeenCalledTimes(2);
    expect(props.onReorder).not.toHaveBeenCalled();
  });

  it("marks the insertion gap and moves to either end of the strip", () => {
    const a = photo("a");
    const b = photo("b");
    const c = photo("c");
    const { props } = setup([a, b, c]);
    for (const [index, thumb] of [
      ...root.querySelectorAll(".atv-album-thumb"),
    ].entries()) {
      vi.spyOn(thumb, "getBoundingClientRect").mockReturnValue(
        new DOMRect(index * 70, 0, 60, 60)
      );
    }
    drag(button("第 3 张"), "dragstart");
    drag(button("第 1 张"), "dragover", [], 45);
    expect(button("第 2 张").dataset.dropBefore).toBe("true");
    drag(button("第 1 张"), "dragover", [], 10);
    expect(button("第 1 张").dataset.dropBefore).toBe("true");
    drag(button("第 1 张"), "drop");
    expect(props.onReorder).toHaveBeenCalledWith([c, a, b]);
    drag(button("第 1 张"), "dragstart");
    drag(button("第 3 张"), "dragover", [], 185);
    expect(button("第 3 张").dataset.dropAfter).toBe("true");
    drag(button("第 3 张"), "drop", [], 185);
    expect(props.onReorder).toHaveBeenLastCalledWith([b, c, a]);
  });

  it("blocks drops while disabled or at capacity", () => {
    const a = photo("a");
    const b = photo("b");
    const c = photo("c");
    const files = [a.file];
    const { props, update } = setup([a, b, c]);
    update({ disabled: true });
    expect(button("添加照片").disabled).toBeTruthy();
    expect(button("移除 a.jpg").disabled).toBeTruthy();
    drag(button("第 1 张"), "drop", files);
    drag(button("第 1 张"), "dragstart");
    drag(button("第 3 张"), "drop");
    expect(props.onReorder).not.toHaveBeenCalled();
    update({
      disabled: false,
      photos: Array.from({ length: 30 }, (_, i) => photo(String(i))),
    });
    expect(root.querySelector('[aria-label="添加照片"]')).toBeNull();
    drag(button("第 1 张"), "drop", files);
    expect(props.onAdd).not.toHaveBeenCalled();
  });
});
