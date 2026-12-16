import { afterEach, describe, expect, it, vi } from "vitest";

import {
  loadSubjectAbstract,
  readSubjectAbstract,
} from "@/modules/movie-home/api/subject-abstract";

const href = "https://movie.douban.com/subject/123/";
const load = (url: string) =>
  loadSubjectAbstract(url, new AbortController().signal);

describe("subject abstract", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    [80, undefined],
    [81, { content: "  " }],
    [82, { content: 1 }],
  ] as const)(
    "defaults missing or invalid optional fields for subject %i",
    async (id, comment) => {
      const url = `/subject/${id}/`;
      vi.stubGlobal(
        "fetch",
        vi.fn<typeof fetch>().mockResolvedValue(
          Response.json({
            r: 0,
            subject: {
              release_year: " 2025 ",
              region: " 日本 ",
              playable: 1,
              duration: 45,
              actors: "甲",
              short_comment: comment,
            },
          })
        )
      );
      await expect(load(url)).resolves.toStrictEqual({
        year: "2025",
        region: "日本",
        playable: false,
        duration: "",
        actors: [],
        directors: [],
        types: [],
        shortComment: null,
      });
    }
  );

  it.each([
    "/subject/abc/",
    "/subject/42x/",
    "https://example.com/subject/42/",
    "?next=/subject/42/",
  ])("rejects invalid href %s without fetching", async (url) => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    expect(readSubjectAbstract(url)).toBeNull();
    await expect(load(url)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [201, Response.json({ r: 1, subject: {} })],
    [202, Response.json({ r: 0, subject: [] })],
    [203, Response.json({ r: 0, subject: {} }, { status: 403 })],
    [204, new Response("invalid")],
    [205, null],
    [206, Response.json({ subject: {} })],
  ] as const)("caches failure for subject %i", async (id, response) => {
    const url = `/subject/${id}/`;
    const fetchMock = response
      ? vi.fn<typeof fetch>().mockResolvedValue(response)
      : vi.fn<typeof fetch>().mockRejectedValue(new TypeError("offline"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(load(url)).resolves.toBeNull();
    expect(readSubjectAbstract(url)).toBeNull();
    await expect(load(url)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("keeps the shared request alive when one subscriber leaves", async () => {
    const url = "/subject/301/";
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ r: 0, subject: { region: "日本" } }));
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    const first = loadSubjectAbstract(url, controller.signal);
    const second = load(`${url}?from=home`);
    expect(readSubjectAbstract(url)).toBeUndefined();
    controller.abort();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toMatchObject({
      aborted: false,
    });
    await expect(first).resolves.toBeNull();
    await expect(second).resolves.toMatchObject({ region: "日本", year: "" });
  });

  it("aborts only after the last subscriber leaves and ignores late responses on retry", async () => {
    const url = "/subject/302/";
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ r: 0, subject: { release_year: 1999 } })
      )
      .mockResolvedValueOnce(
        Response.json({ r: 0, subject: { release_year: 2026 } })
      );
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    const first = loadSubjectAbstract(url, controller.signal);
    const second = loadSubjectAbstract(url, controller.signal);
    controller.abort();
    expect(fetchMock.mock.calls[0]?.[1]?.signal).toMatchObject({
      aborted: true,
    });
    expect(readSubjectAbstract(url)).toBeUndefined();
    const retry = load(url);
    await expect(Promise.all([first, second])).resolves.toStrictEqual([
      null,
      null,
    ]);
    await expect(retry).resolves.toMatchObject({ year: "2026" });
    expect(readSubjectAbstract(url)?.year).toBe("2026");
  });

  it("skips already cancelled requests", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();
    controller.abort();
    await expect(
      loadSubjectAbstract("/subject/303/", controller.signal)
    ).resolves.toBeNull();
    expect(readSubjectAbstract("/subject/303/")).toBeUndefined();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("normalizes the dossier and caches it across links to the same subject", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        r: 0,
        subject: {
          release_year: 2026,
          playable: true,
          duration: " 45分钟 ",
          region: [" 中国大陆 ", null, "中国香港"],
          types: [" 剧情 ", 1, ""],
          directors: [" 甲 ", null],
          actors: [false, "乙", " 丙 "],
          short_comment: { author: " 观众 ", content: " 好看！ " },
        },
      })
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(readSubjectAbstract(href)).toBeUndefined();
    const result = await load(href);
    expect(result).toStrictEqual({
      year: "2026",
      playable: true,
      duration: "45分钟",
      region: "中国大陆 / 中国香港",
      types: ["剧情"],
      directors: ["甲"],
      actors: ["乙", "丙"],
      shortComment: { author: "观众", content: "好看！" },
    });
    expect(readSubjectAbstract("/subject/123/?from=home")).toStrictEqual(
      result
    );
    await expect(load(href)).resolves.toStrictEqual(result);
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      "https://movie.douban.com/j/subject_abstract?subject_id=123",
      { credentials: "include", signal: expect.any(AbortSignal) }
    );
  });
});
