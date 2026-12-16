import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DoulistListCreator } from "@/domains/doulist";
import { DoulistCover } from "@/modules/people/doulist-create/cover";

import { renderIntoRoot } from "../../helpers/render";

const root = document.createElement("div");
const file = new File(["source"], "photo.png", { type: "image/png" });
const png = new Blob(["png"], { type: "image/png" });

const find = <T extends Element>(selector: string) => {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Missing ${selector}`);
  }
  return element;
};

const setup = (disabled = false) => {
  const onBusy = vi.fn<(busy: boolean) => void>();
  const onChange = vi.fn<(value: File | null) => void>();
  let id = 0;
  vi.spyOn(URL, "createObjectURL").mockImplementation(() => {
    id += 1;
    return `blob:${id}`;
  });
  const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const drawImage = vi.fn<CanvasRenderingContext2D["drawImage"]>();
  const fillRect = vi.fn<CanvasRenderingContext2D["fillRect"]>();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    Object.assign(Object.create(null), { drawImage, fillRect })
  );
  const pending: BlobCallback[] = [];
  const encode = vi
    .spyOn(HTMLCanvasElement.prototype, "toBlob")
    .mockImplementation((done) => {
      pending.push(done);
    });
  act(() => {
    render(
      <DoulistCover disabled={disabled} onBusy={onBusy} onChange={onChange} />,
      root
    );
  });
  return { drawImage, encode, fillRect, onBusy, onChange, pending, revoke };
};

const drop = (value = file) => {
  const event = new Event("drop", { cancelable: true });
  Object.defineProperty(event, "dataTransfer", { value: { files: [value] } });
  act(() => {
    find("section").dispatchEvent(event);
  });
  expect(event.defaultPrevented).toBeTruthy();
};

const load = (width: number, height: number) => {
  const img = find<HTMLImageElement>("img");
  Object.defineProperties(img, {
    naturalWidth: { value: width },
    naturalHeight: { value: height },
  });
  act(() => {
    img.dispatchEvent(new Event("load"));
  });
  return img;
};

const remove = () =>
  act(() => {
    find<HTMLButtonElement>('[aria-label="移除封面"]').click();
  });

const checkCanvas = (
  {
    drawImage,
    fillRect,
    encode,
  }: Pick<ReturnType<typeof setup>, "drawImage" | "fillRect" | "encode">,
  img: HTMLImageElement,
  x: number,
  y: number,
  square: number
) => {
  const size = 320;
  expect(fillRect).toHaveBeenCalledWith(0, 0, size, size);
  expect(drawImage).toHaveBeenLastCalledWith(
    img,
    x,
    y,
    square,
    square,
    0,
    0,
    size,
    size
  );
  expect(encode).toHaveBeenCalledWith(expect.any(Function), "image/png", 0.8);
};
describe(DoulistCover, () => {
  afterEach(() => {
    render(null, root);
    vi.restoreAllMocks();
  });

  it.each([
    [1600, 1000, 150, 0, "25% 50%"],
    [400, 600, 0, 50, "50% 25%"],
  ] as const)(
    "matches the preview and ignores stale crops for %ix%i",
    async (width, height, x, y, position) => {
      const { onBusy, onChange, pending, drawImage, fillRect, encode } =
        setup();
      const input = find<HTMLInputElement>('input[type="file"]');
      Object.defineProperty(input, "files", { value: [file] });
      act(() => {
        input.dispatchEvent(new Event("change"));
      });

      const img = load(width, height);
      const slider = find<HTMLInputElement>('input[type="range"]');

      act(() => {
        slider.value = "10";
        slider.dispatchEvent(new Event("input"));
        slider.value = "25";
        slider.dispatchEvent(new Event("input"));
      });
      expect(img.style.objectPosition).toBe(position);

      await vi.waitFor(() => expect(encode).toHaveBeenCalledTimes(2));
      checkCanvas(
        { drawImage, fillRect, encode },
        img,
        x,
        y,
        Math.min(width, height)
      );
      await act(async () => {
        await Promise.resolve();
        pending[1]?.(png);
      });
      expect(onChange).toHaveBeenLastCalledWith(
        expect.objectContaining({ name: "image.png", type: "image/png" })
      );
      expect(onBusy).toHaveBeenLastCalledWith(false);
      onChange.mockClear();
      await act(async () => {
        await Promise.resolve();
        pending[0]?.(null);
      });
      expect(onChange).not.toHaveBeenCalled();
    }
  );

  it("releases previews on replacement, removal and unmount and ignores late encodes", async () => {
    const { revoke, pending, onChange, onBusy } = setup();
    drop();
    load(300, 300);

    drop();

    load(200, 300);
    remove();
    expect(onBusy).toHaveBeenLastCalledWith(false);
    expect(onChange).toHaveBeenLastCalledWith(null);
    drop();
    load(300, 300);
    render(null, root);
    expect(revoke.mock.calls).toStrictEqual([
      ["blob:1"],
      ["blob:2"],
      ["blob:3"],
    ]);
    onChange.mockClear();
    onBusy.mockClear();
    await act(async () => {
      await Promise.resolve();
      for (const done of pending) {
        done(png);
      }
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(onBusy).not.toHaveBeenCalled();
  });

  it("blocks invalid, unreadable and failed crops until replaced or removed", async () => {
    const { onBusy, pending, onChange } = setup();
    drop(new File(["bad"], "bad.txt", { type: "text/plain" }));
    expect(find('[role="alert"]').textContent).toContain("请选择图片文件");
    drop();
    act(() => {
      find("img").dispatchEvent(new Event("error"));
    });
    expect(find('[role="alert"]').textContent).toContain("无法读取");
    drop();
    load(100, 100);
    await act(async () => {
      await Promise.resolve();
      pending[0]?.(null);
    });
    await vi.waitFor(() => {
      expect(find('[role="alert"]').textContent).toContain("无法生成");
    });
    expect(onBusy).toHaveBeenLastCalledWith(true);
    expect(onChange).toHaveBeenLastCalledWith(null);

    remove();
    expect(onBusy).toHaveBeenLastCalledWith(false);
  });

  it("rejects drops while disabled", () => {
    const { onChange } = setup(true);
    drop();
    expect(onChange).not.toHaveBeenCalled();
    expect(find<HTMLButtonElement>("button").disabled).toBeTruthy();
  });
});

describe(DoulistListCreator, () => {
  it.each(["豆列", "文集"] as const)(
    "keeps the quick %s cover requirement",
    (kind) => {
      const form = renderIntoRoot(
        <DoulistListCreator
          busy={false}
          kind={kind}
          onCancel={vi.fn<() => void>()}
          onCreate={vi.fn<
            (title: string, cover: File | null) => Promise<void>
          >()}
        />
      );
      const title = form.querySelector("input");
      if (!title) {
        throw new Error("Missing title");
      }
      act(() => {
        title.value = "旅行";
        title.dispatchEvent(new Event("input"));
      });
      expect(
        form.querySelector<HTMLButtonElement>('button[type="submit"]')?.disabled
      ).toBe(kind === "文集");
      render(null, form);
    }
  );
});
