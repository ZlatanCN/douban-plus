import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createDoulist,
  readDoulistTitle,
  DoulistLoginError,
} from "@/modules/people/doulist-create/transport";

const draft = {
  title: "  测试  ",
  about: "简介",
  tags: ["电影", "2026"],
  private: true,
  cover: null,
};
const page = "https://www.douban.com/doulist/new";
const mockPost = (reply: Response) => {
  vi.spyOn(document, "cookie", "get").mockReturnValue("ck=fixture");
  const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(reply);
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
};
describe("native doulist creation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("sends native repeated categories, privacy and cover and reads the created list", async () => {
    const fetcher = mockPost(Response.json({ r: 0, data: "/doulist/123/" }));
    fetcher.mockResolvedValueOnce(
      new Response("<h1><span>测试名称</span></h1>")
    );
    const cover = new File(["png"], "image.png", { type: "image/png" });
    await expect(createDoulist({ ...draft, cover })).resolves.toStrictEqual({
      id: "123",
      title: "测试",
    });
    await expect(readDoulistTitle("123")).resolves.toBe("测试名称");
    expect(fetcher).toHaveBeenNthCalledWith(
      1,
      page,
      expect.objectContaining({ method: "POST", credentials: "same-origin" })
    );
    const body = fetcher.mock.calls[0]?.[1]?.body;
    if (!(body instanceof FormData)) {
      throw new TypeError("multipart expected");
    }
    expect([...body.getAll("dl_tags")]).toStrictEqual(draft.tags);
    expect(Object.fromEntries(body)).toMatchObject({
      ck: "fixture",
      category: "",
      dl_title: "测试",
      dl_private: "true",
      dl_about: "简介",
      dl_submit: "创建豆列",
      dl_avatar: cover,
    });
  });

  it("never repeats a confirmed creation when the optional detail read fails", async () => {
    const fetcher = mockPost(
      Response.json({
        r: 0,
        data: "https://www.douban.com/doulist/42/?from=new",
      })
    );
    fetcher.mockRejectedValueOnce(new Error("offline"));
    await expect(
      createDoulist({ ...draft, private: false, tags: [] })
    ).resolves.toStrictEqual({ id: "42", title: "测试" });
    const body = fetcher.mock.calls[0]?.[1]?.body;
    if (!(body instanceof FormData)) {
      throw new TypeError("multipart expected");
    }
    expect(body.has("dl_tags")).toBeFalsy();
    expect(body.has("dl_avatar")).toBeFalsy();
    expect(body.get("dl_private")).toBe("false");
    await expect(readDoulistTitle("42")).resolves.toBe("");
  });

  it("rejects login pages and missing sessions", async () => {
    const fetcher = mockPost(
      new Response(
        '<form action="https://accounts.douban.com/passport/login"></form>'
      )
    );
    await expect(createDoulist(draft)).rejects.toBeInstanceOf(
      DoulistLoginError
    );
    vi.spyOn(document, "cookie", "get").mockReturnValue("");
    await expect(createDoulist(draft)).rejects.toBeInstanceOf(
      DoulistLoginError
    );
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it.each([
    { r: 1, msg: "名称重复" },
    { r: 0, data: "https://example.org/doulist/23/" },
    { r: 0, data: "/doulist/new" },
  ])("rejects invalid creation response %j", async (reply) => {
    const fetcher = mockPost(Response.json(reply));
    await expect(createDoulist(draft)).rejects.toThrow(reply.msg);
    expect(fetcher).toHaveBeenCalledOnce();
  });
});
