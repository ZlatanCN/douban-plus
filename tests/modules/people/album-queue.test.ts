import { afterEach, describe, expect, it, vi } from "vitest";

import { AlbumQueue } from "@/modules/people/album/queue";
import * as transport from "@/modules/people/album/transport";
import type { AlbumSession } from "@/modules/people/album/types";

const photo = (name: string) => new File(["a"], name);
const setup = () => {
  const queue = new AlbumQueue(vi.fn<() => void>(), vi.fn<() => void>());
  queue.connect({} as AlbumSession);
  return queue;
};
describe("个人相册上传队列", () => {
  afterEach(() => vi.restoreAllMocks());

  it("keeps captions and tags with the selected file across sorting, late responses and retry", async () => {
    const first = Promise.withResolvers<string>();
    const upload = vi
      .spyOn(transport, "uploadPhoto")
      .mockReturnValueOnce(first.promise)
      .mockRejectedValueOnce(new Error("失败"))
      .mockResolvedValueOnce("2");
    const queue = setup();
    queue.add([photo("a.jpg"), photo("b.heic")]);
    const [a, b] = queue.photos;
    if (!(a && b)) {
      throw new Error("missing photos");
    }
    queue.edit(b.key, { description: "海", tags: ["旅行"] });
    queue.reorder([b, a]);
    first.resolve("1");
    await vi.waitFor(() => expect(queue.photos[0]?.status).toBe("failed"));
    queue.retry(b.key);
    queue.retry(b.key);
    await vi.waitFor(() => expect(queue.photos[0]?.id).toBe("2"));
    expect(upload).toHaveBeenCalledTimes(3);
    expect(queue.entries()).toStrictEqual([
      { id: "2", description: "海", tags: ["旅行"] },
      { id: "1", description: "", tags: [] },
    ]);
    queue.dispose();
  });

  it("pauses on login expiry without dropping completed photos or sending the next file", async () => {
    const login = vi.fn<() => void>();
    const upload = vi
      .spyOn(transport, "uploadPhoto")
      .mockResolvedValueOnce("1")
      .mockRejectedValueOnce(new transport.AlbumLoginError())
      .mockResolvedValueOnce("2")
      .mockResolvedValueOnce("3");
    const queue = new AlbumQueue(vi.fn<() => void>(), login);
    queue.connect({} as AlbumSession);
    queue.add([photo("first.jpg"), photo("second.jpg"), photo("third.jpg")]);
    await vi.waitFor(() => expect(login).toHaveBeenCalledOnce());
    expect(upload).toHaveBeenCalledTimes(2);
    await expect(
      queue.remove(queue.photos[0]?.key ?? "")
    ).rejects.toBeInstanceOf(transport.AlbumLoginError);
    queue.connect({} as AlbumSession);
    await vi.waitFor(() => expect(queue.photos[2]?.id).toBe("3"));
    expect(queue.entries().map((item) => item.id)).toStrictEqual([
      "1",
      "2",
      "3",
    ]);
    queue.dispose();
  });

  it("rejects unsupported, oversized and excess files before creating uploads", () => {
    const queue = new AlbumQueue(vi.fn<() => void>(), vi.fn<() => void>());
    const oversized = photo("large.jpg");
    Object.defineProperty(oversized, "size", { value: 10 * 1024 * 1024 + 1 });
    const message = queue.add([
      oversized,
      photo("unsafe.svg"),
      ...Array.from({ length: 31 }, (_, i) => photo(`${i}.jpeg`)),
    ]);
    expect(message).toContain("30");
    expect(message).toContain("large.jpg");
    expect(message).toContain("unsafe.svg");
    expect(queue.photos).toHaveLength(30);
    queue.dispose();
  });

  it("cancels a removed item, cleans up its late response and never deletes a published photo", async () => {
    const first = Promise.withResolvers<string>();
    const upload = vi
      .spyOn(transport, "uploadPhoto")
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce("2");
    const remove = vi
      .spyOn(transport, "removePhoto")
      .mockResolvedValue(undefined);
    const queue = setup();
    queue.add([photo("a.png"), photo("b.bmp")]);
    await queue.remove(queue.photos[0]?.key ?? "");
    expect(upload.mock.calls[0]?.[2].aborted).toBeTruthy();
    first.resolve("1");
    await vi.waitFor(() => expect(queue.photos[0]?.id).toBe("2"));
    queue.dispose();
    expect(remove.mock.calls.map((call) => call[1])).toStrictEqual(["1"]);
  });
});
