import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createDiscussionAnthology,
  deleteDiscussionAnthology,
} from "@/domains/subject-discussions/anthology-api";
import * as request from "@/shared/utils/request";

const target = { ck: "abc+def", id: "98", userId: "42" };
const api = "https://m.douban.com/rexxar/api/v2/doulist";
const item = {
  id: 98,
  title: "随笔",
  owner: { id: "42" },
  doulist_type: "anthology",
};
const response = (finalUrl: string, data: unknown) =>
  Promise.resolve({
    finalUrl,
    status: 200,
    responseText: JSON.stringify(data),
  });
const page = (doulists: unknown[]) => ({
  doulists,
  count: 20,
  start: 0,
  total: doulists.length,
});
const cover = new File(["jpg"], "cover.jpg", { type: "image/jpeg" });

describe("discussion anthology mutations", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates an anthology with the cropped header and editor token", async () => {
    const post = vi
      .spyOn(request, "gmPostResponse")
      .mockImplementation((url) => response(url, item));
    await expect(
      createDiscussionAnthology({ ck: target.ck, title: " 随笔 ", cover })
    ).resolves.toStrictEqual({ id: "98", title: "随笔" });
    expect(post).toHaveBeenCalledWith(
      `${api}/create`,
      expect.any(FormData),
      "https://www.douban.com/",
      { "X-CSRF-TOKEN": target.ck },
      {}
    );
    const data = post.mock.calls[0]?.[1];
    if (!(data instanceof FormData)) {
      throw new TypeError("missing multipart body");
    }
    expect(Object.fromEntries(data)).toMatchObject({
      title: "随笔",
      desc: "",
      type: "anthology",
      is_private: "false",
      header_bg_image: expect.any(File),
    });
  });

  it("verifies ownership and disappearance before accepting a delete", async () => {
    const get = vi
      .spyOn(request, "gmGetResponse")
      .mockImplementationOnce((url) => response(url, page([item])))
      .mockImplementationOnce((url) => response(url, page([])));
    const post = vi
      .spyOn(request, "gmPostResponse")
      .mockImplementation((url) => response(url, {}));
    await deleteDiscussionAnthology(target);
    expect(get).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenCalledExactlyOnceWith(
      `${api}/98/delete`,
      "ck=abc%2Bdef&for_mobile=1",
      "https://www.douban.com/",
      undefined,
      {}
    );
  });

  it.each([
    page([]),
    page([{ ...item, owner: { id: "73" } }]),
    page([{ ...item, doulist_type: "common" }]),
    { ...page([item]), total: 3 },
  ])("refuses an unverified target %#", async (data) => {
    vi.spyOn(request, "gmGetResponse").mockImplementation((url) =>
      response(url, data)
    );
    const post = vi
      .spyOn(request, "gmPostResponse")
      .mockRejectedValue(new Error("unexpected write"));
    await expect(deleteDiscussionAnthology(target)).rejects.toThrow(/文集/u);
    expect(post).not.toHaveBeenCalled();
  });

  it.each([{}, { error: true }])(
    "does not remove a row when Douban still lists it %#",
    async (result) => {
      vi.spyOn(request, "gmGetResponse").mockImplementation((url) =>
        response(url, page([item]))
      );
      vi.spyOn(request, "gmPostResponse").mockImplementation((url) =>
        response(url, result)
      );
      await expect(deleteDiscussionAnthology(target)).rejects.toThrow(/文集/u);
    }
  );
});
