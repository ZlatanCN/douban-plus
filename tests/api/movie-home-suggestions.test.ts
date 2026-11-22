import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchMovieHomeSuggestions,
  normalizeMovieHomeQuery,
  parseMovieHomeSuggestions,
} from "@/modules/movie-home/api/search-suggestions";

const response = (body: unknown): Response => Response.json(body);

describe(parseMovieHomeSuggestions, () => {
  it("parses verified subject and person suggestions from Douban", () => {
    expect(
      parseMovieHomeSuggestions([
        {
          episode: "",
          id: "26967871",
          img: "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2931581706.jpg",
          sub_title: "Silent Friend",
          title: "寂静的朋友",
          type: "movie",
          url: "https://movie.douban.com/subject/26967871/?suggest=%E6%A2%81%E6%9C%9D%E4%BC%9F",
          year: "2025",
        },
        {
          id: "1115918",
          img: "https://img2.doubanio.com/view/personage/m/public/b896568be8b524ede111bedc47c8211e.jpg",
          sub_title: "Tony Leung Chiu Wai",
          title: "梁朝伟",
          type: "celebrity",
          url: "https://movie.douban.com/celebrity/1115918/?suggest=%E6%A2%81%E6%9C%9D%E4%BC%9F",
        },
      ])
    ).toStrictEqual([
      {
        destinationUrl:
          "https://movie.douban.com/subject/26967871/?suggest=%E6%A2%81%E6%9C%9D%E4%BC%9F",
        episode: null,
        id: "subject:26967871",
        imageUrl:
          "https://img9.doubanio.com/view/photo/s_ratio_poster/public/p2931581706.jpg",
        kind: "subject",
        originalTitle: "Silent Friend",
        title: "寂静的朋友",
        year: "2025",
      },
      {
        destinationUrl:
          "https://movie.douban.com/celebrity/1115918/?suggest=%E6%A2%81%E6%9C%9D%E4%BC%9F",
        episode: null,
        id: "celebrity:1115918",
        imageUrl:
          "https://img2.doubanio.com/view/personage/m/public/b896568be8b524ede111bedc47c8211e.jpg",
        kind: "celebrity",
        originalTitle: "Tony Leung Chiu Wai",
        title: "梁朝伟",
        year: null,
      },
    ]);
  });

  it("drops unknown types and destinations that do not match the verified identity", () => {
    expect(
      parseMovieHomeSuggestions([
        {
          id: "1",
          title: "错误域名",
          type: "movie",
          url: "https://example.com/subject/1/",
        },
        {
          id: "2",
          title: "错误作品 ID",
          type: "movie",
          url: "https://movie.douban.com/subject/3/",
        },
        {
          id: "3",
          title: "缺少类型",
          url: "https://movie.douban.com/celebrity/3/",
        },
        {
          id: "4",
          title: "无效图片仍可直达",
          type: "celebrity",
          url: "https://movie.douban.com/celebrity/4/",
          img: "https://example.com/person.jpg",
        },
      ])
    ).toStrictEqual([
      {
        destinationUrl: "https://movie.douban.com/celebrity/4/",
        episode: null,
        id: "celebrity:4",
        imageUrl: null,
        kind: "celebrity",
        originalTitle: null,
        title: "无效图片仍可直达",
        year: null,
      },
    ]);
  });
});

describe(fetchMovieHomeSuggestions, () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("uses the same-origin suggestion endpoint with a short cache", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response([]));
    vi.stubGlobal("fetch", fetchMock);

    await fetchMovieHomeSuggestions("  梁朝   伟 ");
    await fetchMovieHomeSuggestions("梁朝 伟");

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `/j/subject_suggest?q=${encodeURIComponent("梁朝 伟")}`
    );
  });

  it("passes cancellation through to the same-origin request", async () => {
    const controller = new AbortController();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response([]));
    vi.stubGlobal("fetch", fetchMock);

    await fetchMovieHomeSuggestions("无间道", controller.signal);

    expect(fetchMock).toHaveBeenCalledWith(
      `/j/subject_suggest?q=${encodeURIComponent("无间道")}`,
      { signal: controller.signal }
    );
  });
});

describe(normalizeMovieHomeQuery, () => {
  it("trims and collapses query whitespace", () => {
    expect(normalizeMovieHomeQuery("  沙丘   2 \n")).toBe("沙丘 2");
  });
});
