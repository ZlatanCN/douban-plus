/* ── interest — postInterest / removeInterest Tests ──────── */
/* Tests for the API interest module. Mocks gmPost and getCk  */
/* from src/utils/request so no real HTTP calls are made.     */

import { describe, it, expect, vi, beforeEach } from "vitest";

import {
  fetchInterestSnapshot,
  postInterest,
  readInterestState,
  removeInterest,
} from "@/shared/components/interest-form/douban-interest";
import { GmResponseUnavailableError } from "@/shared/utils/request";

const mockGmPost = vi.hoisted(() =>
  vi.fn<(url: string, body: string, referer?: string) => Promise<string>>()
);
const mockGmGet = vi.hoisted(() =>
  vi.fn<(url: string, referer?: string) => Promise<string>>()
);
const mockGmGetResponse = vi.hoisted(() =>
  vi.fn<
    (
      url: string,
      referer?: string
    ) => Promise<{ finalUrl: string; responseText: string; status: number }>
  >()
);
const mockGetCk = vi.hoisted(() => vi.fn<() => string>());

vi.mock(import("../../src/shared/utils/request"), async (importOriginal) => ({
  ...(await importOriginal()),
  getCk: mockGetCk,
  gmGet: mockGmGet,
  gmGetResponse: mockGmGetResponse,
  gmPost: mockGmPost,
}));

const mockInterestResponse = (
  responseText: string,
  finalUrl?: string
): void => {
  mockGmGetResponse.mockImplementation((url) =>
    Promise.resolve({
      finalUrl: finalUrl ?? url,
      responseText,
      status: 200,
    })
  );
};

// ----------------------------------------------------------------
// fetchInterestSnapshot
// ----------------------------------------------------------------
describe(fetchInterestSnapshot, () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("reads the current mark, tag suggestions, and private state from Douban", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockInterestResponse(
      JSON.stringify({
        html: '<input id="n_rating" name="rating" value="5"><input id="inp-private" name="private" type="checkbox" checked><input id="share-shuo" type="checkbox" checked>',
        interest_status: "collect",
        my_tags: ["成长", "人生"],
        popular_tags: ["历史"],
        tags: ["人生", "人生", "温情"],
      })
    );

    await expect(fetchInterestSnapshot("2373195")).resolves.toStrictEqual({
      isPrivate: true,
      myTags: ["成长", "人生"],
      popularTags: ["历史"],
      rating: 5,
      shareToBroadcast: true,
      status: "collect",
      tags: ["人生", "温情"],
    });
    expect(mockGmGetResponse).toHaveBeenCalledWith(
      "https://movie.douban.com/j/subject/2373195/interest",
      "https://movie.douban.com/subject/2373195/"
    );
  });

  it("does not request a snapshot without an authenticated session", async () => {
    mockGetCk.mockReturnValue("");

    await expect(fetchInterestSnapshot("2373195")).rejects.toThrow("未登录");
    expect(mockGmGetResponse).not.toHaveBeenCalled();
  });

  it("keeps an unmarked response distinct from a selected new status", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockInterestResponse(
      JSON.stringify({
        interest_status: "",
        my_tags: [],
        popular_tags: [],
        tags: [],
      })
    );

    await expect(fetchInterestSnapshot("2373195")).resolves.toMatchObject({
      status: "none",
    });
  });
});

// ----------------------------------------------------------------
// readInterestState
// ----------------------------------------------------------------
describe(readInterestState, () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("reads Hero interest fields from the authenticated subject response", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmGet.mockResolvedValue(`
      <div id="interest_sect_level">
        <div class="j a_stars">
          <span>我看过这部电影</span>
          <span class="collection_date">2026-07-28</span>
          <input id="n_rating" type="hidden" value="4" />
          <span class="color_gray">标签: 经典 人生</span>
          <span>值得反复看<span class="pl"></span></span>
        </div>
      </div>
    `);

    await expect(readInterestState("2373195")).resolves.toMatchObject({
      ck: "ck123",
      comment: "值得反复看",
      date: "2026-07-28",
      loggedIn: true,
      marked: true,
      rating: 4,
      status: "collect",
      tags: ["经典", "人生"],
    });
    expect(mockGmGet).toHaveBeenCalledWith(
      "https://movie.douban.com/subject/2373195/",
      "https://movie.douban.com/subject/2373195/"
    );
  });

  it("does not request the subject response without a session", async () => {
    mockGetCk.mockReturnValue("");

    await expect(readInterestState("2373195")).rejects.toThrow("未登录");
    expect(mockGmGet).not.toHaveBeenCalled();
  });
});

// ----------------------------------------------------------------
// postInterest
// ----------------------------------------------------------------
describe(postInterest, () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("returns ok=true when gmPost resolves with r=0 (wish)", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":0}');

    const result = await postInterest("1292052", "wish");

    expect(result).toStrictEqual({ ok: true });
    expect(mockGmPost).toHaveBeenCalledWith(
      "https://movie.douban.com/j/subject/1292052/interest",
      expect.any(String),
      "https://movie.douban.com/subject/1292052/"
    );
  });

  it("returns ok=false with 未登录 and skips gmPost when getCk returns empty", async () => {
    mockGetCk.mockReturnValue("");

    const result = await postInterest("1292052", "wish");

    expect(result).toStrictEqual({ error: "未登录", ok: false });
    expect(mockGmPost).not.toHaveBeenCalled();
  });

  it("returns ok=false with server error message when r=1", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":1,"msg":"失败"}');

    const result = await postInterest("1292052", "wish");

    expect(result).toStrictEqual({ error: "失败", ok: false });
  });

  it("returns ok=false with default error message when r=1 and no msg", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":1}');

    const result = await postInterest("1292052", "wish");

    expect(result).toStrictEqual({ error: "操作失败", ok: false });
  });

  it("includes rating in POST data when rating option is provided", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":0}');

    await postInterest("123", "collect", { rating: 4 });

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.get("rating")).toBe("4");
  });

  it("includes comment in POST data when comment option is provided", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":0}');

    await postInterest("123", "wish", { comment: "好看" });

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.get("comment")).toBe("好看");
  });

  it("includes tags in POST data when tags option is provided", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":0}');

    await postInterest("123", "do", { tags: ["a", "b"] });

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.get("tags")).toBe("a b");
  });

  it("includes rating, comment, and tags all in POST data when all options provided", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":0}');

    await postInterest("123", "collect", {
      comment: "great",
      rating: 5,
      tags: ["x", "y"],
    });

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.get("rating")).toBe("5");
    expect(params.get("comment")).toBe("great");
    expect(params.get("tags")).toBe("x y");
  });

  it("returns ok=false with error message, logs warning when gmPost rejects", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockRejectedValue(new Error("Network failure"));

    const result = await postInterest("1292052", "wish");

    expect(result).toStrictEqual({
      error: "Error: Network failure",
      ok: false,
    });
    expect(warnSpy).toHaveBeenCalledWith(
      "[ATV-Douban] postInterest error:",
      expect.any(Error)
    );
    warnSpy.mockRestore();
  });

  it("does not infer a saved mark or broadcast after an ambiguous response", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockRejectedValue(new GmResponseUnavailableError("Timed out"));

    await expect(
      postInterest("1292052", "wish", { shareToBroadcast: true })
    ).resolves.toMatchObject({
      ok: false,
      unconfirmed: true,
    });
    expect(mockGmPost).toHaveBeenCalledOnce();
    warnSpy.mockRestore();
  });

  it("sends empty rating, comment, tags when no options given", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":0}');

    await postInterest("123", "wish");

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.get("rating")).toBe("");
    expect(params.get("comment")).toBe("");
    expect(params.get("tags")).toBe("");
  });

  it("sends correct interest value for type do", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":0}');

    await postInterest("1292052", "do");

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.get("interest")).toBe("do");
  });

  it("sends correct interest value for type collect", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":0}');

    await postInterest("1292052", "collect");

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.get("interest")).toBe("collect");
  });

  it("sends ck in POST data", async () => {
    mockGetCk.mockReturnValue("mycustomck");
    mockGmPost.mockResolvedValue('{"r":0}');

    await postInterest("1292052", "wish");

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.get("ck")).toBe("mycustomck");
  });

  it("sends foldcollect=F and omits private when the mark is public", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":0}');

    await postInterest("1292052", "wish");

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.get("foldcollect")).toBe("F");
    expect(params.has("private")).toBeFalsy();
  });

  it("sends private=on when the mark is only visible to the user", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":0}');

    await postInterest("123", "wish", { isPrivate: true });

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.get("private")).toBe("on");
  });

  it("sends share-shuo=douban only when broadcasting is selected", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":0}');

    await postInterest("123", "wish", { shareToBroadcast: true });

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.get("share-shuo")).toBe("douban");
  });

  it("never publishes a private mark as a Douban broadcast", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue('{"r":0}');

    await postInterest("123", "wish", {
      isPrivate: true,
      shareToBroadcast: true,
    });

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.has("share-shuo")).toBeFalsy();
  });
});

// ----------------------------------------------------------------
// removeInterest
// ----------------------------------------------------------------
describe(removeInterest, () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mockInterestResponse('{"interest_status":""}');
  });

  it("returns ok=true immediately when currentStatus is none (gmPost not called)", async () => {
    const result = await removeInterest("1292052", "none");

    expect(result).toStrictEqual({ ok: true });
    expect(mockGmPost).not.toHaveBeenCalled();
  });

  it("returns ok=true when a read confirms removal", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue("OK");

    const result = await removeInterest("1292052", "wish");

    expect(result).toStrictEqual({ ok: true });
    expect(mockGmGetResponse).toHaveBeenCalledOnce();
  });

  it("reads once and does not replay removal if the POST response is lost", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockRejectedValue(new GmResponseUnavailableError("Timed out"));

    await expect(removeInterest("1292052", "wish")).resolves.toStrictEqual({
      ok: true,
    });
    expect(mockGmPost).toHaveBeenCalledOnce();
    expect(mockGmGetResponse).toHaveBeenCalledOnce();
    warnSpy.mockRestore();
  });

  it.each(['{"interest_status":"wish"}', "{}"])(
    "reports removal as unconfirmed if the read returns %s",
    async (body) => {
      const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
      mockGetCk.mockReturnValue("ck123");
      mockGmPost.mockResolvedValue("OK");
      mockInterestResponse(body);

      await expect(removeInterest("1292052", "wish")).resolves.toMatchObject({
        ok: false,
        unconfirmed: true,
      });
      expect(mockGmGetResponse).toHaveBeenCalledOnce();
      warnSpy.mockRestore();
    }
  );

  it("does not confirm removal when the read belongs to another subject", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue("OK");
    mockInterestResponse(
      '{"interest_status":""}',
      "https://movie.douban.com/j/subject/123/interest"
    );

    await expect(removeInterest("1292052", "wish")).resolves.toMatchObject({
      ok: false,
      unconfirmed: true,
    });
    warnSpy.mockRestore();
  });

  it("returns ok=false with 未登录 and skips gmPost when getCk returns empty", async () => {
    mockGetCk.mockReturnValue("");

    const result = await removeInterest("1292052", "wish");

    expect(result).toStrictEqual({ error: "未登录", ok: false });
    expect(mockGmPost).not.toHaveBeenCalled();
  });

  it("returns ok=false with error, logs warning when gmPost rejects", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockRejectedValue(new Error("Remove failed"));

    const result = await removeInterest("1292052", "wish");

    expect(result).toStrictEqual({ error: "Error: Remove failed", ok: false });
    expect(warnSpy).toHaveBeenCalledWith(
      "[ATV-Douban] removeInterest error:",
      expect.any(Error)
    );
    warnSpy.mockRestore();
  });

  it("calls gmPost with correct remove URL", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue("OK");

    await removeInterest("1292052", "wish");

    expect(mockGmPost).toHaveBeenCalledWith(
      "https://movie.douban.com/subject/1292052/remove",
      expect.any(String),
      "https://movie.douban.com/subject/1292052/"
    );
  });

  it("sends ck in POST data for remove", async () => {
    mockGetCk.mockReturnValue("myck");
    mockGmPost.mockResolvedValue("OK");

    await removeInterest("1292052", "wish");

    const params = new URLSearchParams(mockGmPost.mock.calls[0]?.[1] ?? "");
    expect(params.get("ck")).toBe("myck");
  });

  it("removes collect interest correctly", async () => {
    mockGetCk.mockReturnValue("ck123");
    mockGmPost.mockResolvedValue("OK");

    const result = await removeInterest("1292052", "collect");

    expect(result).toStrictEqual({ ok: true });
    expect(mockGmPost).toHaveBeenCalledOnce();
  });
});
