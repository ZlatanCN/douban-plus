import { afterEach, describe, expect, it, vi } from "vitest";

import {
  deleteDiscussionDraft,
  getDiscussionDraft,
  getDiscussionHobbit,
  listDiscussionAnthologies,
  listDiscussionDrafts,
  listDiscussionHobbits,
  saveDiscussionDraft,
  searchDiscussionHashtags,
} from "@/domains/subject-discussions/compose-options";
import * as request from "@/shared/utils/request";

const rexxar = "https://m.douban.com/rexxar/api/v2";
const dwarf = `${rexxar}/dwarf`;
const ck = "token+value";
const draftProps = { content: { blocks: [], entityMap: {} }, title: "主题" };
const draft = { draft_props: draftProps, id: "42" };

const gmResponse = (data: unknown, status = 200) => ({
  finalUrl: "",
  responseText: JSON.stringify(data),
  status,
});

describe("native discussion compose options", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("pages all hobbits and reads each user_post_count independently of page count", async () => {
    const icon = "https://img3.doubanio.com/icon/g1.jpg";
    const item = {
      id: 7,
      title: "电影",
      icon_url: icon,
      is_joined: true,
      user_post_count: 37,
    };
    const page = {
      start: 0,
      count: 2,
      total: 3,
      group_checkins: [],
      items: [
        item,
        {
          ...item,
          id: "8",
          icon_url: "https://example.org/icon",
          is_joined: false,
          user_post_count: 0,
        },
      ],
    };
    const get = vi
      .spyOn(request, "gmGetResponse")
      .mockResolvedValueOnce(gmResponse(page))
      .mockResolvedValueOnce(gmResponse({ ...page, start: 2, items: [item] }));
    const { signal } = new AbortController();
    await expect(
      listDiscussionHobbits({ ck, userId: 42 }, signal)
    ).resolves.toStrictEqual({
      items: [
        { id: "7", title: "电影", icon, joined: true, count: 37 },
        { id: "8", title: "电影", joined: false, count: 0 },
      ],
      next: 2,
    });
    expect(get).toHaveBeenCalledWith(
      `${rexxar}/user/42/hobbits?scope=all&start=0&count=20&ck=token%2Bvalue`,
      "https://www.douban.com/",
      { acceptErrorStatus: true, signal }
    );
    await expect(
      listDiscussionHobbits({ ck, userId: "42", start: 2, count: 2 })
    ).resolves.toHaveProperty("next", undefined);
    expect(get.mock.calls[1]?.[0]).toContain("scope=all&start=2&count=2&");
  });

  it("returns only publisher-visible hobbit sections and checks the requested ID", async () => {
    const data = {
      id: 7,
      title: "电影",
      hobbit_sections: [
        { id: 1, tag: "影评", is_hidden_in_publisher: false },
        { id: "2", tag: "公告", is_hidden_in_publisher: true },
      ],
    };
    const get = vi
      .spyOn(request, "gmGetResponse")
      .mockResolvedValue(gmResponse(data));
    const { signal } = new AbortController();
    await expect(
      getDiscussionHobbit({ ck, id: "7" }, signal)
    ).resolves.toStrictEqual({
      id: "7",
      title: "电影",
      sections: [{ id: "1", label: "影评" }],
    });
    expect(get).toHaveBeenCalledWith(
      `${rexxar}/hobbit/7?ck=token%2Bvalue`,
      "https://www.douban.com/",
      { acceptErrorStatus: true, signal }
    );
    await expect(getDiscussionHobbit({ ck, id: 8 })).rejects.toThrow(
      "获取小事分区失败"
    );
  });

  it("rejects malformed IDs and cancelled hobbit requests before transport", async () => {
    const get = vi.spyOn(request, "gmGetResponse");
    const signal = AbortSignal.abort();
    await expect(
      listDiscussionHobbits({ ck, userId: "../42" })
    ).rejects.toThrow("获取小事列表失败");
    await expect(getDiscussionHobbit({ ck, id: "7?" })).rejects.toThrow(
      "获取小事分区失败"
    );
    await expect(
      listDiscussionHobbits({ ck, userId: 42 }, signal)
    ).rejects.toMatchObject({ name: "AbortError" });
    await expect(
      getDiscussionHobbit({ ck, id: 7 }, signal)
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(get).not.toHaveBeenCalled();
  });

  it("rejects malformed hobbit data and propagates service errors", async () => {
    const item = { id: 7, title: "电影", is_joined: true, user_post_count: 42 };
    const page = { start: 0, count: 20, total: 1 };
    vi.spyOn(request, "gmGetResponse")
      .mockResolvedValueOnce(
        gmResponse({ ...page, items: [{ ...item, id: "x" }] })
      )
      .mockResolvedValueOnce(
        gmResponse({ ...page, items: [{ ...item, user_post_count: -1 }] })
      )
      .mockResolvedValueOnce(
        gmResponse({
          ...item,
          hobbit_sections: [
            { id: "x", tag: "影评", is_hidden_in_publisher: false },
          ],
        })
      )
      .mockResolvedValueOnce(gmResponse({ code: 403, msg: "禁止访问" }));
    await expect(listDiscussionHobbits({ ck, userId: 42 })).rejects.toThrow(
      "获取小事列表失败"
    );
    await expect(listDiscussionHobbits({ ck, userId: 42 })).rejects.toThrow(
      "获取小事列表失败"
    );
    await expect(getDiscussionHobbit({ ck, id: 7 })).rejects.toThrow(
      "获取小事分区失败"
    );
    await expect(getDiscussionHobbit({ ck, id: 7 })).rejects.toThrow(
      "禁止访问"
    );
  });

  it("accepts the native empty draft response without a total", async () => {
    vi.spyOn(request, "gmGetResponse").mockResolvedValue(
      gmResponse({ drafts: [] })
    );
    await expect(
      listDiscussionDrafts({ ck, count: 10 })
    ).resolves.toStrictEqual({ drafts: [], total: 0 });
  });

  it("sends the editor origin when reading an empty anthology list", async () => {
    const empty = { doulists: [], start: 0, count: 10, total: 0 };
    const get = vi
      .spyOn(request, "gmGetResponse")
      .mockResolvedValue(gmResponse(empty));
    await expect(
      listDiscussionAnthologies({ ck, userId: "42", count: 10 })
    ).resolves.toStrictEqual(empty);
    expect(get).toHaveBeenCalledWith(
      expect.any(String),
      "https://www.douban.com/",
      expect.objectContaining({ acceptErrorStatus: true })
    );
  });

  it("pages native summaries locally without total or draft_props", async () => {
    const summary = {
      id: 42,
      subtype: "subject_discussion",
      title: "",
      group: null,
      abstract: "摘要",
    };
    const get = vi
      .spyOn(request, "gmGetResponse")
      .mockResolvedValue(
        gmResponse({ drafts: [summary, { ...summary, id: 43 }] })
      );
    await expect(
      listDiscussionDrafts({ ck, start: 1, count: 1 })
    ).resolves.toStrictEqual({ drafts: [{ ...summary, id: 43 }], total: 2 });
    expect(get).toHaveBeenCalledExactlyOnceWith(
      `${dwarf}/drafts?ck=token%2Bvalue`,
      "https://www.douban.com/",
      { acceptErrorStatus: true }
    );
  });

  it("fetches the requested draft body independently and rejects a mismatched ID", async () => {
    const get = vi
      .spyOn(request, "gmGetResponse")
      .mockResolvedValue(gmResponse(draft));
    await expect(getDiscussionDraft({ ck, id: 42 })).resolves.toStrictEqual(
      draft
    );
    expect(get).toHaveBeenCalledWith(
      `${dwarf}/42?ck=token%2Bvalue`,
      "https://www.douban.com/",
      { acceptErrorStatus: true }
    );
    await expect(getDiscussionDraft({ ck, id: 44 })).rejects.toThrow("草稿");
  });

  it.each([
    { endpoint: `${dwarf}/drafts`, id: undefined },
    { endpoint: `${dwarf}/42`, id: "42" },
  ])("saves native draft metadata to $endpoint", async ({ endpoint, id }) => {
    const post = vi
      .spyOn(request, "gmPostResponse")
      .mockResolvedValue(gmResponse(draft));
    const savedProps = { ...draftProps, topic_tag_ids: ["3"] };
    const input = {
      ...savedProps,
      anthology_id: "60",
      interest_tags: "豆瓣",
      original: true,
    };
    const { signal } = new AbortController();

    await expect(
      saveDiscussionDraft(
        { ck, draftProps: input, ...(id === undefined ? {} : { id }) },
        signal
      )
    ).resolves.toStrictEqual(draft);
    expect(post).toHaveBeenCalledWith(
      endpoint,
      expect.any(String),
      undefined,
      { "Content-Type": "application/json", "X-CSRF-TOKEN": ck },
      { acceptErrorStatus: true, signal }
    );
    const [call] = post.mock.calls;
    const payload = JSON.parse(String(call?.[1]));
    expect(payload).toStrictEqual({ draft_props: expect.any(String) });
    expect(JSON.parse(payload.draft_props)).toStrictEqual(savedProps);
  });

  it("creates a new draft when the native service reports a missing draft", async () => {
    const post = vi
      .spyOn(request, "gmPostResponse")
      .mockResolvedValueOnce(gmResponse({ code: 1001, msg: "not_found" }, 404))
      .mockResolvedValueOnce(gmResponse(draft));

    await expect(
      saveDiscussionDraft({ ck, draftProps, id: "41" })
    ).resolves.toStrictEqual(draft);
    expect(post.mock.calls.map(([url]) => url)).toStrictEqual([
      `${dwarf}/41`,
      `${dwarf}/drafts`,
    ]);
  });

  it("does not retry a draft update after an ambiguous server error", async () => {
    const post = vi
      .spyOn(request, "gmPostResponse")
      .mockResolvedValue(gmResponse({ code: 1001, msg: "server_error" }, 500));

    await expect(
      saveDiscussionDraft({ ck, draftProps, id: "41" })
    ).rejects.toThrow("server_error");
    expect(post).toHaveBeenCalledOnce();
  });

  it("never routes malformed single-draft IDs to bulk deletion or creation", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);
    const post = vi
      .spyOn(request, "gmPostResponse")
      .mockResolvedValue(gmResponse(draft));
    await Promise.all(
      ["drafts", "..", "", "42/../drafts"].map(async (id) => {
        await expect(deleteDiscussionDraft({ ck, id })).rejects.toThrow(
          "草稿编号"
        );
        await expect(
          saveDiscussionDraft({ ck, id, draftProps })
        ).rejects.toThrow("草稿编号");
      })
    );
    expect(fetchMock).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
  });

  it("does not recreate a draft from a malformed 404", async () => {
    const post = vi
      .spyOn(request, "gmPostResponse")
      .mockResolvedValue(gmResponse({ code: "0", msg: "invalid" }, 404));
    await expect(
      saveDiscussionDraft({ ck, id: 42, draftProps })
    ).rejects.toThrow("invalid");
    expect(post).toHaveBeenCalledOnce();
  });

  it("stops before a fallback create after cancellation", async () => {
    const controller = new AbortController();
    const post = vi
      .spyOn(request, "gmPostResponse")
      .mockImplementationOnce(() => {
        controller.abort();
        return Promise.resolve(
          gmResponse({ code: 1001, msg: "not_found" }, 404)
        );
      });
    await expect(
      saveDiscussionDraft({ ck, id: 42, draftProps }, controller.signal)
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(post).toHaveBeenCalledOnce();
  });

  it("reports missing auth and service failures even on HTTP success", async () => {
    const get = vi
      .spyOn(request, "gmGetResponse")
      .mockResolvedValue(gmResponse({ code: "1001", msg: "无权访问" }));
    await expect(listDiscussionDrafts({ ck: "" })).rejects.toThrow("登录");
    expect(get).not.toHaveBeenCalled();
    await expect(listDiscussionDrafts({ ck })).rejects.toThrow("无权访问");
    vi.stubGlobal(
      "fetch",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ r: 1, err: "拒绝删除" }))
    );
    await expect(deleteDiscussionDraft({ ck, id: 42 })).rejects.toThrow(
      "拒绝删除"
    );
  });

  it("deletes one draft and surfaces the native error response", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(
        Response.json(
          { code: 1001, localized_message: "草稿不存在" },
          { status: 404 }
        )
      );
    vi.stubGlobal("fetch", fetchMock);
    const { signal } = new AbortController();

    await expect(
      deleteDiscussionDraft({ ck, id: 42 }, signal)
    ).resolves.toBeUndefined();
    expect(fetchMock).toHaveBeenCalledWith(`${dwarf}/42?ck=token%2Bvalue`, {
      credentials: "include",
      method: "DELETE",
      signal,
    });
    await expect(deleteDiscussionDraft({ ck, id: 42 })).rejects.toThrow(
      "草稿不存在"
    );
  });

  it("requests native hashtag suggestions and paginates the anthology list", async () => {
    const hashtags = { items: [{ id: "4", name: "豆瓣" }] };
    const anthologies = {
      count: 20,
      doulists: [{ id: "8", title: "我的文集" }],
      start: 20,
      total: 21,
    };
    const get = vi
      .spyOn(request, "gmGetResponse")
      .mockResolvedValueOnce(gmResponse(hashtags))
      .mockResolvedValueOnce(gmResponse(anthologies));

    await expect(
      searchDiscussionHashtags({ ck, text: "豆瓣" })
    ).resolves.toStrictEqual(hashtags);
    expect(get.mock.calls[0]?.[0]).toBe(
      "https://www.douban.com/j/palantir/instant_suggested_hashtags?ck=token%2Bvalue&text=%E8%B1%86%E7%93%A3&udid="
    );
    await expect(
      listDiscussionAnthologies({ ck, start: 20, userId: "reader" })
    ).resolves.toStrictEqual(anthologies);
    expect(get.mock.calls[1]?.[0]).toBe(
      `${rexxar}/user/reader/anthologies?ck=token%2Bvalue&count=20&start=20`
    );
  });
});
